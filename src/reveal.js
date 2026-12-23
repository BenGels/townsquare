// What a player really was, for the reveal of the grimoire at the end.
import { alignmentOf, hasReminder } from "./votes.js";

// these believe to be somebody else: the seat has the character they know,
// a reminder says who they really are
const HIDDEN = [
  ["drunk", "Drunk"],
  ["marionette", "Is the Marionette"],
  ["alchemist", "Is the Alchemist"],
];

/** the ID of the real character of a player, "" without one */
export const realRoleId = (player) => {
  const hidden = HIDDEN.find(([role, name]) => hasReminder(player, role, name));
  return hidden ? hidden[0] : (player.role && player.role.id) || "";
};

/**
 * The side a player is on, with the reminders "good" and "evil" for players
 * who changed it. The side of a Traveller is unknown without one.
 * @param player with the real character
 */
export const sideOf = (player) =>
  player.role.team === "traveler" &&
  !hasReminder(player, "good") &&
  !hasReminder(player, "evil")
    ? ""
    : alignmentOf(player);
