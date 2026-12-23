// Characters that change who may vote and how much a vote counts.
// The Storyteller knows the reminders, the players only what is public.

import { t } from "./i18n/index.js";

/** the player carries a reminder of this character (and with this name) */
export const hasReminder = (player, role, name) =>
  (player.reminders || []).some(
    (reminder) => reminder.role === role && (!name || reminder.name === name),
  );

/** a living Voudon: only the Voudon and the dead vote, no token needed */
export const isVoudonActive = (players) =>
  players.some(({ role, isDead }) => role.id === "voudon" && !isDead);

/** a living Organ Grinder not drunk by the own ability: the vote is secret */
export const isOrganGrinderActive = (players) =>
  players.some(
    (player) =>
      player.role.id === "organgrinder" &&
      !player.isDead &&
      !hasReminder(player, "organgrinder", "Drunk"),
  );

/** a Banshee killed by the Demon may vote twice, even while dead */
export const votesTwice = (player) =>
  !!player.canVoteTwice ||
  (player.role.id === "banshee" && hasReminder(player, "banshee"));

const isEvil = (player) =>
  hasReminder(player, "evil") ||
  (!hasReminder(player, "good") &&
    ["minion", "demon"].includes(player.role.team));

/**
 * May this player raise a hand for this nominee?
 * In exiles everybody may vote, dead players without a token too.
 */
export const mayVote = (player, nominee, players) => {
  if (!player || !nominee) return false;
  if (nominee.role.team === "traveler") return true;
  if (isVoudonActive(players))
    return player.role.id === "voudon" || player.isDead;
  if (votesTwice(player)) return true;
  // the Beggar votes only with a vote token, kept as "not voteless"
  return !player.isVoteless;
};

/** the hands that are shown, a Banshee with both hands up is 2 */
export const handsOf = (vote) => (vote === 2 ? 2 : vote ? 1 : 0);

/** seats in voting order, as far as the hand has come */
export const seatsInOrder = (players, nomination, lockedVote) => {
  const count = players.length;
  const seats = Array.from(
    { length: count },
    (x, index) => (nomination[1] + 1 + index) % count,
  );
  return lockedVote ? seats.slice(0, lockedVote - 1) : seats;
};

/**
 * Count a nomination with everything the grimoire knows.
 * @returns hands shown, votes counted, and notes for the Storyteller
 */
export const countVotes = (players, votes, nomination, lockedVote) => {
  const seats = seatsInOrder(players, nomination, lockedVote);
  const nominee = players[nomination[1]];
  const isExile = nominee && nominee.role.team === "traveler";
  const master = players.find((player) =>
    hasReminder(player, "butler", "Master"),
  );
  const masterVotes = master && !!votes[players.indexOf(master)];
  let hands = 0;
  let counted = 0;
  const voters = [];
  const notes = [];
  seats.forEach((index) => {
    const player = players[index];
    const shown = handsOf(votes[index]);
    if (!shown) return;
    hands += shown;
    voters.push(player);
    let value = shown === 2 && !votesTwice(player) ? 1 : shown;
    if (!isExile && player.role.id === "butler" && master && !masterVotes) {
      notes.push(
        t("{name} does not count, the Master did not vote", {
          name: player.name,
        }),
      );
      return;
    }
    if (hasReminder(player, "bureaucrat")) {
      value *= 3;
      notes.push(
        t("{name} counts 3 times (Bureaucrat)", { name: player.name }),
      );
    }
    if (hasReminder(player, "thief")) {
      value = -value;
      notes.push(
        t("{name} counts negatively (Thief)", { name: player.name }),
      );
    }
    counted += value;
  });
  if (
    !isExile &&
    voters.length &&
    players.some(({ role }) => role.id === "legion") &&
    voters.every(isEvil)
  ) {
    notes.push(t("Only evil voted: the execution fails (Legion)"));
  }
  return { hands, counted, notes, voters };
};

/** the votes needed, or 0 if the most votes win (Voudon) */
export const majorityOf = (players, nominee) => {
  if (nominee && nominee.role.team === "traveler")
    return Math.ceil(players.length / 2);
  if (isVoudonActive(players)) return 0;
  return Math.ceil(players.filter(({ isDead }) => !isDead).length / 2);
};

/**
 * After an execution vote the dead who voted lose their vote token and the
 * Beggar spends the one given. Returns the players who lose it.
 */
export const spentTokens = (players, votes) => {
  if (isVoudonActive(players)) return [];
  return players.filter(
    (player, index) =>
      votes[index] &&
      !player.isVoteless &&
      !votesTwice(player) &&
      (player.isDead || player.role.id === "beggar"),
  );
};

/** what the Beggar learns from a dead player who gives a vote token */
export const alignmentOf = (player) => (isEvil(player) ? "evil" : "good");
