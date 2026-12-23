const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");
const WebSocket = require("ws");
const client = require("prom-client");
const createAccounts = require("./accounts");
const createApi = require("./api");
const setSecurityHeaders = require("./headers");
const setupAdmin = require("./setupAdmin");
const createVoice = require("./voice");
const handleChat = require("./chat");
const handleInfo = require("./info");
const { playerIdOf, route } = require("./permissions");

// Create a Registry which registers the metrics
const register = new client.Registry();
// Add a default label which is added to all metrics
register.setDefaultLabels({
  app: "clocktower-online"
});

const PING_INTERVAL = 30000; // 30 seconds
const MAX_MESSAGES = (5 * PING_INTERVAL) / 1000; // per interval
const MAX_VOICE_MESSAGES = (100 * PING_INTERVAL) / 1000;
// only the Storyteller sends large messages, e.g. a script or the grimoire
const MAX_PLAYER_MESSAGE = 64 * 1024;
const MAX_CONNECTIONS = 1000;
const MAX_CONNECTIONS_PER_ADDRESS = 60;
const MAX_CONNECTIONS_PER_CHANNEL = 100;

const isDevelopment = process.env.NODE_ENV === "development";
const PORT = process.env.PORT || (isDevelopment ? 8081 : 8080);
const DIST = path.join(__dirname, "..", "dist");

// use TLS if there is a certificate, otherwise expect a TLS proxy or localhost
const certFile = path.join(__dirname, "cert.pem");
const keyFile = path.join(__dirname, "key.pem");
const hasCertificate = fs.existsSync(certFile) && fs.existsSync(keyFile);
const server =
  hasCertificate && !isDevelopment
    ? https.createServer({
        cert: fs.readFileSync(certFile),
        key: fs.readFileSync(keyFile)
      })
    : http.createServer();

// additional page origins, e.g. ALLOWED_ORIGINS=https://town.example.com
const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(origin => origin.trim())
  .filter(Boolean);

function isOriginAllowed({ origin, req }) {
  try {
    const { host, hostname } = new URL(origin);
    return (
      host === req.headers.host ||
      hostname === "localhost" ||
      allowedOrigins.includes(origin)
    );
  } catch (e) {
    return false;
  }
}

const accounts = createAccounts(
  path.join(process.env.DATA_DIR || path.join(__dirname, "data"), "accounts.json")
);

// Sessions that were started by an approved account. They stay reserved for
// their Storyteller for a while, so that a lost connection is not a problem.
const SESSION_GRACE = 30 * 60 * 1000; // 30 minutes
// After the Storyteller handed over their role, the seat of the Storyteller is
// free (vacant: the grimoire waits on the server) until a player takes it
// (granted: that player has HANDOVER_WAIT to connect as the new Storyteller,
// with the hostToken that they got).
const HANDOVER_WAIT = 60 * 1000;
const sessions = new Map(); // channel to {owner, hostSeen, hostToken, vacant, granted}

function endSession(channel, reason) {
  sessions.delete(channel);
  (channels[channel] || []).forEach(ws => ws.close(1000, reason));
}

const api = createApi({
  accounts,
  isOriginAllowed,
  trustProxy: process.env.TRUST_PROXY === "1",
  onRevoked(username) {
    sessions.forEach(({ owner }, channel) => {
      if (owner === username) {
        endSession(channel, "This session was ended by an admin.");
      }
    });
  }
});

/**
 * Check whether a new connection may use its channel.
 * @returns {[number, string]|undefined} close code and reason if it may not
 */
function refuseConnection(ws, req) {
  if (!/^[0-9a-z]{1,10}$/.test(ws.channel)) {
    return [1000, "Invalid session name."];
  }
  const noKey = [1000, "Please reload the page to get the new version."];
  const session = sessions.get(ws.channel);
  if (ws.playerId !== "host") {
    // the client keeps trying until the Storyteller is there
    if (!session) return [4404, "Waiting for the Storyteller."];
    return ws.ownId ? undefined : noKey;
  }
  // a Storyteller who took over from somebody else connects with their token
  if (session && (session.hostToken || session.vacant || session.granted)) {
    if (!session.hostToken || ws.hostToken !== session.hostToken) {
      return [1000, "This session has another Storyteller now."];
    }
    if (!ws.ownId) return noKey;
    session.vacant = null;
    session.granted = null;
    session.hostSeen = Date.now();
    return;
  }
  const account = api.authenticate(req);
  if (!account) return [4401, "Please log in to host a session."];
  if (session && session.owner !== account.username) {
    return [1000, "This session belongs to another Storyteller."];
  }
  if (!ws.ownId) return noKey;
  sessions.set(ws.channel, { owner: account.username, hostSeen: Date.now() });
}

