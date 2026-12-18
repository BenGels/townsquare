const test = require("node:test");
const assert = require("node:assert/strict");
const handleChat = require("./chat");

function setup(...ids) {
  const clients = ids.map(playerId => ({ playerId, sent: [] }));
  const send = (ws, command, params) => ws.sent.push([command, params]);
  const chat = (ws, params) => handleChat(ws, params, clients, send);
  return { clients, chat };
}

test("players and the storyteller write in private", () => {
  const { clients, chat } = setup("host", "a", "b");
  const [host, a, b] = clients;
  chat(a, { to: "host", text: " Hello " });
  assert.deepEqual(host.sent[0][0], "chat");
  assert.equal(host.sent[0][1].text, "Hello");
  assert.equal(a.sent.length, 1); // own copy
  assert.equal(b.sent.length, 0); // not even a line
  chat(host, { to: "b", text: "Psst" });
  assert.equal(b.sent[0][1].from, "host");
  assert.equal(a.sent.length, 1);
});

test("others only see that two players are writing", () => {
  const { clients, chat } = setup("host", "a", "b", "c");
  const [host, a, b, c] = clients;
  chat(a, { to: "b", text: "Hi" });
  assert.equal(host.sent[0][1].text, "Hi");
  assert.equal(b.sent[0][1].text, "Hi");
  assert.deepEqual(c.sent, [["chatLine", { from: "a", to: "b" }]]);
  assert.ok(!JSON.stringify(c.sent).includes("Hi"));
});

test("invalid messages are ignored", () => {
  const { clients, chat } = setup("host", "a");
  const [host, a] = clients;
  chat(a, null);
  chat(a, { to: "host", text: "   " });
  chat(a, { to: "host", text: "x".repeat(501) });
  chat(a, { to: "a", text: "me" });
  chat(a, { to: 5, text: "number" });
  chat(a, { to: "host", text: { evil: true } });
  assert.equal(host.sent.length + a.sent.length, 0);
});

test("messages to everybody are read by everybody", () => {
  const { clients, chat } = setup("host", "a", "b", "c");
  chat(clients[1], { to: "all", text: "Good morning" });
  clients.forEach(client => {
    assert.deepEqual(client.sent.map(([command]) => command), ["chat"]);
    assert.equal(client.sent[0][1].text, "Good morning");
    assert.equal(client.sent[0][1].to, "all");
  });
});
