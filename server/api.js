const { AccountError, LOGIN_DURATION } = require("./accounts");
const { createScripts, ScriptError } = require("./scripts");

const COOKIE = "townsquare_login";
const WINDOW = 15 * 60 * 1000;
const MAX_KNOWN = 1000;

/** One connection has a whole /64 network of IPv6 addresses. */
function networkOf(address = "") {
  if (!address.includes(":") || address.includes(".")) return address;
  const [start, end] = address.split("::").map((part) => part.split(":"));
  const missing = end ? Math.max(0, 8 - start.length - end.length) : 0;
  const groups = [...start, ...Array(missing).fill("0"), ...(end || [])];
  return groups.slice(0, 4).map((group) => parseInt(group, 16) || 0).join(":");
}

function getToken(req) {
  const cookies = (req.headers.cookie || "").split(";");
  const cookie = cookies.find((c) => c.trim().startsWith(COOKIE + "="));
  return cookie ? cookie.trim().slice(COOKIE.length + 1) : "";
}

async function readJSON(req) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 10000) throw new AccountError("Invalid request.");
  }
  try {
    const body = JSON.parse(text);
    if (body && typeof body === "object") return body;
  } catch (e) {
    // handled below
  }
  throw new AccountError("Invalid request.");
}

/**
 * HTTP API for accounts.
 * @param isOriginAllowed protects against requests from other websites
 * @param onRevoked called with the username of a blocked or deleted account
 */
module.exports = function createApi({
  accounts,
  isOriginAllowed,
  onRevoked,
  trustProxy = false,
  scripts = createScripts(),
}) {
  const attempts = new Map(); // map of key to {count, until}
  const known = new Set(); // address and name of successful logins

  function limit(key, max) {
    const now = Date.now();
    attempts.forEach(({ until }, k) => until <= now && attempts.delete(k));
    const entry = attempts.get(key) || { count: 0, until: now + WINDOW };
    entry.count++;
    attempts.set(key, entry);
    if (entry.count > max) {
      throw new AccountError("Too many attempts, please try again later.");
    }
  }

  function getAddress(req) {
    const forwarded = trustProxy && req.headers["x-forwarded-for"];
    // the last entry is the one that was added by our own proxy
    return networkOf(
      forwarded ? forwarded.split(",").pop().trim() : req.socket.remoteAddress,
    );
  }

  function setCookie(req, res, value, maxAge) {
    const isSecure =
      req.socket.encrypted || req.headers["x-forwarded-proto"] === "https";
    res.setHeader(
      "Set-Cookie",
      `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}` +
        (isSecure ? "; Secure" : ""),
    );
  }

  const routes = {
    "GET /api/account": ({ account }) => ({ account }),
    "POST /api/register": async ({ req, body }) => {
      limit("register " + getAddress(req), 10);
      await accounts.register(body.username, body.password);
      return {};
    },
    "POST /api/login": async ({ req, res, body }) => {
      const name = String(body.username).slice(0, 20).toLowerCase();
      const key = `login ${getAddress(req)} ${name}`;
      limit("login " + getAddress(req), 100);
      limit(key, 10);
      // guessing from many addresses; whoever logged in from the same address
      // before is not locked out by it
      if (!known.has(key)) limit("login " + name, 50);
      const result = await accounts.login(body.username, body.password);
      attempts.delete(key);
      if (known.size >= MAX_KNOWN) known.delete([...known][0]);
      known.add(key);
      setCookie(req, res, result.token, LOGIN_DURATION / 1000);
      return { account: result.account };
    },
    "POST /api/password": async ({ req, res, account, body }) => {
      if (!account) throw new AccountError("Please log in first.");
      limit("password " + account.username, 10);
      const { token } = await accounts.changePassword(
        account.username,
        body.current,
        body.password,
      );
      setCookie(req, res, token, LOGIN_DURATION / 1000);
      return {};
    },
    "POST /api/logout": ({ req, res }) => {
      accounts.logout(getToken(req));
      setCookie(req, res, "", 0);
      return {};
    },
    // searching botcscripts.com, only for accounts that may host
    "GET /api/scripts": async ({ account, query }) => {
      if (!account) throw new AccountError("Please log in first.");
      limit("scripts " + account.username, 120);
      return { scripts: await scripts.search(query.get("search")) };
    },
    "GET /api/scripts/popular": async ({ account, query }) => {
      if (!account) throw new AccountError("Please log in first.");
      limit("scripts " + account.username, 120);
      return { scripts: await scripts.popular(query.get("type")) };
    },
    "GET /api/script": async ({ account, query }) => {
      if (!account) throw new AccountError("Please log in first.");
      limit("scripts " + account.username, 120);
      return {
        script: query.has("script")
          ? await scripts.loadVersion(query.get("script"), query.get("version"))
          : await scripts.load(query.get("id")),
      };
    },
    "GET /api/admin/accounts": () => ({ accounts: accounts.list() }),
    "POST /api/admin/accounts": ({ body: { username, action } }) => {
      if (action === "approve") {
        accounts.setStatus(username, "approved");
      } else if (action === "block") {
        onRevoked(accounts.setStatus(username, "blocked"));
      } else if (action === "delete") {
        onRevoked(accounts.remove(username));
      } else {
        throw new AccountError("Invalid request.");
      }
      return { accounts: accounts.list() };
    },
  };

  return {
    getAddress,
    authenticate: (req) => accounts.authenticate(getToken(req)),
    async handle(req, res, pathname) {
      const reply = (status, body) => {
        res.writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(body));
      };
      const key = `${req.method} ${pathname}`;
      if (!Object.prototype.hasOwnProperty.call(routes, key)) {
        return reply(404, { error: "Not found." });
      }
      try {
        const account = accounts.authenticate(getToken(req));
        if (pathname.startsWith("/api/admin/") && !(account || {}).isAdmin) {
          return reply(403, { error: "Only admins can do this." });
        }
        let body;
        if (req.method === "POST") {
          const type = req.headers["content-type"] || "";
          if (
            !isOriginAllowed({ origin: req.headers.origin, req }) ||
            !type.startsWith("application/json")
          ) {
            return reply(403, { error: "Invalid request." });
          }
          body = await readJSON(req);
        }
        const query = new URL(req.url, "http://localhost").searchParams;
        reply(200, await routes[key]({ req, res, body, account, query }));
      } catch (err) {
        if (err instanceof AccountError || err instanceof ScriptError) {
          return reply(400, { error: err.message });
        }
        console.error("account API error", err);
        reply(500, { error: "Something went wrong on the server." });
      }
    },
  };
};
module.exports.networkOf = networkOf;
