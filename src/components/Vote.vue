<template>
  <div id="vote">
    <!-- the hands and the countdown stay in the middle of the circle -->
    <div class="dial">
      <div class="arrows">
        <span class="nominee" :style="nomineeStyle"></span>
        <span class="nominator" :style="nominatorStyle"></span>
      </div>
      <transition name="blur">
        <div
          class="countdown"
          v-if="session.isVoteInProgress && !session.lockedVote"
        >
          <span>3</span>
          <span>2</span>
          <span>1</span>
          <span>GO</span>
          <audio
            :autoplay="!grimoire.isMuted"
            src="../assets/sounds/countdown.mp3"
            :muted="grimoire.isMuted"
          ></audio>
        </div>
      </transition>
    </div>
    <!-- the panel sits in a corner, so it covers nothing in the circle -->
    <div class="overlay" :class="{ folded: isFolded }">
      <button
        type="button"
        class="fold"
        :title="isFolded ? 'Show the vote' : 'Make the vote smaller'"
        @click="isFolded = !isFolded"
      >
        <font-awesome-icon :icon="isFolded ? 'plus-circle' : 'minus-circle'" />
      </button>
      <audio src="../assets/sounds/countdown.mp3" preload="auto"></audio>
      <em class="blue">{{ nominator.name }}</em> nominated
      <em>{{ nominee.name }}</em
      >!
      <br v-if="!isFolded" />
      <span v-else> · </span>
      <template v-if="isHidden">
        <em class="blue">The vote is secret.</em>
      </template>
      <template v-else>
        <em class="blue">
          {{ tally.hands }} vote{{ tally.hands !== 1 ? "s" : "" }}
        </em>
        in favor
        <em v-if="majority">(majority is {{ majority }})</em>
        <em v-else>(no majority needed, Voudon)</em>
      </template>
      <div class="hint" v-if="isSecretForST && !isFolded">
        Organ Grinder: players see neither votes nor count nor the mark.
      </div>
      <template v-if="!session.isSpectator && !isFolded">
        <div
          class="counted"
          v-if="tally.counted !== tally.hands || tally.notes.length"
        >
          Counted: <em class="blue">{{ tally.counted }}</em>
          <ul>
            <li v-for="note in tally.notes" :key="note">{{ note }}</li>
          </ul>
        </div>
      </template>

      <template v-if="isFolded"></template>
      <template v-else-if="!session.isSpectator">
        <div v-if="!session.isVoteInProgress && session.lockedVote < 1">
          Time per player:
          <font-awesome-icon
            @mousedown.prevent="setVotingSpeed(-500)"
            icon="minus-circle"
          />
          {{ session.votingSpeed / 1000 }}s
          <font-awesome-icon
            @mousedown.prevent="setVotingSpeed(500)"
            icon="plus-circle"
          />
        </div>
        <div class="button-group">
          <div
            class="button townsfolk"
            v-if="!session.isVoteInProgress"
            @click="countdown"
          >
            Countdown
          </div>
          <div class="button" v-if="!session.isVoteInProgress" @click="start">
            {{ session.lockedVote ? "Restart" : "Start" }}
          </div>
          <template v-else>
            <div
              class="button townsfolk"
              :class="{ disabled: !session.lockedVote }"
              @click="pause"
            >
              {{ voteTimer ? "Pause" : "Resume" }}
            </div>
            <div class="button" @click="stop">Reset</div>
          </template>
          <div class="button demon" @click="finish">Close</div>
        </div>
        <div class="button-group mark" v-if="nominee.role.team !== 'traveler'">
          <div
            class="button"
            :class="{
              disabled: session.nomination[1] === session.markedPlayer,
            }"
            @click="setMarked"
          >
            Mark for execution
          </div>
          <div class="button" @click="removeMarked">Clear mark</div>
        </div>
      </template>
      <template v-else-if="canVote">
        <div v-if="!session.isVoteInProgress">
          {{ session.votingSpeed / 1000 }} seconds between votes
        </div>
        <div class="hint" v-if="isZealot">
          Zealot: you must vote for every nomination.
        </div>
        <div class="button-group">
          <div
            class="button townsfolk"
            @click="vote(false)"
            :class="{ disabled: !currentVote }"
          >
            Hand DOWN
          </div>
          <div
            class="button demon"
            @click="vote(true)"
            :class="{ disabled: currentVote === true }"
          >
            Hand UP
          </div>
          <div
            class="button demon"
            v-if="twice"
            @click="vote(2)"
            :class="{ disabled: currentVote === 2 }"
            title="Banshee: vote twice"
          >
            Both hands
          </div>
        </div>
      </template>
      <div v-else-if="!player">Please claim a seat to vote.</div>
      <div v-else-if="!isFolded && whyNot" class="hint">{{ whyNot }}</div>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import {
  countVotes,
  isOrganGrinderActive,
  isVoudonActive,
  majorityOf,
  mayVote,
  spentTokens,
  votesTwice,
} from "../votes";

