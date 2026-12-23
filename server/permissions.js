const { createHash } = require("crypto");

const MAX_TEXT = 100;

// only ever created by the server itself, not even by the Storyteller
const isReserved = command =>
  /^(voice|chat|info|host|welcome|handover)/i.test(command);

const isSeat = index => Number.isInteger(index) && index >= -1 && index < 100;
const isVote = vote => vote === true || vote === false || vote === 2;
const isText = text => typeof text === "string" && text.length <= MAX_TEXT;

/**
 * Everybody knows the ID of a player, so it can't prove who somebody is. It is
 * made from a secret key that only the browser of that player has.
 * @returns {string} the ID, or an empty string without a valid key
 */
function playerIdOf(key) {
  if (typeof key !== "string" || !/^[0-9a-f]{32,64}$/.test(key)) return "";
  return createHash("sha256").update("player:" + key).digest("hex").slice(0, 24);
}

// What players may tell the Storyteller. The ID always comes from the server.
const toHost = {
  getGamestate: id => id,
  bye: id => id,
  claim: (id, [index]) => (isSeat(index) ? [index, id] : undefined),
  rename: (id, { name }) => (isText(name) ? { id, name } : undefined),
  giveToken: (id, { from, to }) =>
    isSeat(from) && isSeat(to) ? { from, to, id } : undefined,
  vote: (id, [index, vote]) =>
    isSeat(index) && isVote(vote) ? [index, vote, false, id] : undefined
};

// What players may tell everybody. The seats are only known to the clients, so
// they compare the ID with the one on the seat.
const toAll = {
  vote: toHost.vote,
  pronouns: (id, [index, value]) =>
    isSeat(index) && isText(value) ? [index, value, id] : undefined
};

const own = (rules, command) =>
  Object.prototype.hasOwnProperty.call(rules, command) && rules[command];

/**
 * Decide what happens with a message that is passed on to others.
 * @param playerId sender, "host" for the Storyteller
 * @param message parsed message: [command, params]
 * @returns {{to: string, message: []}[]} who gets what, "all" is everybody else
 */
function route(playerId, message) {
  if (!Array.isArray(message) || typeof message[0] !== "string") return [];
  const [command, params] = message;
  if (playerId === "host") {
    if (command !== "direct") {
      return isReserved(command) ? [] : [{ to: "all", message }];
    }
    return Object.entries(params || {})
      .filter(
        ([, inner]) =>
          Array.isArray(inner) &&
          typeof inner[0] === "string" &&
          !isReserved(inner[0])
      )
      .map(([to, inner]) => ({ to, message: inner }));
  }
  const pass = (rules, to, [name, value]) => {
    const rule = own(rules, name);
    const clean = rule && rule(playerId, Object(value));
    return clean === undefined || clean === false
      ? []
      : [{ to, message: [name, clean] }];
  };
  try {
    if (command === "direct") return pass(toHost, "host", params.host);
    if (own(toAll, command)) return pass(toAll, "all", message);
    return pass(toHost, "host", message);
  } catch (e) {
    return []; // not in the expected form
  }
}

module.exports = { playerIdOf, route };
