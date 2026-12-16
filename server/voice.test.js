const test = require("node:test");
const assert = require("node:assert/strict");
const createVoice = require("./voice");

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function setup(...names) {
  const voice = createVoice({
    send: (ws, command, params) => ws.sent.push([command, params]),
    recallDuration: 40,
    inviteDuration: 60
  });
  const clients = names.map(playerId => {
    const ws = { playerId, channel: "test", sent: [] };
    voice.connect(ws);
    voice.handle(ws, { action: "join", audio: true });
    return ws;
  });
  const state = ws => ws.sent.filter(([c]) => c === "voiceState").pop()[1];
  const talk = (from, to) => {
    voice.handle(from, { action: "invite", user: to.voice.user });
    voice.handle(to, { action: "accept", invite: state(to).invites[0].id });
  };
  return { voice, clients, state, talk };
}

test("private rooms need an invitation, except for the storyteller", () => {
  const { voice, clients, talk } = setup("host", "a", "b", "c");
  const [host, a, b, c] = clients;
  talk(a, b);
  assert.equal(a.voice.room, b.voice.room);
  assert.notEqual(a.voice.room, "square");
  voice.handle(c, { action: "move", room: a.voice.room });
  assert.equal(c.voice.room, "square");
  voice.handle(c, { action: "move", room: "made-up" });
  assert.equal(c.voice.room, "square");
  voice.handle(c, { action: "move", room: "north" });
  assert.equal(c.voice.room, "north");
  voice.handle(host, { action: "move", room: a.voice.room });
  assert.equal(host.voice.room, a.voice.room);
  talk(a, c);
  assert.equal(c.voice.room, a.voice.room);
});

test("invitations are personal and expire", async () => {
  const { voice, clients, state } = setup("a", "b", "c");
  const [a, b, c] = clients;
  voice.handle(a, { action: "invite", user: b.voice.user });
  const { id } = state(b).invites[0];
  assert.equal(state(c).invites.length, 0);
  voice.handle(c, { action: "accept", invite: id });
  assert.equal(c.voice.room, "square");
  await wait(80);
  voice.handle(b, { action: "accept", invite: id });
  assert.equal(b.voice.room, "square");
});

test("signaling stays within a room or involves the Town Square", () => {
  const { voice, clients, talk } = setup("a", "b", "c");
  const [a, b, c] = clients;
  const signal = (from, to, peer = from.voice.peer) =>
    voice.handle(from, { action: "signal", from: peer, to, data: 1 });
  const received = ws => ws.sent.filter(([x]) => x === "voiceSignal").length;
  const oldPeer = a.voice.peer;
  signal(c, a.voice.peer);
  assert.equal(received(a), 1);
  talk(a, b);
  voice.handle(c, { action: "move", room: "north" });
  signal(c, a.voice.peer);
  signal(c, oldPeer);
  signal(a, b.voice.peer, oldPeer);
  assert.equal(received(a), 1);
  assert.equal(received(b), 0);
  signal(a, b.voice.peer);
  assert.equal(received(b), 1);
  voice.handle(c, { action: "move", room: "square" });
  signal(c, a.voice.peer);
  assert.equal(received(a), 2);
});

test("only the storyteller recalls everybody after the countdown", async () => {
  const { voice, clients, state, talk } = setup("host", "a", "b", "c");
  const [host, a, b, c] = clients;
  talk(a, b);
  voice.handle(c, { action: "move", room: "east" });
  voice.handle(a, { action: "recall" });
  assert.equal(state(a).recallIn, null);
  voice.handle(host, { action: "recall" });
  assert.ok(state(c).recallIn > 0);
  voice.handle(a, { action: "cancelRecall" });
  assert.notEqual(a.voice.room, "square");
  await wait(60);
  clients.forEach(ws => assert.equal(ws.voice.room, "square"));
  assert.equal(state(a).recallIn, null);
});

test("recall can be cancelled", async () => {
  const { voice, clients, talk } = setup("host", "a", "b");
  const [host, a, b] = clients;
  talk(a, b);
  voice.handle(host, { action: "recall" });
  voice.handle(host, { action: "cancelRecall" });
  await wait(60);
  assert.notEqual(a.voice.room, "square");
});

test("disconnecting cleans up and malformed input is ignored", () => {
  const { voice, clients, state } = setup("a", "b");
  const [a, b] = clients;
  voice.handle(a, null);
  voice.handle(a, { action: "constructor" });
  voice.handle(a, { action: "invite", user: b.voice.user });
  voice.disconnect(a);
  assert.equal(state(b).users.length, 1);
  assert.equal(state(b).invites.length, 0);
});