const wss = new WebSocket.Server({
  server,
  maxPayload: 1024 * 1024,
  verifyClient: info =>
    wss.clients.size < MAX_CONNECTIONS && isOriginAllowed(info)
});

const voice = createVoice({
  send(ws, command, params) {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify([command, params]));
    metrics.messages_outgoing.inc();
  },
  iceServers: process.env.ICE_SERVERS
    ? JSON.parse(process.env.ICE_SERVERS)
    : [{ urls: "stun:stun.l.google.com:19302" }]
});

function noop() {}

// calculate latency on heartbeat
function heartbeat() {
  this.latency = Math.round((new Date().getTime() - this.pingStart) / 2);
  this.isAlive = true;
}

// map of channels currently in use
const channels = {};

// metrics
const metrics = {
  players_concurrent: new client.Gauge({
    name: "players_concurrent",
    help: "Concurrent Players",
    collect() {
      this.set(wss.clients.size);
    }
  }),
  channels_concurrent: new client.Gauge({
    name: "channels_concurrent",
    help: "Concurrent Channels",
    collect() {
      this.set(Object.keys(channels).length);
    }
  }),
  channels_list: new client.Gauge({
    name: "channel_players",
    help: "Players in each channel",
    labelNames: ["name"],
    collect() {
      for (let channel in channels) {
        this.set(
          { name: channel },
          channels[channel].filter(
            ws =>
              ws &&
              (ws.readyState === WebSocket.OPEN ||
                ws.readyState === WebSocket.CONNECTING)
          ).length
        );
      }
    }
  }),
  messages_incoming: new client.Counter({
    name: "messages_incoming",
    help: "Incoming messages"
  }),
  messages_outgoing: new client.Counter({
    name: "messages_outgoing",
    help: "Outgoing messages"
  }),
  connection_terminated_host: new client.Counter({
    name: "connection_terminated_host",
    help: "Terminated connection due to host already present"
  }),
  connection_terminated_spam: new client.Counter({
    name: "connection_terminated_spam",
    help: "Terminated connection due to message spam"
  }),
  connection_terminated_timeout: new client.Counter({
    name: "connection_terminated_timeout",
    help: "Terminated connection due to timeout"
  })
};

// register metrics
for (let metric in metrics) {
  register.registerMetric(metrics[metric]);
}

