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
});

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
  mutations,
};
