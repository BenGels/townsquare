const initialState = () => ({
  self: "", // own voice user ID, empty while not connected to voice
  isJoining: false,
  audio: false,
  video: false,
  error: "",
  rooms: [],
  users: [],
  invites: [],
  invited: [],
  recallEnd: 0, // local timestamp when everybody returns to the Town Square
  streams: {}, // map of peer ID to MediaStream
  localStream: null,
  // preferred devices, empty for the default
  audioDevice: localStorage.getItem("audioDevice") || "",
  videoDevice: localStorage.getItem("videoDevice") || "",
});

const getters = {
  // own entry in the list of users, undefined while not connected to voice
  me: ({ users, self }) => users.find(({ user }) => user === self),
  // everybody in the same room, including ourselves
  roomMates: ({ users }, { me }) =>
    me ? users.filter(({ room }) => room === me.room) : [],
  nameOf:
    (state, getters, { players }) =>
    ({ playerId }) => {
      if (playerId === "host") return "Storyteller";
      const player = players.players.find(({ id }) => id === playerId);
      return player ? player.name : "Guest";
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
