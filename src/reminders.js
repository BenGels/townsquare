// What the reminders at a seat say about the player.

/** the player carries a reminder of this character (and with this name) */
export const hasReminder = (player, role, name) =>
  (player.reminders || []).some(
    (reminder) => reminder.role === role && (!name || reminder.name === name),
  );

// these believe to be somebody else: the seat has the character they know,
// a reminder says who they really are
const HIDDEN = [
  { id: "drunk", name: "Drunk", side: "good" },
  { id: "marionette", name: "Is the Marionette", side: "evil" },
  { id: "alchemist", name: "Is the Alchemist", side: "good" },
  { id: "lunatic", name: "Is the Lunatic", side: "good" },
];

const hiddenOf = (player) =>
  HIDDEN.find(({ id, name }) => hasReminder(player, id, name));

/** the side of a character without any change, "" for Travellers */
export const defaultSideOf = ({ team } = {}) =>
  ({ townsfolk: "good", outsider: "good", minion: "evil", demon: "evil" })[
    team
  ] || "";

/** the side of the real character of a player, without any change */
export const realSideOf = (player) => {
  const hidden = hiddenOf(player);
  return hidden ? hidden.side : defaultSideOf(player.role);
};

/** the ID of the real character of a player, "" without one */
export const realRoleId = (player) => {
  const hidden = hiddenOf(player);
  return hidden ? hidden.id : (player.role && player.role.id) || "";
};

/**
 * The ID of the character a player has a turn as. The Lunatic has an own one,
 * the others are woken as who they believe to be.
 */
export const turnRoleId = (player) =>
  hasReminder(player, "lunatic", "Is the Lunatic")
    ? "lunatic"
    : (player.role && player.role.id) || "";
