// Characters that have something to do at night although they are dead.
import { hasReminder, turnRoleId } from "./reminders.js";

// they have to die at night
const AT_NIGHT = ["banshee", "farmer", "ravenkeeper", "sage"];
// the night after they died during the day counts as well
const TODAY_OR_TONIGHT = [
  "barber",
  "hatter",
  "moonchild",
  "poppygrower",
  "sweetheart",
];

/**
 * May a player still have a turn tonight?
 * @param player with diedIn: "night", "day" or nothing after the next dawn
 */
export const hasTurn = (player) => {
  if (!player.isDead) return true;
  const id = turnRoleId(player);
  return (
    // only looks dead
    id === "zombuul" ||
    (player.diedIn === "night" && AT_NIGHT.includes(id)) ||
    (!!player.diedIn && TODAY_OR_TONIGHT.includes(id)) ||
    // the dead who keep or regain their ability
    hasReminder(player, "vigormortis", "Has ability") ||
    hasReminder(player, "bonecollector", "Has ability")
  );
};
