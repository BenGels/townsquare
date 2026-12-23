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

/** the side of a character without any change, "" for Travellers */
export const defaultSideOf = ({ team } = {}) =>
  ({ townsfolk: "good", outsider: "good", minion: "evil", demon: "evil" })[
    team
  ] || "";

/**
 * The reminders of a player who is on this side from now on. The side of the
 * character itself needs none.
 */
export const remindersOnSide = (player, side) => [
  ...(player.reminders || []).filter(
    ({ role }) => role !== "good" && role !== "evil",
  ),
  ...(side === defaultSideOf(player.role)
    ? []
    : [{ role: side, name: side === "evil" ? "Evil" : "Good" }]),
];
