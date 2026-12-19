// Information the Storyteller shows a single player, mostly at night.

// cards that start a message, in the order they are offered
export const CARDS = [
  { id: "ability", text: "Use your ability?", color: "brown" },
  { id: "choice", text: "Make a choice", color: "brown" },
  { id: "notinplay", text: "These characters are not in play", color: "blue" },
  { id: "demon", text: "This is the Demon", color: "red" },
  { id: "minions", text: "These are your Minions", color: "red" },
  { id: "youare", text: "You are", color: "purple" },
  { id: "playeris", text: "This player is", color: "purple" },
  { id: "selected", text: "This character selected you", color: "green" },
];

// short answers and numbers
export const WORDS = [
  { id: "gotit", text: "Got it", icon: "thumbs-up" },
  { id: "yes", text: "Yes", icon: "check" },
  { id: "no", text: "No", icon: "times" },
  { id: "good", text: "Good", icon: "thumbs-up" },
  { id: "evil", text: "Evil", icon: "thumbs-down" },
  ...["Zero", "One", "Two", "Three", "Four", "Five"].map((text, index) => ({
    id: String(index),
    text,
    number: index,
  })),
];

let lastId = 0;
export const newInfoId = () =>
  (Date.now().toString(36) + (lastId++ % 1000).toString(36)).slice(-20);

const initialState = () => ({
  target: "", // player ID the Storyteller is writing to
  drafts: {}, // player ID to the parts of the message being put together
  sent: {}, // player ID to { id, seen } of the last message sent
  received: null, // { id, items, at } shown to a player until seen
  last: null, // the last information a player received, to see it again
});

const mutations = {
  open(state, playerId) {
    state.target = playerId;
  },
  close(state) {
    state.target = "";
  },
  setDraft(state, { playerId, items }) {
    state.drafts = { ...state.drafts, [playerId]: items };
  },
  // the socket sends it, see socket.js
  send(state, { to, id }) {
    state.sent = { ...state.sent, [to]: { id, seen: false } };
  },
  seen(state, { from, id }) {
    const sent = state.sent[from];
    if (!sent || sent.id !== id) return;
    state.sent = { ...state.sent, [from]: { id, seen: true } };
  },
  // the Storyteller no longer needs to see if it was seen
  forget(state, playerId) {
    const sent = { ...state.sent };
    delete sent[playerId];
    state.sent = sent;
  },
  receive(state, info) {
    state.received = info;
    state.last = info;
  },
  // show the last information again, it was already seen
  reopen(state) {
    if (state.last) state.received = { ...state.last, isAgain: true };
  },
  // the socket tells the Storyteller, see socket.js
  // eslint-disable-next-line no-unused-vars
  dismiss(state, id) {
    state.received = null;
  },
  reset(state) {
    Object.assign(state, initialState());
  },
};

export default {
  namespaced: true,
  state: initialState(),
  mutations,
};