export default {
  computed: {
    ...mapState("players", ["players"]),
    ...mapState(["session", "grimoire"]),
    ...mapGetters({ alive: "players/alive" }),
    nominator: function () {
      return this.players[this.session.nomination[0]];
    },
    nominatorStyle: function () {
      const players = this.players.length;
      const nomination = this.session.nomination[0];
      return {
        transform: `rotate(${Math.round((nomination / players) * 360)}deg)`,
        transitionDuration: this.session.votingSpeed - 100 + "ms",
      };
    },
    nominee: function () {
      return this.players[this.session.nomination[1]];
    },
    nomineeStyle: function () {
      const players = this.players.length;
      const nomination = this.session.nomination[1];
      const lock = this.session.lockedVote;
      const rotation = (360 * (nomination + Math.min(lock, players))) / players;
      return {
        transform: `rotate(${Math.round(rotation)}deg)`,
        transitionDuration: this.session.votingSpeed - 100 + "ms",
      };
    },
    player: function () {
      return this.players.find((p) => p.id === this.session.playerId);
    },
    currentVote: function () {
      const index = this.players.findIndex(
        (p) => p.id === this.session.playerId,
      );
      if (index < 0) return undefined;
      const vote = this.session.votes[index];
      return vote === 2 ? 2 : !!vote;
    },
    tally: function () {
      return countVotes(
        this.players,
        this.session.votes,
        this.session.nomination,
        this.session.lockedVote,
      );
    },
    // a player in a secret vote knows only the own vote
    isHidden: function () {
      return this.session.isSpectator && this.session.isSecretVote;
    },
    isSecretForST: function () {
      return !this.session.isSpectator && isOrganGrinderActive(this.players);
    },
    majority: function () {
      return majorityOf(this.players, this.nominee);
    },
    isExile: function () {
      return this.nominee.role.team === "traveler";
    },
    twice: function () {
      return !this.isExile && !!this.player && votesTwice(this.player);
    },
    isZealot: function () {
      return (
        !this.isExile &&
        this.player.role.id === "zealot" &&
        !this.player.isDead &&
        this.alive >= 5
      );
    },
    // why a seated player may not vote
    whyNot: function () {
      if (mayVote(this.player, this.nominee, this.players)) return "";
      if (isVoudonActive(this.players))
        return "Only the Voudon and the dead may vote.";
      if (this.player.role.id === "beggar" && !this.player.isDead)
        return "Beggar: you need a vote token from a dead player to vote.";
      if (this.player.isVoteless) return "You have used your vote token.";
      return "";
    },
    canVote: function () {
      if (!mayVote(this.player, this.nominee, this.players)) return false;
      const session = this.session;
      const players = this.players.length;
      const index = this.players.indexOf(this.player);
      const indexAdjusted =
        (index - 1 + players - session.nomination[1]) % players;
      return indexAdjusted >= session.lockedVote - 1;
    },
  },
  data() {
    return {
      voteTimer: null,
      isFolded: false, // only one line in the corner
    };
  },
  methods: {
    countdown() {
      this.$store.commit("session/lockVote", 0);
      this.$store.commit("session/setVoteInProgress", true);
      this.voteTimer = setInterval(() => {
        this.start();
      }, 4000);
    },
    start() {
      this.$store.commit("session/lockVote", 1);
      this.$store.commit("session/setVoteInProgress", true);
      clearInterval(this.voteTimer);
      this.voteTimer = setInterval(() => {
        this.$store.commit("session/lockVote");
        if (this.session.lockedVote > this.players.length) {
          clearInterval(this.voteTimer);
          this.$store.commit("session/setVoteInProgress", false);
        }
      }, this.session.votingSpeed);
    },
    pause() {
      if (this.voteTimer) {
        clearInterval(this.voteTimer);
        this.voteTimer = null;
      } else {
        this.voteTimer = setInterval(() => {
          this.$store.commit("session/lockVote");
          if (this.session.lockedVote > this.players.length) {
            clearInterval(this.voteTimer);
            this.$store.commit("session/setVoteInProgress", false);
          }
        }, this.session.votingSpeed);
      }
    },
    stop() {
      clearInterval(this.voteTimer);
      this.voteTimer = null;
      this.$store.commit("session/setVoteInProgress", false);
      this.$store.commit("session/lockVote", 0);
    },
    finish() {
      clearInterval(this.voteTimer);
      const done = this.session.lockedVote > this.players.length;
      if (done && !this.isExile) {
        // the dead who voted and the Beggar have spent their vote token
        spentTokens(this.players, this.session.votes).forEach((player) =>
          this.$store.commit("players/update", {
            player,
            property: "isVoteless",
            value: true,
          }),
        );
      }
      this.$store.commit("session/addHistory", this.players);
      this.$store.commit("session/nomination");
    },
    vote(vote) {
      if (!this.canVote) return false;
      const index = this.players.findIndex(
        (p) => p.id === this.session.playerId,
      );
      if (index >= 0 && this.currentVote !== vote) {
        this.$store.commit("session/voteSync", [index, vote]);
      }
    },
    setVotingSpeed(diff) {
      const speed = Math.round(this.session.votingSpeed + diff);
      if (speed > 0) {
        this.$store.commit("session/setVotingSpeed", speed);
      }
    },
    setMarked() {
      this.$store.commit("session/setMarkedPlayer", this.session.nomination[1]);
    },
    removeMarked() {
      this.$store.commit("session/setMarkedPlayer", -1);
    },
  },
};
</script>

