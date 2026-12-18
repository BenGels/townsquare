const MAX_LENGTH = 500;
const EVERYBODY = "all"; // the public conversation

/**
 * Written messages. Players can write to the storyteller and the storyteller
 * to everybody, both unseen by others. Players can also write to their
 * neighbours. The storyteller reads along, everybody else only sees that the
 * two of them are writing. The seats are only known to the clients, so the
 * receiver checks if the sender is a neighbour. Messages to "all" are read
 * by everybody.
 * @param ws sender
 * @param params { to, text }
 * @param clients everybody in the same session, including the sender
 * @param send function(ws, command, params)
 */
module.exports = function handleChat(ws, params, clients, send) {
  if (!params || typeof params !== "object") return;
  const { to } = params;
  const text = typeof params.text === "string" ? params.text.trim() : "";
  if (!text || text.length > MAX_LENGTH) return;
  if (typeof to !== "string" || !to || to === ws.playerId) return;
  const from = ws.playerId;
  const message = { from, to, text, at: Date.now() };
  if (to === EVERYBODY) {
    clients.forEach(client => send(client, "chat", message));
    return;
  }
  const isWithHost = from === "host" || to === "host";
  clients.forEach(client => {
    if ([from, to, "host"].includes(client.playerId)) {
      send(client, "chat", message);
    } else if (!isWithHost) {
      send(client, "chatLine", { from, to });
    }
  });
};
