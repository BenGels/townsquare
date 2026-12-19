const test = require("node:test");
const assert = require("node:assert/strict");
const handleInfo = require("./info");

function setup(...ids) {
  const clients = ids.map(playerId => ({ playerId, sent: [] }));
  const send = (ws, command, params) => ws.sent.push([command, params]);
  const info = (ws, command, params) =>
    handleInfo(ws, command, params, clients, send);
  return { clients, info };
}

test("only the chosen player gets the storyteller's information", () => {
  const { clients, info } = setup("host", "a", "b");
  const [host, a, b] = clients;
  info(host, "info", {
    to: "a",
    id: "x1",
    items: [
      { type: "card", id: "demon" },
      { type: "player", id: "b", name: " Ben " },
      { type: "role", id: "imp", name: "Imp", team: "demon", extra: "no" }
    ]
  });
  assert.equal(a.sent.length, 1);
  const [command, params] = a.sent[0];
  assert.equal(command, "info");
  assert.equal(params.id, "x1");
  assert.deepEqual(params.items, [
    { type: "card", id: "demon" },
    { type: "player", id: "b", name: "Ben" },
    { type: "role", id: "imp", name: "Imp", team: "demon" }
  ]);
  assert.equal(b.sent.length, 0);
  assert.equal(host.sent.length, 0);
});

test("players cannot send information", () => {
  const { clients, info } = setup("host", "a", "b");
  const [host, a, b] = clients;
  info(a, "info", { to: "b", id: "x1", items: [{ type: "word", id: "yes" }] });
  assert.equal(b.sent.length, 0);
  assert.equal(host.sent.length, 0);
});

test("broken parts are left out, empty messages are not sent", () => {
  const { clients, info } = setup("host", "a");
  const [host, a] = clients;
  info(host, "info", {
    to: "a",
    id: "x1",
    items: [{ type: "evil" }, { type: "text", text: "x".repeat(201) }, null]
  });
  assert.equal(a.sent.length, 0);
  info(host, "info", { to: "a", id: "bad id!", items: [] });
  info(host, "info", {
    to: "a",
    id: "x2",
    items: Array(30).fill({ type: "text", text: "Hi" })
  });
  assert.equal(a.sent.length, 1);
  assert.equal(a.sent[0][1].items.length, 20);
});

test("the storyteller learns that the player has seen it", () => {
  const { clients, info } = setup("host", "a", "b");
  const [host, a, b] = clients;
  info(a, "infoSeen", { id: "x1" });
  assert.deepEqual(host.sent[0], ["infoSeen", { from: "a", id: "x1" }]);
  assert.equal(b.sent.length, 0);
  info(host, "infoSeen", { id: "x1" });
  assert.equal(host.sent.length, 1);
});

test("players answer only the storyteller, without cards", () => {
  const { clients, info } = setup("host", "a", "b");
  const [host, a, b] = clients;
  info(a, "infoReply", {
    id: "x1",
    items: [
      { type: "card", id: "demon" },
      { type: "player", id: "b", name: "Ben" },
      { type: "word", id: "3" },
      { type: "text", text: " Maybe " }
    ]
  });
  assert.equal(host.sent.length, 1);
  const [command, params] = host.sent[0];
  assert.equal(command, "infoReply");
  assert.equal(params.from, "a");
  assert.equal(params.id, "x1");
  assert.deepEqual(params.items, [
    { type: "player", id: "b", name: "Ben" },
    { type: "word", id: "3" },
    { type: "text", text: "Maybe" }
  ]);
  assert.equal(b.sent.length, 0);
  assert.equal(a.sent.length, 0);
  info(a, "infoReply", { id: "x2", items: [{ type: "card", id: "demon" }] });
  info(host, "infoReply", { id: "x3", items: [{ type: "word", id: "yes" }] });
  assert.equal(host.sent.length, 1);
});
