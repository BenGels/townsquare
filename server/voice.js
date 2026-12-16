const { randomBytes } = require("crypto");

const SQUARE = "square";
// public voice rooms that everybody can enter freely
const PUBLIC_ROOMS = [
  { id: SQUARE, name: "Town Square" },
  { id: "north", name: "North Corner" },
  { id: "east", name: "East Corner" },
  { id: "south", name: "South Corner" },
  { id: "west", name: "West Corner" }
];
const MAX_VOICE_USERS = 21; // 20 seats + storyteller

const newId = () => randomBytes(9).toString("base64url");
const isHost = ws => ws.playerId === "host";
const isPublic = room => PUBLIC_ROOMS.some(({ id }) => id === room);

/**
 * Server side state of all voice rooms. Clients can only request changes, so
 * private rooms, invitations and the recall are always enforced here.
 * Audio and video are peer-to-peer, only the WebRTC signaling passes through.
 * @param send function(ws, command, params)
 */
module.exports = function createVoice({
  send,
  iceServers = [],
  recallDuration = 10000,
  inviteDuration = 30000
}) {
  const sessions = new Map();

  const members = (session, room) =>
    [...session.clients].filter(ws => ws.voice && ws.voice.room === room);

  // At night everybody is in the Town Square, except for private talks with the
  // storyteller. This is checked after every change, so it does not
  // matter how somebody got there, e.g. because the storyteller left a talk.
  function enforceNight(session) {
    if (!session.isNight) return;
    removeInvites(session, ({ from, to }) => !isHost(from) && !isHost(to));
    session.clients.forEach(ws => {
      if (!ws.voice) return;
      const { room } = ws.voice;
      if (isPublic(room) || !members(session, room).some(isHost)) {
        moveTo(ws, SQUARE);
      }
    });
  }

  // Nobody may find out who the storyteller is talking to at night. For others,
  // both still seem to be in the Town Square, but without a peer to connect to.
  function isHidden(session, ws, viewer) {
    if (!session.isNight || isHost(viewer) || isPublic(ws.voice.room)) {
      return false;
    }
    return !viewer.voice || viewer.voice.room !== ws.voice.room;
  }

  function describe(session, ws, viewer) {
    const user = { ...ws.voice, playerId: ws.playerId };
    // There are no cameras in the Town Square at night. This is only hidden and
    // not stored, otherwise a camera would still count as off in the morning.
    if (session.isNight && user.room === SQUARE) user.video = false;
    return isHidden(session, ws, viewer)
      ? { ...user, room: SQUARE, peer: "", video: false }
      : user;
  }

  function sendState(session) {
    enforceNight(session);
    const speakers = [...session.clients].filter(ws => ws.voice);
    session.clients.forEach(ws => {
      send(ws, "voiceState", {
        self: ws.voice ? ws.voice.user : "",
        rooms: PUBLIC_ROOMS,
        isNight: session.isNight,
        users: speakers.map(speaker => describe(session, speaker, ws)),
        iceServers,
        recallIn: session.recall
          ? Math.max(0, session.recall.at - Date.now())
          : null,
        invites: [...session.invites]
          .filter(([, invite]) => invite.to === ws && invite.from.voice)
          .map(([id, invite]) => ({ id, from: invite.from.voice.user })),
        invited: [...session.invites.values()]
          .filter(invite => invite.from === ws && invite.to.voice)
          .map(invite => invite.to.voice.user)
      });
    });
  }

  function removeInvites(session, condition) {
    session.invites.forEach((invite, id) => {
      if (!condition(invite)) return;
      clearTimeout(invite.timer);
      session.invites.delete(id);
    });
  }

  // The peer ID changes with every move, so that late signaling messages from
  // a previous room can never reach or connect to somebody in the new one.
  function moveTo(ws, room) {
    if (ws.voice.room === room) return;
    ws.voice.room = room;
    ws.voice.peer = newId();
  }

  function leave(session, ws) {
    removeInvites(session, ({ from, to }) => from === ws || to === ws);
    ws.voice = null;
  }

  function finishRecall(session) {
    session.recall = null;
    removeInvites(session, () => true);
    session.clients.forEach(ws => ws.voice && moveTo(ws, SQUARE));
    sendState(session);
  }

  const actions = {
    join(session, ws, { audio, video }) {
      if (ws.voice) return;
      const count = [...session.clients].filter(({ voice }) => voice).length;
      if (count >= MAX_VOICE_USERS) return;
      ws.voice = {
        user: newId(),
        peer: newId(),
        room: SQUARE,
        audio: audio === true,
        video: video === true
      };
    },
    leave,
    media(session, ws, { audio, video }) {
      ws.voice.audio = audio === true;
      ws.voice.video = video === true;
    },
    move(session, ws, { room }) {
      // only the storyteller can enter a private room without an invitation
      const isAllowed =
        isPublic(room) ||
        (ws.playerId === "host" && members(session, room).length > 0);
      if (!isAllowed) return;
      // the corners are closed at night
      if (session.isNight && isPublic(room) && room !== SQUARE) return;
      removeInvites(session, ({ from }) => from === ws);
      moveTo(ws, room);
    },
    invite(session, ws, { user }) {
      const to = [...session.clients].find(
        ({ voice }) => voice && voice.user === user
      );
      if (!to || to === ws) return;
      if (session.isNight && !isHost(ws) && !isHost(to)) return;
      if (to.voice.room === ws.voice.room && !isPublic(ws.voice.room)) return;
      const invites = [...session.invites.values()];
      if (invites.some(i => i.from === ws && i.to === to)) return;
      const id = newId();
      const timer = setTimeout(() => {
        session.invites.delete(id);
        sendState(session);
      }, inviteDuration);
      session.invites.set(id, { from: ws, to, timer });
    },
    accept(session, ws, { invite: id }) {
      const invite = session.invites.get(id);
      if (!invite || invite.to !== ws) return;
      const { from } = invite;
      // joining somebody else withdraws your own open invitations
      removeInvites(session, i => i === invite || i.from === ws);
      if (isPublic(from.voice.room)) moveTo(from, newId());
      moveTo(ws, from.voice.room);
    },
    decline(session, ws, { invite: id }) {
      const invite = session.invites.get(id);
      if (!invite || invite.to !== ws) return;
      removeInvites(session, i => i === invite);
    },
    night(session, ws, { isNight }) {
      if (!isHost(ws)) return;
      // a talk that lasts until the morning must not be revealed either
      if (session.isNight && isNight !== true) {
        session.clients.forEach(client => {
          if (client.voice && !isPublic(client.voice.room)) {
            moveTo(client, SQUARE);
          }
        });
      }
      session.isNight = isNight === true;
    },
    recall(session, ws) {
      if (ws.playerId !== "host" || session.recall) return;
      session.recall = {
        at: Date.now() + recallDuration,
        timer: setTimeout(() => finishRecall(session), recallDuration)
      };
    },
    cancelRecall(session, ws) {
      if (ws.playerId !== "host" || !session.recall) return;
      clearTimeout(session.recall.timer);
      session.recall = null;
    }
  };
  const withoutVoice = ["join", "night", "recall", "cancelRecall"];

  return {
    connect(ws) {
      if (!sessions.has(ws.channel)) {
        sessions.set(ws.channel, {
          clients: new Set(),
          invites: new Map(),
          recall: null,
          isNight: false
        });
      }
      const session = sessions.get(ws.channel);
      ws.voice = null;
      session.clients.add(ws);
      sendState(session);
    },
    disconnect(ws) {
      const session = sessions.get(ws.channel);
      if (!session || !session.clients.delete(ws)) return;
      leave(session, ws);
      if (session.clients.size) return sendState(session);
      if (session.recall) clearTimeout(session.recall.timer);
      sessions.delete(ws.channel);
    },
    handle(ws, params) {
      const session = sessions.get(ws.channel);
      if (!session || !session.clients.has(ws)) return;
      if (!params || typeof params !== "object") return;
      const { action } = params;
      if (!ws.voice && !withoutVoice.includes(action)) return;
      if (action === "signal") {
        // Both sides need to be in the same room right now, or one of them in
        // the Town Square, which can be seen (but not heard) from everywhere
        // by day.
        const { to, from, data } = params;
        if (from !== ws.voice.peer) return;
        const target = [...session.clients].find(
          client => client !== ws && client.voice && client.voice.peer === to
        );
        if (!target) return;
        const rooms = [ws.voice.room, target.voice.room];
        if (
          rooms[0] === rooms[1] ||
          (!session.isNight && rooms.includes(SQUARE))
        ) {
          send(target, "voiceSignal", { from, data });
        }
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(actions, action)) return;
      actions[action](session, ws, params);
      sendState(session);
    }
  };
};
