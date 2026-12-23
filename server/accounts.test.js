const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const createAccounts = require("./accounts");

const PASSWORD = "correct horse";
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "townsquare-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, "data", "accounts.json");
  return { file, accounts: createAccounts(file) };
}

test("new accounts need approval", async (t) => {
  const { accounts } = setup(t);
  await accounts.register("Ada", PASSWORD);
  await assert.rejects(accounts.login("ada", PASSWORD), /waiting/);
  await assert.rejects(accounts.login("ada", "wrong password"), /Wrong/);
  await assert.rejects(accounts.login("nobody", PASSWORD), /Wrong/);
  accounts.setStatus("ada", "approved");
  const { token } = await accounts.login("ada", PASSWORD);
  assert.equal(accounts.authenticate(token).username, "Ada");
  accounts.setStatus("ada", "blocked");
  assert.equal(accounts.authenticate(token), null);
  await assert.rejects(accounts.login("ada", PASSWORD), /blocked/);
});

test("data survives a restart without storing secrets", async (t) => {
  const { file, accounts } = setup(t);
  assert.equal(accounts.hasAdmin(), false);
  await accounts.createAdmin("boss", PASSWORD);
  const { token } = await accounts.login("boss", PASSWORD);
  const restarted = createAccounts(file);
  assert.equal(restarted.hasAdmin(), true);
  assert.equal(restarted.authenticate(token).isAdmin, true);
  const content = fs.readFileSync(file, "utf8");
  assert.ok(!content.includes(PASSWORD) && !content.includes(token));
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  restarted.logout(token);
  assert.equal(restarted.authenticate(token), null);
});

test("invalid and duplicate accounts are rejected", async (t) => {
  const { accounts } = setup(t);
  await assert.rejects(accounts.register("a b", PASSWORD), /username/);
  await assert.rejects(accounts.register("ada", "short"), /password/);
  const both = [
    accounts.register("ada", PASSWORD),
    accounts.register("ADA", PASSWORD),
  ];
  const results = await Promise.allSettled(both);
  assert.equal(results.filter((r) => r.status === "rejected").length, 1);
  await accounts.createAdmin("boss", PASSWORD);
  assert.throws(() => accounts.remove("boss"), /Admin/);
});

test("changing the password logs out everywhere else", async (t) => {
  const { accounts } = setup(t);
  await accounts.createAdmin("boss", PASSWORD);
  const { token: old } = await accounts.login("boss", PASSWORD);
  const next = "battery staple";
  await assert.rejects(accounts.changePassword("boss", "wrong", next), /wrong/);
  await assert.rejects(accounts.changePassword("boss", PASSWORD, "x"), /10/);
  assert.ok(accounts.authenticate(old));
  const { token } = await accounts.changePassword("boss", PASSWORD, next);
  assert.equal(accounts.authenticate(old), null);
  assert.equal(accounts.authenticate(token).username, "boss");
  await assert.rejects(accounts.login("boss", PASSWORD), /Wrong/);
  await accounts.login("boss", next);
});