<style lang="scss" scoped>
@import "../vars.scss";

#vote {
  position: absolute;
  inset: 0;
  // no own layer: the hands stay below the seats, the panel above the corners
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  pointer-events: none;

  // as large as the panel used to be, the hands are measured from it
  .dial {
    position: relative;
    z-index: 20;
    width: min(300px, 40vmin);
    display: flex;
    align-items: center;
    justify-content: center;
    &:after {
      content: " ";
      padding-bottom: 100%;
      display: block;
    }
  }

  .overlay {
    position: absolute;
    top: 12px;
    right: 12px;
    width: min(270px, calc(100% - 24px));
    padding: 10px 12px;
    font-size: 0.9rem;
    line-height: 1.35;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 14px;
    box-shadow: var(--shadow);
    pointer-events: auto;
    z-index: 55; // above the info in the corners, below the chat
    &.folded {
      width: auto;
      max-width: calc(100% - 24px);
      padding: 6px 34px 6px 12px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }

  // on narrow screens the circle fills the width, below it is more room
  @media (max-width: 600px) {
    .overlay {
      top: auto;
      bottom: 8px;
      right: 8px;
      left: 8px;
      width: auto;
      &.folded {
        left: auto;
      }
    }
  }

  .counted {
    margin-top: 4px;
    ul {
      margin: 2px 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.8rem;
      color: var(--muted);
    }
  }

  .hint {
    margin-top: 4px;
    font-size: 0.85rem;
    color: var(--muted);
  }

  .fold {
    position: absolute;
    top: 6px;
    right: 6px;
    padding: 0;
    color: var(--muted);
    background: none;
    border: 0;
    cursor: pointer;
    &:hover {
      color: var(--accent);
    }
  }

  .button {
    padding: 5px 9px;
    font-size: 0.9rem;
  }

  .mark .button {
    font-size: 75%;
    margin: 0;
  }

  em {
    color: $demon;
    font-style: normal;
    font-weight: bold;
    &.blue {
      color: $townsfolk;
    }
  }

  svg {
    cursor: pointer;
    &:hover path {
      fill: url(#demon);
      stroke-width: 30px;
      stroke: white;
    }
  }
}

@keyframes arrow-cw {
  0% {
    opacity: 0;
    transform: rotate(-180deg);
  }
  100% {
    opacity: 1;
    transform: rotate(0deg);
  }
}

@keyframes arrow-ccw {
  0% {
    opacity: 0;
    transform: rotate(180deg);
  }
  100% {
    opacity: 1;
    transform: rotate(0deg);
  }
}

// hands that point from the middle to the two players
.arrows {
  position: absolute;
  width: 100%;
  height: 135%;
  pointer-events: none;
  span {
    position: absolute;
    inset: 0;
    transition: transform 2.9s ease-in-out;
  }
  span:before {
    content: " ";
    position: absolute;
    left: calc(50% - 4px);
    top: 0;
    width: 8px;
    height: 50%;
    border-radius: 99px;
    background: $townsfolk;
    transform-origin: bottom center;
    animation: arrow-ccw 1s ease-out;
  }
  .nominee:before {
    background: $demon;
    animation-name: arrow-cw;
  }
}

@keyframes countdown {
  0% {
    transform: scale(1.5);
    opacity: 0;
    filter: blur(20px);
  }
  10% {
    opacity: 1;
  }
  50% {
    transform: scale(1);
    filter: blur(0);
  }
  90% {
    color: $townsfolk;
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@keyframes countdown-go {
  0% {
    transform: scale(1.5);
    opacity: 0;
    filter: blur(20px);
  }
  10% {
    opacity: 1;
  }
  50% {
    transform: scale(1);
    filter: blur(0);
  }
  90% {
    color: $demon;
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

.countdown {
  display: flex;
  position: absolute;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  audio {
    height: 0;
    width: 0;
    visibility: hidden;
  }
  span {
    position: absolute;
    font-size: 8em;
    font-weight: bold;
    opacity: 0;
  }
  span:nth-child(1) {
    animation: countdown 1100ms normal forwards;
  }
  span:nth-child(2) {
    animation: countdown 1100ms normal forwards 1000ms;
  }
  span:nth-child(3) {
    animation: countdown 1100ms normal forwards 2000ms;
  }
  span:nth-child(4) {
    animation: countdown-go 1100ms normal forwards 3000ms;
  }
}
</style>
