// Leads the Storyteller through the preparation of a round.
const STEPS = ["seats", "link", "script", "roles", "send", "night"];

const state = () => ({
  step: "", // empty while there is nothing to prepare
  isNext: false, // another round with the same players
  isReset: false, // the last game is already cleared
});

const getters = {
  // the players of another round are already here
  steps: ({ isNext }) => STEPS.filter((step) => !isNext || step !== "link"),
};

const mutations = {
  start(state, { isNext = false } = {}) {
    state.step = STEPS[0];
    state.isNext = isNext;
    state.isReset = false;
  },
  restore(state, saved) {
    if (!saved || !STEPS.includes(saved.step)) return;
    state.step = saved.step;
    state.isNext = !!saved.isNext;
    state.isReset = !!saved.isReset;
  },
  setReset(state) {
    state.isReset = true;
  },
  go(state, step) {
    state.step = step;
  },
  /** A step is done, also if that happened without the guide. */
  finish(state, step) {
    if (state.step !== step) return;
    const steps = getters.steps(state);
    state.step = steps[steps.indexOf(step) + 1] || "";
  },
  close(state) {
    state.step = "";
  },
};

export default { namespaced: true, state, getters, mutations };
