import { t } from "../../i18n/index.js";
import { loadGate } from "../gate.js";

const initialState = () => ({
  self: "", // own voice user ID, empty while not connected to voice
  isJoining: false,
  audio: false,
  video: false,
  isVideoPaused: false, // turns on again in the morning
  error: "",
  rooms: [],
  isNight: false, // as enforced by the server
  users: [],
  invites: [],
  invited: [],
  recallEnd: 0, // local timestamp when everybody returns to the Town Square
  streams: {}, // map of peer ID to MediaStream
  speaking: [], // peer IDs of everybody we hear speaking, including our own
  localStream: null,
  // preferred devices, empty for the default
  audioDevice: localStorage.getItem("audioDevice") || "",
  videoDevice: localStorage.getItem("videoDevice") || "",
  gate: loadGate(), // our microphone is silent below this, 0 to 100
});

const getters = {
  // own entry in the list of users, undefined while not connected to voice
  me: ({ users, self }) => users.find(({ user }) => user === self),
  // all cameras in the Town Square stay off at night
  isCameraBlocked: ({ isNight }, { me }) =>
    isNight && !!me && me.room === "square",
  // everybody in the same room, including ourselves
  roomMates: ({ users }, { me }) =>
    me ? users.filter(({ room }) => room === me.room) : [],
  // talking to somebody outside of the Town Square
  isTalking: (state, { me, roomMates }) =>
    !!me && me.room !== "square" && roomMates.length > 1,
  // whether we can ask somebody for a private talk, also checked by the server
  canInvite:
    ({ rooms, isNight }, { me }) =>
    (user) => {
      if (!me || user === me) return false;
      const isWithHost = [me, user].some((u) => u.playerId === "host");
      if (isNight && !isWithHost) return false;
      const isPublic = rooms.some(({ id }) => id === me.room);
      return isPublic || user.room !== me.room;
    },
  nameOf:
    (state, getters, { players }) =>
    ({ playerId }) => {
      if (playerId === "host") return t("Storyteller");
      const player = players.players.find(({ id }) => id === playerId);
      return player ? player.name : t("Guest");
    },
};

const mutations = {
  // request something from the voice client, handled in the socket plugin
  command() {},
  update(state, changes) {
    Object.assign(state, changes);
  },
  reset(state) {
    Object.assign(state, initialState());
  },
};

export default {
  namespaced: true,
  state: initialState,
  getters,
  mutations,
};
