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

test("at night only the storyteller can talk in private with players", () => {
  const { voice, clients, state, talk } = setup("host", "a", "b", "c");
  const [host, a, b, c] = clients;
  const night = (ws, isNight) => voice.handle(ws, { action: "night", isNight });
  talk(a, b);
  voice.handle(c, { action: "invite", user: a.voice.user });
  night(a, true);
  assert.equal(state(a).isNight, false);
  assert.notEqual(a.voice.room, "square");
  night(host, true);
  assert.equal(state(a).isNight, true);
  // talks and invitations between players end
  assert.equal(a.voice.room, "square");
  assert.equal(b.voice.room, "square");
  assert.equal(state(a).invites.length, 0);
  voice.handle(a, { action: "invite", user: b.voice.user });
  assert.equal(state(b).invites.length, 0);
  // both directions work with the storyteller
  talk(a, host);
  assert.equal(a.voice.room, host.voice.room);
  talk(host, b);
  assert.equal(b.voice.room, a.voice.room);
  // players don't stay behind on their own
  voice.handle(host, { action: "move", room: "square" });
  assert.equal(a.voice.room, "square");
  assert.equal(b.voice.room, "square");
  night(host, false);
  talk(a, b);
  assert.notEqual(a.voice.room, "square");
});

test("cameras in the Town Square are off at night", () => {
  const { voice, clients, state, talk } = setup("host", "a", "b");
  const [host, a, b] = clients;
  const night = isNight => voice.handle(host, { action: "night", isNight });
  // what a client is told about the cameras of everybody
  const cameras = ws => state(ws).users.map(({ video }) => video);
  clients.forEach(ws => voice.handle(ws, { action: "media", video: true }));
  assert.deepEqual(cameras(b), [true, true, true]);
  night(true);
  clients.forEach(ws => assert.deepEqual(cameras(ws), [false, false, false]));
  // cannot be turned on either
  voice.handle(a, { action: "media", video: true });
  assert.deepEqual(cameras(b), [false, false, false]);
  // returns in a talk and in the morning, without being reported again
  talk(host, a);
  assert.deepEqual(cameras(a), [true, true, false]);
  assert.deepEqual(cameras(b), [false, false, false]);
  voice.handle(host, { action: "move", room: "square" });
  assert.deepEqual(cameras(a), [false, false, false]);
  voice.handle(b, { action: "media", video: false });
  night(false);
  assert.deepEqual(cameras(b), [true, true, false]);
});

test("nobody can see who talks to the storyteller at night", () => {
  const { voice, clients, state, talk } = setup("host", "a", "b", "c");
  const [host, a, b, c] = clients;
  voice.handle(c, { action: "leave" });
  voice.handle(host, { action: "night", isNight: true });
  const before = state(b).users.map(({ playerId, room }) => [playerId, room]);
  talk(a, host);
  voice.handle(a, { action: "media", audio: true, video: true });
  const { room, peer } = a.voice;
  [b, c].forEach(ws => {
    const { users } = state(ws);
    assert.deepEqual(users.map(u => [u.playerId, u.room]), before);
    assert.ok(users.every(({ video }) => !video));
    const text = JSON.stringify(state(ws));
    [room, peer, host.voice.peer].forEach(id => assert.ok(!text.includes(id)));
  });
  // the ones involved know where they are
  [host, a].forEach(ws => {
    const rooms = state(ws).users.map(user => user.room);
    assert.deepEqual(rooms, [room, room, "square"]);
  });
  // no connection to somebody in another room
  voice.handle(a, { action: "signal", from: peer, to: b.voice.peer, data: 1 });
  assert.ok(!b.sent.some(([command]) => command === "voiceSignal"));
  // the morning does not reveal it either
  b.sent.length = 0;
  voice.handle(host, { action: "night", isNight: false });
  b.sent.forEach(([, { users }]) =>
    assert.ok(users.every(user => user.room === "square"))
  );
  assert.equal(a.voice.room, "square");
});

test("the corners are closed at night", () => {
  const { voice, clients } = setup("host", "a", "b");
  const [host, a, b] = clients;
  voice.handle(host, { action: "move", room: "north" });
  voice.handle(a, { action: "move", room: "north" });
  voice.handle(host, { action: "night", isNight: true });
  clients.forEach(ws => assert.equal(ws.voice.room, "square"));
  const { peer } = b.voice;
  clients.forEach(ws => voice.handle(ws, { action: "move", room: "east" }));
  clients.forEach(ws => assert.equal(ws.voice.room, "square"));
  assert.equal(b.voice.peer, peer); // connections are not interrupted
  voice.handle(host, { action: "night", isNight: false });
  voice.handle(a, { action: "move", room: "east" });
  assert.equal(a.voice.room, "east");
});