// a new client connects
wss.on("connection", function connection(ws, req) {
  // without this, a single broken message would stop the whole server
  ws.on("error", err => {
    console.log("connection error", err.message);
    ws.terminate();
  });
  // url pattern: clocktower.online/<channel>/<player|host>?key=<secret key>
  const [pathname, query = ""] = req.url.split("?");
  const url = pathname.toLocaleLowerCase().split("/");
  const values = new URLSearchParams(query);
  ws.hostToken = String(values.get("token") || "");
  ws.ownId = playerIdOf(values.get("key"));
  ws.playerId = url.pop() === "host" ? "host" : ws.ownId;
  ws.channel = url.pop();
  ws.address = api.getAddress(req);
  const isCrowded =
    [...wss.clients].filter(({ address }) => address === ws.address).length >
      MAX_CONNECTIONS_PER_ADDRESS ||
    (channels[ws.channel] || []).length >= MAX_CONNECTIONS_PER_CHANNEL;
  if (isCrowded) return ws.close(1013, "Too many connections.");
  const refusal = refuseConnection(ws, req);
  if (refusal) return ws.close(...refusal);
  // check for another host on this channel
  if (
    ws.playerId === "host" &&
    channels[ws.channel] &&
    channels[ws.channel].some(
      client =>
        client !== ws &&
        client.readyState === WebSocket.OPEN &&
        client.playerId === "host" &&
        !client.handedOver
    )
  ) {
    console.log(ws.channel, "duplicate host");
    ws.close(1000, `The channel "${ws.channel}" already has a host`);
    metrics.connection_terminated_host.inc();
    return;
  }
  ws.isAlive = true;
  ws.pingStart = new Date().getTime();
  ws.counter = 0;
  ws.voiceCounter = 0;
  // add channel to list
  if (!channels[ws.channel]) {
    channels[ws.channel] = [];
  }
  channels[ws.channel].push(ws);
  // start ping pong
  ws.ping(noop);
  ws.on("pong", heartbeat);
  // players learn their own ID, the Storyteller needs it to become a player
  sendTo(ws, "welcome", { playerId: ws.ownId });
  // set up voice chat
  voice.connect(ws);
  ws.on("close", () => voice.disconnect(ws));
  // while there is no Storyteller, the server shows the Town Square
  const waiting = sessions.get(ws.channel);
  const handover = waiting && (waiting.vacant || waiting.granted);
  if (handover && ws.playerId !== "host") {
    sendTo(ws, "edition", handover.public.edition);
    sendTo(ws, "gs", handover.public.gs);
    if (waiting.vacant) sendTo(ws, "hostVacant", true);
  }
  // handle message
  ws.on("message", function incoming(data) {
    metrics.messages_incoming.inc();
    // a Storyteller who handed over their role has nothing more to say
    if (ws.handedOver) return;
    // the page never sends binary data
    if (typeof data !== "string") return ws.terminate();
    // voice messages are never logged and have their own limit, because
    // connecting to a full Town Square takes a burst of signaling messages
    if (data.startsWith('["voice",')) {
      ws.voiceCounter++;
      if (ws.voiceCounter > MAX_VOICE_MESSAGES) {
        ws.close(1000, "Too many voice messages, please reload the page.");
        metrics.connection_terminated_spam.inc();
        return;
      }
      if (isTooLong(ws, data)) return;
      try {
        voice.handle(ws, JSON.parse(data)[1]);
      } catch (e) {
        console.log("error handling voice message", e.message);
      }
      return;
    }
    // check rate limit (max 5msg/second)
    ws.counter++;
    if (ws.counter > MAX_MESSAGES) {
      console.log(ws.channel, "disconnecting user due to spam");
      ws.close(
        1000,
        "Your app seems to be malfunctioning, please clear your browser cache."
      );
      metrics.connection_terminated_spam.inc();
      return;
    }
    if (isTooLong(ws, data)) return;
    try {
      const message = JSON.parse(data);
      if (Array.isArray(message)) handleMessage(ws, message);
    } catch (e) {
      console.log("error handling message", e.message);
    }
  });
});

const isTooLong = (ws, data) =>
  ws.playerId !== "host" && data.length > MAX_PLAYER_MESSAGE;

function handleMessage(ws, message) {
  const [command, params] = message;
  const clients = channels[ws.channel].filter(
    client => client.readyState === WebSocket.OPEN
  );
  switch (command) {
    case "ping":
      // ping messages will only be sent host -> all or all -> host
      clients.forEach(client => {
        if (client === ws) return;
        if (ws.playerId !== "host" && client.playerId !== "host") return;
        const latency = (client.latency || 0) + (ws.latency || 0);
        const id = ws.playerId === "host" ? Object(params)[0] : ws.playerId;
        sendTo(client, "ping", [id, latency]);
      });
      break;
    case "chat":
      // never passed on as it is, see chat.js
      handleChat(ws, params, clients, sendTo);
      break;
    case "info":
    case "infoSeen":
    case "infoReply":
      // never passed on as it is, see info.js
      handleInfo(ws, command, params, clients, sendTo);
      break;
    case "handover":
    case "takeHost":
      handleHandover(ws, message);
      break;
    default:
      // players may only send a few messages, see permissions.js
      route(ws.playerId, message).forEach(({ to, message }) => {
        clients.forEach(client => {
          if (client === ws || (to !== "all" && client.playerId !== to)) return;
          sendTo(client, ...message);
        });
      });
      break;
  }
}

function sendTo(ws, command, params) {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify([command, params]));
  metrics.messages_outgoing.inc();
}

/**
 * The Storyteller hands over their role ("handover", with the grimoire) and
 * becomes a player; a player takes the free seat of the Storyteller
 * ("takeHost") and gets the grimoire and a token to connect as Storyteller.
 */
