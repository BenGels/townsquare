// Which side a player is on, for the grimoire and its reveal at the end.
import { defaultSideOf, hasReminder, realSideOf } from "./reminders.js";
import { alignmentOf } from "./votes.js";

/**
 * The side a player is on, with the reminders "good" and "evil" for players
 * who changed it. The side of a Traveller is unknown without one.
 */
export const sideOf = (player) =>
  !realSideOf(player) &&
  !hasReminder(player, "good") &&
  !hasReminder(player, "evil")
    ? ""
    : alignmentOf(player);

/**
 * The side the token at the seat shows. Without a change it looks like the
 * character the player believes to be.
 */
export const tokenSideOf = (player) =>
  hasReminder(player, "evil")
    ? "evil"
    : hasReminder(player, "good")
      ? "good"
      : defaultSideOf(player.role);

/**
 * The reminders of a player who is on this side from now on. The side of the
 * character itself needs none.
 */
export const remindersOnSide = (player, side) => [
  ...(player.reminders || []).filter(
    ({ role }) => role !== "good" && role !== "evil",
  ),
  ...(side === realSideOf(player)
    ? []
    : [{ role: side, name: side === "evil" ? "Evil" : "Good" }]),
];
