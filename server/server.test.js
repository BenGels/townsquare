// attacks on a real server process
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const WebSocket = require("ws");
const createAccounts = require("./accounts");
const { networkOf } = require("./api");
const { playerIdOf } = require("./permissions");

const PORT = 18097;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const KEYS = { ada: "a".repeat(32), ben: "b".repeat(32) };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

let dir, server, cookie;
let output = "";

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "townsquare-"));
  const accounts = createAccounts(path.join(dir, "accounts.json"));
  await accounts.createAdmin("boss", "secret-pass-1");
  cookie = `townsquare_login=${
    (await accounts.login("boss", "secret-pass-1")).token
  }`;
  server = spawn(process.execPath, [path.join(__dirname, "index.js")], {
    env: { ...process.env, PORT, HOST: "127.0.0.1", DATA_DIR: dir, TRUST_PROXY: "1" }
  });
  server.stderr.on("data", data => (output += data));
  await new Promise((resolve, reject) => {
    server.once("exit", () => reject(new Error(output)));
    server.stdout.on("data", data => {
      output += data;
      if (output.includes("server started")) resolve();
    });
  });
});

test.after(() => {
  server.kill();
  fs.rmSync(dir, { recursive: true });
});

async function connect(address, headers = {}) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/${address}`, {
    origin: ORIGIN,
    headers
  });
  ws.got = [];
  ws.on("error", () => {});
  ws.on("message", data => {
    const message = JSON.parse(data);
    if (message[0] !== "voiceState") ws.got.push(message);
  });
  ws.on("close", (code, reason) => (ws.closed = [code, String(reason)]));
  await once(ws, "open");
  await wait(100);
  return ws;
}
const host = channel => connect(`${channel}/host?key=${"c".repeat(32)}`, { cookie });
const player = (channel, name) => connect(`${channel}/player?key=${KEYS[name]}`);
const send = (ws, ...message) => ws.send(JSON.stringify(message));
const commands = ws => ws.got.map(([command]) => command);

test("broken messages don't stop the server", async () => {
  // not even logged in or in a session
  const stranger = new WebSocket(`ws://127.0.0.1:${PORT}/nobody/x`, {
    origin: ORIGIN
  });
  stranger.on("error", () => {});
  stranger.on("upgrade", ({ socket }) =>
    socket.write(Buffer.from([0xff, 0xff, 0xff, 0xff]))
  );
  await wait(300);
  const st = await host("crash");
  (await player("crash", "ada")).send(Buffer.from("binary"));
  (await player("crash", "ada")).send("x".repeat(1024 * 1024 + 1));
  const ws = await player("crash", "ada");
  for (const text of ["", "null", "{}", "[", '["direct"]', '["ping"]', '["vote"]']) {
    ws.send(text);
  }
  await wait(300);
  assert.equal(server.exitCode, null, output);
  assert.equal(st.readyState, WebSocket.OPEN);
  assert.equal(ws.readyState, WebSocket.OPEN);
});

test("nobody can connect with the ID of another player", async () => {
  const st = await host("steal");
  const ada = await player("steal", "ada");
  const id = playerIdOf(KEYS.ada);
  assert.deepEqual(ada.got[0], ["welcome", { playerId: id }]);
  const thief = await connect(`steal/${id}`);
  assert.match(thief.closed[1], /reload/);
  const ben = await connect(`steal/${id}?key=${KEYS.ben}`);
  send(st, "direct", { [id]: ["player", { index: 0, property: "role", value: "imp" }] });
  send(st, "info", { to: id, id: "x", items: [{ type: "text", text: "secret" }] });
  await wait(200);
  assert.deepEqual(commands(ada), ["welcome", "player", "info"]);
  assert.deepEqual(commands(ben), ["welcome"]);
  assert.ok(!output.includes("imp") && !output.includes("secret"));
});

test("players can't act as the Storyteller or somebody else", async () => {
  const st = await host("forge");
  const ada = await player("forge", "ada");
  const ben = await player("forge", "ben");
  const id = playerIdOf(KEYS.ada);
  send(ben, "direct", { [id]: ["info", { id: "x", items: [] }] });
  send(ben, "direct", { [id]: ["chat", { from: "host", to: id, text: "x" }] });
  send(ben, "isNight", true);
  send(ben, "winner", "evil");
  ben.send('[ "info",{"id":"x","items":[]}]');
  ben.send(' ["voiceState",{}]');
  send(ben, "claim", [-1, id]);
  await wait(200);
  assert.deepEqual(commands(ada), ["welcome"]);
  assert.deepEqual(st.got.slice(1), [["claim", [-1, playerIdOf(KEYS.ben)]]]);
});

test("the limit for messages can't be avoided with pongs", async () => {
  const st = await host("spam");
  const ada = await player("spam", "ada");
  for (let i = 0; i < 400; i++) {
    if (i % 50 === 0) ada.pong();
    send(ada, "pronouns", [0, "x"]);
    if (i % 50 === 0) await wait(10);
  }
  await wait(300);
  assert.ok(ada.closed);
  // the interval may start anew once in between
  assert.ok(st.got.length <= 301, String(st.got.length));
});

const post = (path, body, headers) =>
  fetch(ORIGIN + path, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body: JSON.stringify(body)
  });

test("every answer has the security headers", async () => {
  for (const path of ["/", "/nothing", "/api/account"]) {
    const { headers } = await fetch(ORIGIN + path);
    assert.match(headers.get("content-security-policy"), /script-src 'self';/);
    assert.match(headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
  }
});

test("addresses of the same IPv6 network count as one", () => {
  assert.equal(networkOf("2001:db8:1:2:3:4:5:6"), networkOf("2001:db8:1:2::9"));
  assert.notEqual(networkOf("2001:db8:1:2::9"), networkOf("2001:db8:1:3::9"));
  assert.equal(networkOf("::ffff:1.2.3.4"), "::ffff:1.2.3.4");
  assert.equal(networkOf("::1"), "0:0:0:0");
});

test("a password can't be guessed from many addresses", async () => {
  const login = async (password, address) =>
    (await post("/api/login", { username: "boss", password }, {
      "x-forwarded-for": address
    })).json();
  assert.ok((await login("secret-pass-1", "10.0.0.1")).account);
  for (let i = 0; i < 50; i++) await login("wrong", "10.1.0." + i);
  assert.match((await login("secret-pass-1", "10.2.0.1")).error, /Too many/);
  // the owner is not locked out at home
  assert.ok((await login("secret-pass-1", "10.0.0.1")).account);
});

test("only somebody logged in can change the password", async () => {
  const body = { current: "secret-pass-1", password: "secret-pass-2" };
  assert.match((await (await post("/api/password", body)).json()).error, /log in/);
  const changed = await post("/api/password", body, { cookie });
  assert.equal(changed.status, 200);
  const old = await fetch(ORIGIN + "/api/account", { headers: { cookie } });
  assert.equal((await old.json()).account, null);
  const renewed = changed.headers.get("set-cookie").split(";")[0];
  const now = await fetch(ORIGIN + "/api/account", { headers: { cookie: renewed } });
  assert.equal((await now.json()).account.username, "boss");
});