function handleHandover(ws, [command, params]) {
  const session = sessions.get(ws.channel);
  if (!session) return;
  const others = (channels[ws.channel] || []).filter(
    client => client !== ws && client.readyState === WebSocket.OPEN
  );
  if (command === "handover") {
    if (ws.playerId !== "host" || session.vacant || session.granted) return;
    const { state, public: shown } = params || {};
    if (!state || typeof state !== "object") return;
    if (!shown || typeof shown !== "object" || !shown.gs) return;
    JSON.stringify(params); // throws if it could not be sent later
    ws.handedOver = true;
    session.vacant = { state, public: shown };
    session.granted = null;
    session.hostToken = "";
    others.forEach(client => sendTo(client, "hostVacant", true));
  } else if (command === "takeHost") {
    if (ws.playerId === "host") return;
    if (!session.vacant) return sendTo(ws, "hostTaken", true);
    const { state, public: shown } = session.vacant;
    session.hostToken = crypto.randomBytes(16).toString("hex");
    session.granted = { state, public: shown, at: Date.now() };
    session.vacant = null;
    sendTo(ws, "hostGranted", { token: session.hostToken, state });
    others.forEach(client => sendTo(client, "hostVacant", false));
  }
}

// start ping interval timer
const interval = setInterval(function ping() {
  // ping each client
  wss.clients.forEach(function each(ws) {
    if (ws.isAlive === false) {
      metrics.connection_terminated_timeout.inc();
      return ws.terminate();
    }
    ws.isAlive = false;
    ws.counter = 0;
    ws.voiceCounter = 0;
    ws.pingStart = new Date().getTime();
    ws.ping(noop);
  });
  // end sessions that have been without a Storyteller for too long
  sessions.forEach((session, channel) => {
    const clients = (channels[channel] || []).filter(
      ws => ws.readyState === WebSocket.OPEN
    );
    const isHosted = clients.some(
      ws => ws.playerId === "host" && !ws.handedOver
    );
    // the player who took the Storyteller's seat didn't come: free it again
    if (
      !isHosted &&
      session.granted &&
      Date.now() - session.granted.at > HANDOVER_WAIT
    ) {
      const { state, public: shown } = session.granted;
      session.vacant = { state, public: shown };
      session.granted = null;
      session.hostToken = "";
      clients.forEach(client => sendTo(client, "hostVacant", true));
    }
    // a session waiting for a new Storyteller stays while players are there
    const isHandingOver = (session.vacant || session.granted) && clients.length;
    if (isHosted || isHandingOver) {
      session.hostSeen = Date.now();
    } else if (Date.now() - session.hostSeen > SESSION_GRACE) {
      endSession(channel, "The Storyteller has left the session.");
    }
  });
  // clean up empty channels
  for (let channel in channels) {
    if (
      !channels[channel].length ||
      !channels[channel].some(
        ws =>
          ws &&
          (ws.readyState === WebSocket.OPEN ||
            ws.readyState === WebSocket.CONNECTING)
      )
    ) {
      metrics.channels_list.remove({ name: channel });
      delete channels[channel];
    }
  }
}, PING_INTERVAL);

// handle server shutdown
wss.on("close", function close() {
  clearInterval(interval);
});

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf"
};

// serve the built page (npm run build) and the stats API
server.on("request", (req, res) => {
  setSecurityHeaders(req, res);
  let pathname;
  try {
    pathname = decodeURIComponent(req.url.split("?")[0]);
  } catch (e) {
    res.writeHead(400);
    return res.end();
  }
  if (pathname.startsWith("/api/")) return api.handle(req, res, pathname);
  // contains the names of running sessions, so it must not be public
  if (pathname === "/metrics" && process.env.METRICS === "1") {
    res.setHeader("Content-Type", register.contentType);
    return register.metrics().then(out => res.end(out));
  }
  const file = path.join(DIST, pathname === "/" ? "index.html" : pathname);
  if (!file.startsWith(DIST + path.sep) || file.includes("\0")) {
    res.writeHead(404);
    return res.end();
  }
  fs.readFile(file, (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end("Not found. Did you run `npm run build`?");
    }
    res.setHeader(
      "Content-Type",
      contentTypes[path.extname(file)] || "application/octet-stream"
    );
    // everything else has a hash in its name, so a reload gets the new version
    if (path.extname(file) === ".html") {
      res.setHeader("Cache-Control", "no-cache");
    }
    res.end(content);
  });
});

// the WebSocket server passes on all errors of the HTTP server
wss.on("error", err => {
  console.error(
    err.code === "EADDRINUSE"
      ? `Port ${PORT} is already in use. Choose another one, e.g. PORT=8090 npm start`
      : err
  );
  process.exit(1);
});

setupAdmin(accounts)
  .then(() => {
    server.listen({ port: PORT, host: process.env.HOST }, () => {
      const isTLS = hasCertificate && !isDevelopment;
      console.log(`server started on ${isTLS ? "https" : "http"} port ${PORT}`);
    });
  })
  .catch(err => {
    console.error(err.message);
    process.exit(1);
  });
