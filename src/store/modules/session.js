/**
 * Handle a vote request.
 * If the vote is from a seat that is already locked, ignore it.
 * @param state session state
 * @param index seat of the player in the circle
 * @param vote true or false
 */
import { countVotes, handsOf, majorityOf } from "../../votes.js";

const handleVote = (state, [index, vote]) => {
  if (!state.nomination) return;
  state.votes = [...state.votes];
  state.votes[index] = vote === undefined ? !state.votes[index] : vote;
};

const state = () => ({
  sessionId: "",
  isSpectator: false,
  isReconnecting: false,
  isWaiting: false, // the Storyteller has not started the session yet
  isHostVacant: false, // the Storyteller handed over, anybody can take over
  playerCount: 0,
  ping: 0,
  playerId: "",
  claimedSeat: -1,
  nomination: false,
  votes: [],
  lockedVote: 0,
  votingSpeed: 3000,
  isVoteInProgress: false,
  voteHistory: [],
  markedPlayer: -1,
  isVoteHistoryAllowed: true,
  isSecretVote: false, // Organ Grinder: players see only their own vote
  isRolesDistributed: false,
  isReveal: false, // the grimoire is being revealed at the end of the game
  outcome: null, // { id, team }: who won, while it is announced
});

const getters = {};

const actions = {
  /** Every player on a seat learns their character. */
  sendRoles({ state, commit, dispatch }) {
    if (state.isSpectator) return;
    dispatch("endReveal");
    commit("startNightCount", null, { root: true });
    commit("distributeRoles", true);
    setTimeout(() => commit("distributeRoles", false), 2000);
  },
  /** Clear the last game for everybody, the seats and the script stay. */
  newRound({ state, commit, dispatch, rootState }) {
    if (state.isSpectator) return;
    const { fabled } = rootState.players;
    if (state.nomination) commit("nomination");
    commit("startNewRound");
    commit("clearVoteHistory");
    commit("setMarkedPlayer", -1);
    if (rootState.grimoire.isNight) {
      commit("toggleNight", false, { root: true });
    }
    dispatch("players/clearRoles", null, { root: true });
    // they belong to the script
    commit("players/setFabled", { fabled }, { root: true });
  },
  /** All tokens are turned over, the Storyteller reveals them one by one. */
  startReveal({ state, commit }) {
    if (state.isSpectator) return;
    if (state.nomination) commit("nomination");
    commit("players/setRevealed", [], { root: true });
    commit("setReveal", true);
  },
  /** Also before a new game, so its characters don't show up in the reveal. */
  endReveal({ state, commit }) {
    if (state.isReveal && !state.isSpectator) commit("setReveal", false);
  },
};

// mutations helper functions
const set = (key) => (state, val) => {
  state[key] = val;
};

const mutations = {
  setPlayerId: set("playerId"),
  setSpectator: set("isSpectator"),
  setReconnecting: set("isReconnecting"),
  setWaiting: set("isWaiting"),
  setHostVacant: set("isHostVacant"),
  // only passed on to the live session, see socket.js
  startNewRound() {},
  giveUpStoryteller() {},
  takeStoryteller() {},
  unseat() {},
  giveVoteToken() {},
  // a player changes their own name, see socket.js
  rename() {},
  setPlayerCount: set("playerCount"),
  setPing: set("ping"),
  setVotingSpeed: set("votingSpeed"),
  setVoteInProgress: set("isVoteInProgress"),
  setMarkedPlayer: set("markedPlayer"),
  setNomination: set("nomination"),
  setVoteHistoryAllowed: set("isVoteHistoryAllowed"),
  setSecretVote: set("isSecretVote"),
  claimSeat: set("claimedSeat"),
  distributeRoles: set("isRolesDistributed"),
  setReveal: set("isReveal"),
  setOutcome(state, team) {
    // a new object every time, so it can be announced again
    state.outcome = ["good", "evil"].includes(team)
      ? { team, id: Date.now() }
      : null;
  },
  // announced to the players by socket.js
  announceWinner(state, team) {
    mutations.setOutcome(state, team);
  },
  setSessionId(state, sessionId) {
    state.sessionId = sessionId
      .toLocaleLowerCase()
      .replace(/[^0-9a-z]/g, "")
      .substr(0, 10);
  },
  nomination(
    state,
    { nomination, votes, votingSpeed, lockedVote, isVoteInProgress } = {},
  ) {
    state.nomination = nomination || false;
    state.votes = votes || [];
    state.votingSpeed = votingSpeed || state.votingSpeed;
    state.lockedVote = lockedVote || 0;
    state.isVoteInProgress = isVoteInProgress || false;
  },
  /**
   * Create an entry in the vote history log. Requires current player array because it might change later in the game.
   * Only stores votes that were completed.
   * @param state
   * @param players
   */
  addHistory(state, players) {
    if (!state.isVoteHistoryAllowed && state.isSpectator) return;
    // players know only their own vote, there is nothing to write down
    if (state.isSecretVote && state.isSpectator) return;
    if (!state.nomination || state.lockedVote <= players.length) return;
    const nominee = players[state.nomination[1]];
    const isExile = nominee.role.team === "traveler";
    const { hands, counted } = countVotes(
      players,
      state.votes,
      state.nomination,
      state.lockedVote,
    );
    state.voteHistory.push({
      timestamp: new Date(),
      nominator: players[state.nomination[0]].name,
      nominee: players[state.nomination[1]].name,
      type: isExile ? "Exile" : "Execution",
      majority: majorityOf(players, nominee),
      hands,
      // only the Storyteller knows how the votes really counted
      ...(state.isSpectator ? {} : { counted }),
      votes: players
        .map(({ name }, index) => [name, handsOf(state.votes[index])])
        .filter(([, hands]) => hands)
        .map(([name, hands]) => (hands === 2 ? `${name} (×2)` : name)),
    });
  },
  clearVoteHistory(state) {
    state.voteHistory = [];
  },
  /**
   * Store a vote with and without syncing it to the live session.
   * This is necessary in order to prevent infinite voting loops.
   * @param state
   * @param vote
   */
  vote: handleVote,
  voteSync: handleVote,
  lockVote(state, lock) {
    state.lockedVote = lock !== undefined ? lock : state.lockedVote + 1;
  },
};

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations,
};
