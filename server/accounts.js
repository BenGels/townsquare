const fs = require("fs");
const path = require("path");
const { promisify } = require("util");
const { createHash, randomBytes, scrypt, timingSafeEqual } = require("crypto");

const hashPassword = promisify(scrypt);
const LOGIN_DURATION = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_PENDING = 100;
const MIN_PASSWORD = 10;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

// errors with a message that can be shown to the user
class AccountError extends Error {}

const hashToken = (token) => createHash("sha256").update(token).digest("hex");

/** Accounts and logins, stored in a JSON file that only the server can read. */
module.exports = function createAccounts(file) {
  let data = { accounts: [], logins: [] };
  // a damaged file stops the server here instead of being overwritten
  if (fs.existsSync(file)) data = JSON.parse(fs.readFileSync(file, "utf8"));

  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const temporary = file + ".tmp";
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
    fs.renameSync(temporary, file);
  }

  const find = (username) =>
    data.accounts.find(
      (account) =>
        account.username.toLowerCase() === String(username).toLowerCase(),
    );

  const toPublic = ({ username, status, isAdmin, createdAt }) => ({
    username,
    status,
    isAdmin,
    createdAt,
  });

  function validate(username, password) {
    if (typeof username !== "string" || !/^[\w-]{3,20}$/.test(username)) {
      throw new AccountError(
        "The username needs 3 to 20 letters, digits, - or _.",
      );
    }
    if (
      typeof password !== "string" ||
      password.length < MIN_PASSWORD ||
      password.length > 200
    ) {
      throw new AccountError(
        `The password needs at least ${MIN_PASSWORD} characters.`,
      );
    }
    if (find(username)) throw new AccountError("This username is taken.");
  }

  async function create(username, password, status, isAdmin) {
    validate(username, password);
    const salt = randomBytes(16).toString("hex");
    const hash = (await hashPassword(password, salt, 64, SCRYPT)).toString(
      "hex",
    );
    // somebody else could have registered the name in the meantime
    validate(username, password);
    const createdAt = new Date().toISOString();
    const account = { username, salt, hash, status, isAdmin, createdAt };
    data.accounts.push(account);
    save();
    return toPublic(account);
  }

  function findManaged(username) {
    const account = find(username);
    if (!account) throw new AccountError("This account does not exist.");
    if (account.isAdmin) {
      throw new AccountError("Admin accounts can't be changed here.");
    }
    return account;
  }

  const removeLogins = (username) => {
    data.logins = data.logins.filter((login) => login.username !== username);
  };

  return {
    validate,
    hasAdmin: () => data.accounts.some(({ isAdmin }) => isAdmin),
    createAdmin: (username, password) =>
      create(username, password, "approved", true),
    async register(username, password) {
      const isPending = ({ status }) => status === "pending";
      if (data.accounts.filter(isPending).length >= MAX_PENDING) {
        throw new AccountError("Registration is closed at the moment.");
      }
      return create(username, password, "pending", false);
    },
    async login(username, password) {
      const account = find(username);
      // always calculate a hash, so that timing does not reveal usernames
      const { salt, hash } = account || { salt: "-", hash: "00".repeat(64) };
      const input = String(password).slice(0, 200);
      const inputHash = await hashPassword(input, salt, 64, SCRYPT);
      const isCorrect = timingSafeEqual(inputHash, Buffer.from(hash, "hex"));
      if (!account || !isCorrect || !data.accounts.includes(account)) {
        throw new AccountError("Wrong username or password.");
      }
      if (account.status !== "approved") {
        throw new AccountError(
          account.status === "pending"
            ? "Your account is still waiting for approval."
            : "Your account has been blocked.",
        );
      }
      const token = randomBytes(32).toString("base64url");
      data.logins = data.logins.filter(({ expires }) => expires > Date.now());
      data.logins.push({
        token: hashToken(token),
        username: account.username,
        expires: Date.now() + LOGIN_DURATION,
      });
      save();
      return { token, account: toPublic(account) };
    },
    logout(token) {
      if (!token) return;
      data.logins = data.logins.filter((l) => l.token !== hashToken(token));
      save();
    },
    /** Get the approved account that belongs to a login token, if any. */
    authenticate(token) {
      if (!token) return null;
      const hash = hashToken(token);
      const login = data.logins.find((l) => l.token === hash);
      if (!login || login.expires <= Date.now()) return null;
      const account = find(login.username);
      return account && account.status === "approved"
        ? toPublic(account)
        : null;
    },
    list: () => data.accounts.map(toPublic),
    setStatus(username, status) {
      const account = findManaged(username);
      account.status = status;
      if (status !== "approved") removeLogins(account.username);
      save();
      return account.username;
    },
    remove(username) {
      const account = findManaged(username);
      data.accounts = data.accounts.filter((a) => a !== account);
      removeLogins(account.username);
      save();
      return account.username;
    },
  };
};
module.exports.AccountError = AccountError;
module.exports.LOGIN_DURATION = LOGIN_DURATION;
