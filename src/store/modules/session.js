/**
 * Handle a vote request.
 * If the vote is from a seat that is already locked, ignore it.
 * @param state session state
 * @param index seat of the player in the circle
 * @param vote true or false
 */
import { countVotes, handsOf, majorityOf } from "../../votes";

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
});

const getters = {};

const actions = {};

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
