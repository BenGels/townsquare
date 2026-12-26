import { realRoleId, turnRoleId } from "../../reminders.js";
import { sideOf } from "../../reveal.js";

const NEWPLAYER = {
  name: "",
  id: "",
  role: {},
  reminders: [],
  isVoteless: false,
  canVoteTwice: false, // a Banshee killed by the Demon, see votes.js
  isDead: false,
  diedIn: "", // "day" or "night" until the next dawn, only for the Storyteller
  pronouns: "",
};

const state = () => ({
  players: [],
  fabled: [],
  bluffs: [],
  // who the Storyteller switched on or off in the night order, like
  // { "first:monk": true, "other:monk": false }
  nightTurns: {},
});

/** the character with this ID, which may not be the one at the seat */
const roleById = ({ role }, id, { roles }, { rolesJSONbyId }) =>
  !id || id === role.id ? role : roles.get(id) || rolesJSONbyId.get(id) || {};

const getters = {
  alive({ players }) {
    return players.filter((player) => !player.isDead).length;
  },
  nonTravelers({ players }) {
    const nonTravelers = players.filter(
      (player) => player.role.team !== "traveler",
    );
    return Math.min(nonTravelers.length, 15);
  },
  // calculate a Map of player => night order
  nightOrder({ players, fabled }, { turnRoleOf }) {
    const firstNight = [0];
    const otherNight = [0];
    players.forEach((player) => {
      const role = turnRoleOf(player);
      if (role.firstNight && !firstNight.includes(role.firstNight)) {
        firstNight.push(role.firstNight);
      }
      if (role.otherNight && !otherNight.includes(role.otherNight)) {
        otherNight.push(role.otherNight);
      }
    });
    fabled.forEach((role) => {
      if (role.firstNight && !firstNight.includes(role.firstNight)) {
        firstNight.push(role.firstNight);
      }
      if (role.otherNight && !otherNight.includes(role.otherNight)) {
        otherNight.push(role.otherNight);
      }
    });
    firstNight.sort((a, b) => a - b);
    otherNight.sort((a, b) => a - b);
    const nightOrder = new Map();
    players.forEach((player) => {
      const role = turnRoleOf(player);
      const first = Math.max(firstNight.indexOf(role.firstNight), 0);
      const other = Math.max(otherNight.indexOf(role.otherNight), 0);
      nightOrder.set(player, { first, other });
    });
    fabled.forEach((role) => {
      const first = Math.max(firstNight.indexOf(role.firstNight), 0);
      const other = Math.max(otherNight.indexOf(role.otherNight), 0);
      nightOrder.set(role, { first, other });
    });
    return nightOrder;
  },
  /** What the reveal shows for a player: { role, side } */
  revealOf: (state, getters, rootState, rootGetters) => (player) => {
    const role = roleById(player, realRoleId(player), rootState, rootGetters);
    return { role, side: role.id ? sideOf({ ...player, role }) : "" };
  },
  /** the character a player has a turn as, see reminders.js */
  turnRoleOf: (state, getters, rootState, rootGetters) => (player) =>
    roleById(player, turnRoleId(player), rootState, rootGetters),
};

/**
 * Turn up the tokens of some players. Several at once follow each other.
 * @param entries [player, revealed]
 */
const turnUp = (entries) => {
  const isNew = ([player]) => !player.isRevealed;
  const count = entries.filter(isNew).length;
  let delay = 0;
  entries.filter(isNew).forEach(([player]) => {
    player.revealDelay = count > 1 ? delay++ * 180 : 0;
    player.isRevealed = true;
  });
  entries.forEach(([player, revealed]) => {
    player.revealed = revealed;
  });
};

const actions = {
  randomize({ state, commit }) {
    const players = state.players
      .map((a) => [Math.random(), a])
      .sort((a, b) => a[0] - b[0])
      .map((a) => a[1]);
    commit("set", players);
  },
  clearRoles({ state, commit, rootState }) {
    let players;
    if (rootState.session.isSpectator) {
      players = state.players.map((player) => {
        if (player.role.team !== "traveler") {
          player.role = {};
        }
        player.reminders = [];
        return player;
      });
    } else {
      commit("session/setReveal", false, { root: true });
      commit("setNightCount", null, { root: true });
      players = state.players.map(({ name, id, pronouns }) => ({
        ...NEWPLAYER,
        name,
        id,
        pronouns,
      }));
      commit("setFabled", { fabled: [] });
    }
    commit("set", players);
    commit("setBluff");
    commit("setNightTurns");
  },
};

const mutations = {
  setNightTurn(state, { key, isActive }) {
    if (isActive === undefined) delete state.nightTurns[key];
    else state.nightTurns[key] = isActive;
  },
  setNightTurns(state, turns = {}) {
    state.nightTurns = turns;
  },
  clear(state) {
    state.nightTurns = {};
    state.players = [];
    state.bluffs = [];
    state.fabled = [];
  },
  set(state, players = []) {
    state.players = players;
  },
  /**
  The update mutation also has a property for isFromSockets
  this property can be addded to payload object for any mutations
  then can be used to prevent infinite loops when a property is
  able to be set from multiple different session on websockets.
  An example of this is in the sendPlayerPronouns and _updatePlayerPronouns
  in socket.js.
   */
  update(state, { player, property, value }) {
    const index = state.players.indexOf(player);
    if (index >= 0) {
      state.players[index][property] = value;
    }
  },
  /** The Storyteller reveals players to everybody. */
  reveal(state, players) {
    turnUp(players.map((player) => [player, null]));
  },
  /**
   * What is revealed by now, by seat: { role, side } or nothing for a token
   * that is still turned over. The own notes of a player are not touched.
   */
  setRevealed(state, seats) {
    const entries = state.players.map((player, index) => [player, seats[index]]);
    entries
      .filter(([, revealed]) => !revealed)
      .forEach(([player]) => {
        player.isRevealed = false;
        player.revealed = null;
      });
    turnUp(entries.filter(([, revealed]) => revealed));
  },
  add(state, name) {
    state.players.push({
      ...NEWPLAYER,
      name,
    });
  },
  remove(state, index) {
    state.players.splice(index, 1);
  },
  swap(state, [from, to]) {
    [state.players[from], state.players[to]] = [
      state.players[to],
      state.players[from],
    ];
  },
  move(state, [from, to]) {
    state.players.splice(to, 0, state.players.splice(from, 1)[0]);
  },
  setBluff(state, { index, role } = {}) {
    if (index !== undefined) {
      state.bluffs.splice(index, 1, role);
    } else {
      state.bluffs = [];
    }
  },
  setFabled(state, { index, fabled } = {}) {
    if (index !== undefined) {
      state.fabled.splice(index, 1);
    } else if (fabled) {
      if (!Array.isArray(fabled)) {
        state.fabled.push(fabled);
      } else {
        state.fabled = fabled;
      }
    }
  },
};

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations,
};
