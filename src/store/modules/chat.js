// A conversation is identified by both people, in any order.
export const keyOf = (a, b) => [a, b].sort().join("|");

// the conversation everybody can read and write in
export const EVERYBODY = "all";

// the conversation a message belongs to
export const keyOfMessage = ({ from, to }) =>
  to === EVERYBODY ? EVERYBODY : keyOf(from, to);

const initialState = () => ({
  messages: [], // { from, to, text, at }, player IDs or "host"
  conversation: "", // key of the open conversation, empty if closed
  unread: {}, // map of conversation key to the number of new messages
  lines: [], // { id, from, to } pairs of players who are writing right now
});

let lineId = 0;

const getters = {
  // everybody we can write to or read along with, newest first
  conversations: ({ messages }) => {
    const keys = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const key = keyOfMessage(messages[i]);
      if (!keys.includes(key)) keys.push(key);
    }
    return keys;
  },
  unreadCount: ({ unread }) =>
    Object.values(unread).reduce((sum, count) => sum + count, 0),
};

const mutations = {
  // open the conversation with somebody, or the one with this key
  open(state, key) {
    state.conversation = key;
    const unread = { ...state.unread };
    delete unread[key];
    state.unread = unread;
  },
  close(state) {
    state.conversation = "";
  },
  // handled in the socket plugin
  send() {},
  add(state, message) {
    state.messages.push(message);
    const key = keyOfMessage(message);
    if (state.conversation !== key && !message.isOwn) {
      state.unread = { ...state.unread, [key]: (state.unread[key] || 0) + 1 };
    }
  },
  addLine(state, { from, to }) {
    state.lines = [...state.lines, { id: ++lineId, from, to }];
  },
  removeLine(state, id) {
    state.lines = state.lines.filter((line) => line.id !== id);
  },
  reset(state) {
    Object.assign(state, initialState());
  },
};

// our own ID in messages
export const ownChatId = ({ session }) =>
  session.isSpectator ? session.playerId : "host";

const actions = {
  // open the conversation between us and somebody else
  openWith({ commit, rootState }, partner) {
    if (partner === EVERYBODY) return commit("open", EVERYBODY);
    commit("open", keyOf(ownChatId(rootState), partner));
  },
};

export default {
  namespaced: true,
  state: initialState,
  getters,
  mutations,
  actions,
};
