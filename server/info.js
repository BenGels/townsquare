const MAX_ITEMS = 20;
const TYPES = ["card", "word", "player", "role", "text"];
// players answer without the Storyteller's cards
const ANSWER_TYPES = ["word", "player", "role", "text"];
// the longest text each property may have
const LIMITS = { id: 60, name: 60, team: 20, text: 200 };

/** Keep only known properties of a part of a message, as short strings. */
function cleanItem(item) {
  if (!item || typeof item !== "object" || !TYPES.includes(item.type)) return;
  const clean = { type: item.type };
  for (const [key, limit] of Object.entries(LIMITS)) {
    const value = item[key];
    if (typeof value !== "string") continue;
    const text = value.trim();
    if (text && text.length <= limit) clean[key] = text;
  }
  if (clean.type === "text" ? !clean.text : !clean.id && !clean.name) return;
  return clean;
}

/**
 * Information the storyteller shows a single player, mostly at night: a
 * message made of cards, words, players and characters. Only the storyteller
 * can send it and only that player receives it. The player tells when they
 * have seen it, and can answer with words, players, characters and own words,
 * which only the storyteller receives.
 * @param ws sender
 * @param command "info" from the storyteller, "infoSeen" or "infoReply" from
 * a player
 * @param params { to, id, items }, { id } or { id, items }
 * @param clients everybody in the same session, including the sender
 * @param send function(ws, command, params)
 */
module.exports = function handleInfo(ws, command, params, clients, send) {
  if (!params || typeof params !== "object") return;
  const id = params.id;
  if (typeof id !== "string" || !/^[0-9a-z]{1,20}$/.test(id)) return;
  const cleanItems = (items, types) =>
    Array.isArray(items)
      ? items
          .slice(0, MAX_ITEMS)
          .map(cleanItem)
          .filter(item => item && types.includes(item.type))
      : [];
  if (command === "infoReply") {
    if (ws.playerId === "host") return;
    const items = cleanItems(params.items, ANSWER_TYPES);
    if (!items.length) return;
    const reply = { from: ws.playerId, id, items, at: Date.now() };
    clients
      .filter(client => client.playerId === "host")
      .forEach(client => send(client, "infoReply", reply));
    return;
  }
  if (command === "infoSeen") {
    if (ws.playerId === "host") return;
    clients
      .filter(client => client.playerId === "host")
      .forEach(client => send(client, "infoSeen", { from: ws.playerId, id }));
    return;
  }
  if (command !== "info" || ws.playerId !== "host") return;
  const { to } = params;
  if (typeof to !== "string" || !to || to === "host") return;
  const items = cleanItems(params.items, TYPES);
  if (!items.length) return;
  clients
    .filter(client => client.playerId === to)
    .forEach(client => send(client, "info", { id, items, at: Date.now() }));
};
