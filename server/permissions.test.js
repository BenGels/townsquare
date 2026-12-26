const test = require("node:test");
const assert = require("node:assert/strict");
const { playerIdOf, route } = require("./permissions");

const KEY = "0123456789abcdef0123456789abcdef";

test("the ID is made from the key and does not contain it", () => {
  const id = playerIdOf(KEY);
  assert.match(id, /^[0-9a-f]{24}$/);
  assert.equal(playerIdOf(KEY), id);
  assert.ok(!KEY.includes(id));
  for (const key of [undefined, null, "", "short", id, KEY + "/"]) {
    assert.equal(playerIdOf(key), "");
  }
});

test("players can't send what only the Storyteller may send", () => {
  for (const command of [
    "gs", "edition", "player", "isNight", "nightCount", "reveal", "winner", "newRound",
    "nomination", "lock", "marked", "remove", "unseated", "hostGranted",
    "voiceState", "welcome", "constructor", "__proto__"
  ]) {
    assert.deepEqual(route("me", [command, [0, true]]), [], command);
    assert.deepEqual(
      route("me", ["direct", { host: [command, [0, true]] }]), [], command
    );
  }
});

test("players can only write to the Storyteller directly", () => {
  assert.deepEqual(
    route("me", ["direct", { other: ["info", { id: "x", items: [] }] }]), []
  );
  assert.deepEqual(route("me", ["direct", { host: ["getGamestate", "you"] }]), [
    { to: "host", message: ["getGamestate", "me"] }
  ]);
});

test("the ID of a player always comes from the server", () => {
  const sent = (...message) => route("me", message);
  assert.deepEqual(sent("claim", [2, "you"]), [
    { to: "host", message: ["claim", [2, "me"]] }
  ]);
  assert.deepEqual(sent("vote", [1, true, true, "you"]), [
    { to: "all", message: ["vote", [1, true, false, "me"]] }
  ]);
  assert.deepEqual(sent("pronouns", [1, "they/them"]), [
    { to: "all", message: ["pronouns", [1, "they/them", "me"]] }
  ]);
  assert.deepEqual(sent("giveToken", { from: 1, to: 2, id: "you" }), [
    { to: "host", message: ["giveToken", { from: 1, to: 2, id: "me" }] }
  ]);
  assert.deepEqual(sent("direct", { host: ["rename", { id: "you", name: "A" }] }), [
    { to: "host", message: ["rename", { id: "me", name: "A" }] }
  ]);
});

test("broken messages are dropped", () => {
  for (const message of [
    null, [], [1], ["direct"], ["direct", null], ["claim"], ["claim", {}],
    ["claim", ["1"]], ["vote", [0, "x"]], ["pronouns", [0, "x".repeat(101)]]
  ]) {
    assert.deepEqual(route("me", message), []);
  }
});

test("the Storyteller can't forge messages of the server", () => {
  assert.deepEqual(route("host", ["voiceState", {}]), []);
  assert.deepEqual(route("host", ["direct", { a: ["chat", {}] }]), []);
  assert.deepEqual(route("host", ["direct", { a: ["player", 1], b: ["x", 2] }]), [
    { to: "a", message: ["player", 1] },
    { to: "b", message: ["x", 2] }
  ]);
  assert.deepEqual(route("host", ["isNight", true]), [
    { to: "all", message: ["isNight", true] }
  ]);
});
