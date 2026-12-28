<template>
  <li :style="zoom">
    <div
      ref="player"
      class="player"
      :class="[
        {
          dead: player.isDead,
          marked: session.markedPlayer === index,
          'no-vote': player.isVoteless,
          you: session.sessionId && player.id && player.id === session.playerId,
          'vote-yes': session.votes[index],
          'vote-lock': voteLocked && !isSecretOther,
          revealed: reveal,
        },
        reveal && reveal.side ? 'side-' + reveal.side : '',
        shownRole.team,
      ]"
      :style="reveal ? { '--delay': (player.revealDelay || 0) + 'ms' } : null"
    >
      <div class="shroud" @click="toggleStatus()"></div>
      <div class="life" @click="toggleStatus()"></div>

      <div
        class="night-order first"
        v-if="hasNightBadge('first')"
      >
        <em>{{ nightOrder.get(player).first }}.</em>
        <span v-if="turnRole.firstNightReminder">{{
          $tRole(turnRole, "firstNightReminder")
        }}</span>
      </div>
      <div
        class="night-order other"
        v-if="hasNightBadge('other')"
      >
        <em>{{ nightOrder.get(player).other }}.</em>
        <span v-if="turnRole.otherNightReminder">{{
          $tRole(turnRole, "otherNightReminder")
        }}</span>
      </div>

      <Token
        :role="shownRole"
        :side="shownSide"
        :class="{ fixed: isHidden }"
        @set-role="isHidden || changeRole()"
      />

      <!-- the Storyteller reveals this player to everybody -->
      <button
        v-if="canReveal"
        type="button"
        class="unveil"
        :title="$t('Reveal {name} to everybody', { name: player.name })"
        @click.stop="$store.commit('players/reveal', [player])"
      >
        <font-awesome-icon icon="eye" />
        <small v-if="revealedAs">{{ revealedAs }}</small>
      </button>
      <div class="halo" v-if="reveal"></div>

      <!-- information sent by the Storyteller: closed eye until seen,
        then an open eye, or an arrow when the player answered -->
      <button
        v-if="sentInfo"
        type="button"
        class="info-seen"
        :class="{ seen: sentInfo.seen, answered: sentInfo.answered }"
        :disabled="!sentInfo.seen"
        :title="
          sentInfo.answered
            ? $t('{name} answered (click to read)', { name: player.name })
            : sentInfo.seen
            ? $t('{name} has seen your information (click to hide)', { name: player.name })
            : $t('{name} has not seen your information yet', { name: player.name })
        "
        @click.stop="clickSentInfo"
      >
        <font-awesome-icon
          :icon="
            sentInfo.answered ? 'reply' : sentInfo.seen ? 'eye' : 'eye-slash'
          "
        />
      </button>

      <!-- Overlay icons -->
      <div class="overlay">
        <font-awesome-icon
          icon="hand-paper"
          class="vote"
          :title="$t('Hand UP')"
          @click="vote()"
        />
        <font-awesome-icon
          icon="times"
          class="vote"
          :title="$t('Hand DOWN')"
          @click="vote()"
        />
        <span class="twice" v-if="session.votes[index] === 2">×2</span>
        <font-awesome-icon
          icon="times-circle"
          class="cancel"
          :title="$t('Cancel')"
          @click="cancel()"
        />
        <font-awesome-icon
          icon="exchange-alt"
          class="swap"
          @click="swapPlayer(player)"
          :title="$t('Swap seats with this player')"
        />
        <font-awesome-icon
          icon="redo-alt"
          class="move"
          @click="movePlayer(player)"
          :title="$t('Move player to this seat')"
        />
        <font-awesome-icon
          icon="hand-point-right"
          class="nominate"
          @click="nominatePlayer(player)"
          :title="$t('Nominate this player')"
        />
      </div>

      <!-- Claimed seat icon -->
      <font-awesome-icon
        icon="chair"
        v-if="player.id && session.sessionId"
        class="seat"
        :class="{ highlight: session.isRolesDistributed }"
      />

      <!-- Ghost vote icon -->
      <font-awesome-icon
        icon="vote-yea"
        class="has-vote"
        v-if="hasToken"
        @click="updatePlayer('isVoteless', true)"
        :title="$t(player.isDead ? 'Ghost vote' : 'Vote token')"
      />

      <!-- On block icon -->
      <div class="marked">
        <font-awesome-icon icon="skull" />
      </div>
      <div
        v-if="!hasCameras"
        class="name"
        @click="isMenuOpen = !isMenuOpen"
        :class="{ active: isMenuOpen }"
      >
        <span>{{ player.name }}</span>
        <font-awesome-icon icon="venus-mars" v-if="player.pronouns" />
        <div class="pronouns" v-if="player.pronouns">
          <span>{{ player.pronouns }}</span>
        </div>
      </div>

      <!-- next to the seat, or at the bottom of small screens -->
      <Teleport to="body" :disabled="!isSheet">
        <div
          class="menu-backdrop"
          v-if="isMenuOpen && isSheet"
          @click="isMenuOpen = false"
        ></div>
        <transition :name="isSheet ? 'sheet' : 'fold'">
          <ul class="menu" :class="{ sheet: isSheet }" v-if="isMenuOpen">
            <li v-if="isSheet" class="title" @click="isMenuOpen = false">
              <strong>{{ player.name }}</strong>
              <font-awesome-icon icon="times-circle" />
            </li>
            <li
              @click="changePronouns"
              v-if="
                !session.isSpectator ||
                (session.isSpectator && player.id === session.playerId)
              "
            >
              <font-awesome-icon icon="venus-mars" />{{ $t("Change Pronouns") }}
            </li>
            <li
              @click="changeRole"
              v-if="
                !session.isSpectator ||
                (player.role.team !== 'traveler' && !isHidden)
              "
            >
              <font-awesome-icon icon="theater-masks" />{{ $t("Change character") }}
            </li>
            <template v-if="player.role.id && !isHidden">
              <li v-for="side in otherSides" :key="side" @click="changeSide(side)">
                <font-awesome-icon
                  :icon="side === 'evil' ? 'thumbs-down' : 'thumbs-up'"
                />{{ $t(side === "evil" ? "Make evil" : "Make good") }}
              </li>
            </template>
            <li
              @click="changeName"
              v-if="!session.isSpectator || player.id === session.playerId"
            >
              <font-awesome-icon icon="user-edit" />{{ $t("Rename") }}
            </li>
            <template v-if="!session.isSpectator">
              <li @click="movePlayer()" :class="{ disabled: session.lockedVote }">
                <font-awesome-icon icon="redo-alt" />
                {{ $t("Move player") }}
              </li>
              <li @click="swapPlayer()" :class="{ disabled: session.lockedVote }">
                <font-awesome-icon icon="exchange-alt" />
                {{ $t("Swap seats") }}
              </li>
              <li @click="removePlayer" :class="{ disabled: session.lockedVote }">
                <font-awesome-icon icon="times-circle" />
                {{ $t("Remove") }}
              </li>
              <li @click="emptySeat" v-if="player.id && session.sessionId">
                <font-awesome-icon icon="chair" />
                {{ $t("Empty seat") }}
              </li>
              <li
                @click="giveUpStoryteller"
                v-if="!player.id && session.sessionId"
                :class="{ disabled: session.nomination }"
              >
                <font-awesome-icon icon="chair" />
                {{ $t("Sit here as a player") }}
              </li>
              <template v-if="!session.nomination">
                <li @click="nominatePlayer()">
                  <font-awesome-icon icon="hand-point-right" />
                  {{ $t("Nomination") }}
                </li>
              </template>
            </template>
            <li @click="giveVoteToken" v-if="canGiveToken">
              <font-awesome-icon icon="vote-yea" />
              {{ $t("Give your vote token") }}
            </li>
            <li
              @click="claimSeat"
              v-if="session.isSpectator"
              :class="{ disabled: player.id && player.id !== session.playerId }"
            >
              <font-awesome-icon icon="chair" />
              <template v-if="!player.id"> {{ $t("Claim seat") }} </template>
              <template v-else-if="player.id === session.playerId">
                {{ $t("Vacate seat") }}
              </template>
              <template v-else> {{ $t("Seat occupied") }}</template>
            </li>
          </ul>
        </transition>
      </Teleport>
    </div>

    <template v-if="player.reminders">
      <div
        class="reminder"
        :key="index + reminder.role + ' ' + reminder.name"
        v-for="(reminder, index) in shownReminders"
        :class="[reminder.role]"
        @click="removeReminder(reminder)"
      >
        <span
          class="icon"
          :style="{
            backgroundImage: `url(${
              reminder.image && grimoire.isImageOptIn
                ? reminder.image
                : iconUrl(reminder.imageAlt || reminder.role)
            })`,
          }"
        ></span>
        <span class="text">{{ $tReminder(reminder) }}</span>
      </div>
    </template>
    <div class="reminder add" @click="$emit('trigger', ['openReminderModal'])">
      <span class="icon"></span>
    </div>
    <div class="reminderHoverTarget"></div>

    <!-- Camera on the outside of the circle next to the seat, or a placeholder -->
    <CameraTile
      v-if="hasCameras"
      class="seat-camera"
      :name-below="isCameraBelow"
      :player-id="player.id"
      :label="player.name"
      :dead="player.isDead"
      :name="player.name"
      :name-title="player.pronouns"
      :active="isMenuOpen"
      clickable
      :own="!!player.id && player.id === session.playerId"
      @name-click="isMenuOpen = !isMenuOpen"
    >
      <!-- Shown on hover: ask for a private talk, write a message, inform -->
      <div class="talk" v-if="canCall || canChat || canInform">
        <button
          v-if="canCall"
          type="button"
          :disabled="isAsked"
          :title="
            isAsked
              ? $t('{name} has been asked', { name: player.name })
              : $t('Ask {name} for a private talk', { name: player.name })
          "
          @click.stop="call"
        >
          <font-awesome-icon icon="volume-up" />
        </button>
        <button
          v-if="canChat"
          type="button"
          :title="$t('Write to {name}', { name: player.name })"
          @click.stop="$store.dispatch('chat/openWith', player.id)"
        >
          <font-awesome-icon icon="comment" />
        </button>
        <button
          v-if="canInform"
          type="button"
          :title="$t('Show {name} information', { name: player.name })"
          @click.stop="$store.commit('info/open', player.id)"
        >
          <font-awesome-icon icon="scroll" />
        </button>
      </div>
    </CameraTile>
  </li>
</template>

<script>
import { iconUrl } from "../images.js";
import { hasTurn } from "../lastTurn.js";
import { defaultSideOf } from "../reminders.js";
import { smallScreen } from "../smallScreen.js";
import { remindersOnSide, sideOf, tokenSideOf } from "../reveal.js";
import Token from "./Token.vue";
import CameraTile from "./CameraTile.vue";
import { mapGetters, mapState } from "vuex";

export default {
  emits: ["trigger"],
  components: {
    Token,
    CameraTile,
  },
  props: {
    player: {
      type: Object,
      required: true,
    },
  },
  computed: {
    ...mapState("players", ["players", "nightTurns"]),
    ...mapState(["grimoire", "session", "voice"]),
    ...mapGetters({
      nightOrder: "players/nightOrder",
      hasNightOrder: "hasNightOrder",
    }),
    index: function () {
      return this.players.indexOf(this.player);
    },
    // players don't see their own notes while the grimoire is revealed
    isHidden: function () {
      return this.session.isReveal && this.session.isSpectator;
    },
    canReveal: function () {
      return (
        this.session.isReveal &&
        !this.session.isSpectator &&
        !this.player.isRevealed
      );
    },
    // what everybody learned about this player: { role, side }
    reveal: function () {
      if (!this.session.isReveal || !this.player.isRevealed) return null;
      return this.session.isSpectator
        ? this.player.revealed || { role: {}, side: "" }
        : this.$store.getters["players/revealOf"](this.player);
    },
    shownRole: function () {
      if (this.reveal) return this.reveal.role;
      return this.isHidden ? {} : this.player.role;
    },
    // the character with the turn at night, the Lunatic has an own one
    turnRole: function () {
      return this.$store.getters["players/turnRoleOf"](this.player);
    },
    isSheet: () => smallScreen.matches,
    // the side the token shows, players only know what they noted themselves
    shownSide: function () {
      if (this.reveal) return this.reveal.side || "";
      return this.isHidden || !this.player.role.id ? "" : tokenSideOf(this.player);
    },
    // Without "good" or "evil" if the color of the icon says the same. They stay
    // for seats without a character, or if the icon looks as always, like for
    // an evil Lunatic with the token of a Demon.
    shownReminders: function () {
      const { role, reminders } = this.player;
      const side = role.id ? tokenSideOf(this.player) : "";
      if (side === defaultSideOf(role)) return reminders;
      return reminders.filter((reminder) => reminder.role !== side);
    },
    // both for a Traveller whose side is not set yet
    otherSides: function () {
      return ["good", "evil"].filter((side) => side !== sideOf(this.player));
    },
    // the name, if somebody else is revealed than the token shows
    revealedAs: function () {
      const { role } = this.$store.getters["players/revealOf"](this.player);
      return role.id && role.id !== this.player.role.id
        ? this.$tRole(role)
        : "";
    },
    // a ghost vote, or the token a dead player gave the Beggar
    hasToken: function () {
      return (
        (this.player.isDead || this.player.role.id === "beggar") &&
        !this.player.isVoteless
      );
    },
    // a dead player with a vote token may give it to the Beggar
    canGiveToken: function () {
      if (!this.session.isSpectator || this.player.role.id !== "beggar")
        return false;
      const me = this.players.find(
        ({ id }) => id && id === this.session.playerId,
      );
      return !!me && me !== this.player && me.isDead && !me.isVoteless;
    },
    // the space for cameras exists during every live session
    hasCameras: function () {
      return !!this.session.sessionId;
    },
    voiceUser: function () {
      const { id } = this.player;
      return id
        ? this.voice.users.find(({ playerId }) => playerId === id)
        : null;
    },
    canCall: function () {
      return (
        !!this.voiceUser &&
        this.$store.getters["voice/canInvite"](this.voiceUser)
      );
    },
    isAsked: function () {
      return this.canCall && this.voice.invited.includes(this.voiceUser.user);
    },
    // the Storyteller can write to everybody, players to their neighbours
    canChat: function () {
      const { sessionId, isSpectator, playerId } = this.session;
      if (!sessionId || !this.player.id) return false;
      if (!isSpectator) return true;
      const own = this.players.findIndex(({ id }) => id === playerId);
      const count = this.players.length;
      if (own < 0 || this.index === own || count < 2) return false;
      return [1, count - 1].includes((this.index - own + count) % count);
    },
    // the last information the Storyteller sent this player
    sentInfo: function () {
      if (this.session.isSpectator || !this.player.id) return null;
      return this.$store.state.info.sent[this.player.id] || null;
    },
    // the Storyteller shows a player information, mostly at night
    canInform: function () {
      const { sessionId, isSpectator } = this.session;
      return !!sessionId && !isSpectator && !!this.player.id;
    },
    // a secret vote (Organ Grinder): a player sees no other hands
    isSecretOther: function () {
      const { session } = this;
      return (
        session.isSpectator &&
        session.isSecretVote &&
        this.player.id !== session.playerId
      );
    },
    voteLocked: function () {
      const session = this.session;
      const players = this.players.length;
      if (!session.nomination) return false;
      const indexAdjusted =
        (this.index - 1 + players - session.nomination[1]) % players;
      return indexAdjusted < session.lockedVote - 1;
    },
    // in the lower half the camera is below the token, its name goes below it
    isCameraBelow: function () {
      const angle = (this.index / this.players.length) * 360;
      return angle > 90 && angle < 270;
    },
    zoom: function () {
      // relative to the available space, smaller while cameras are visible
      const size = (base) =>
        `calc(${base + this.grimoire.zoom}cqmin * var(--seat-scale))`;
      if (this.players.length < 7) {
        return { width: size(18) };
      } else if (this.players.length <= 10) {
        return { width: size(16) };
      } else if (this.players.length <= 15) {
        return { width: size(14) };
      } else {
        return { width: size(12) };
      }
    },
  },
  data() {
    return {
      isMenuOpen: false,
      isSwap: false,
    };
  },
  methods: {
    iconUrl,
    changePronouns() {
      if (this.session.isSpectator && this.player.id !== this.session.playerId)
        return;
      const pronouns = prompt(
        this.$t("Player pronouns"),
        this.player.pronouns,
      );
      //Only update pronouns if not null (prompt was not cancelled)
      if (pronouns !== null) {
        this.updatePlayer("pronouns", pronouns, true);
      }
    },
    toggleStatus() {
      if (this.grimoire.isPublic) {
        if (!this.player.isDead) {
          this.updatePlayer("isDead", true);
          if (this.player.isMarked) {
            this.updatePlayer("isMarked", false);
          }
        } else if (this.player.isVoteless) {
          this.updatePlayer("isVoteless", false);
          this.updatePlayer("isDead", false);
        } else {
          this.updatePlayer("isVoteless", true);
        }
      } else {
        this.updatePlayer("isDead", !this.player.isDead);
        if (this.player.isMarked) {
          this.updatePlayer("isMarked", false);
        }
        if (this.player.isVoteless) {
          this.updatePlayer("isVoteless", false);
        }
      }
    },
    changeRole() {
      this.isMenuOpen = false;
      this.$emit("trigger", ["openRoleModal"]);
    },
    changeSide(side) {
      this.updatePlayer("reminders", remindersOnSide(this.player, side), true);
    },
    // an answer opens the information, an open eye is only hidden
    clickSentInfo() {
      if (this.sentInfo.answered)
        this.$store.commit("info/open", this.player.id);
      this.$store.commit("info/forget", this.player.id);
    },
    call() {
      const { user } = this.voiceUser;
      this.$store.commit("voice/command", { action: "invite", user });
    },
    changeName() {
      if (this.session.isSpectator) {
        // players only rename themselves, through the Storyteller
        if (this.player.id !== this.session.playerId) return;
        const name = (
          prompt(this.$t("Your name"), this.player.name) || ""
        ).trim();
        if (name) this.$store.commit("session/rename", name);
        this.isMenuOpen = false;
        return;
      }
      const name =
        prompt(this.$t("Player name"), this.player.name) || this.player.name;
      this.updatePlayer("name", name, true);
    },
    removeReminder(reminder) {
      const reminders = [...this.player.reminders];
      reminders.splice(this.player.reminders.indexOf(reminder), 1);
      this.updatePlayer("reminders", reminders, true);
    },
    /**
     * The dead have no number, unless they still have a turn or the Storyteller
     * switched their character on in the night order.
     * @param night "first" or "other"
     */
    hasNightBadge(night) {
      if (this.isHidden || !this.hasNightOrder) return false;
      if (!this.nightOrder.get(this.player)[night]) return false;
      return (
        hasTurn(this.player) ||
        this.nightTurns[night + ":" + this.turnRole.id] === true
      );
    },
    updatePlayer(property, value, closeMenu = false) {
      if (
        this.session.isSpectator &&
        property !== "reminders" &&
        property !== "pronouns"
      )
        return;
      this.$store.commit("players/update", {
        player: this.player,
        property,
        value,
      });
      // some characters have a turn in the night of their death
      if (property === "isDead") {
        const { isNight } = this.grimoire;
        this.updatePlayer("diedIn", value ? (isNight ? "night" : "day") : "");
      }
      if (closeMenu) {
        this.isMenuOpen = false;
      }
    },
    removePlayer() {
      this.isMenuOpen = false;
      this.$emit("trigger", ["removePlayer"]);
    },
    swapPlayer(player) {
      this.isMenuOpen = false;
      this.$emit("trigger", ["swapPlayer", player]);
    },
    movePlayer(player) {
      this.isMenuOpen = false;
      this.$emit("trigger", ["movePlayer", player]);
    },
    nominatePlayer(player) {
      this.isMenuOpen = false;
      this.$emit("trigger", ["nominatePlayer", player]);
    },
    cancel() {
      this.$emit("trigger", ["cancel"]);
    },
    emptySeat() {
      // tell the player, so their page doesn't take the seat back
      this.$store.commit("session/unseat", this.player.id);
      this.updatePlayer("id", "", true);
    },
    giveUpStoryteller() {
      if (this.session.nomination) return;
      this.isMenuOpen = false;
      const question = this.$t(
        "Sit on {name}'s seat as a player and give up the Storyteller role? Your grimoire goes to whoever takes the Storyteller's seat next.",
        { name: this.player.name },
      );
      if (!confirm(question)) return;
      this.$store.commit("session/giveUpStoryteller", this.index);
    },
    giveVoteToken() {
      this.isMenuOpen = false;
      const question = this.$t("Give your vote token to {name}?", {
        name: this.player.name,
      });
      if (!confirm(question)) return;
      this.$store.commit("session/giveVoteToken", this.index);
    },
    claimSeat() {
      this.isMenuOpen = false;
      this.$emit("trigger", ["claimSeat"]);
    },
    /**
     * Allow the ST to override a locked vote.
     */
    vote() {
      if (this.session.isSpectator) return;
      if (!this.voteLocked) return;
      this.$store.commit("session/voteSync", [
        this.index,
        !this.session.votes[this.index],
      ]);
    },
  },
};
</script>

<style lang="scss">
@import "../vars.scss";

.fold-enter-active,
.fold-leave-active {
  transition: transform 250ms ease-in-out;
  transform-origin: left center;
  transform: perspective(200px);
}
.fold-enter-from,
.fold-leave-to {
  transform: perspective(200px) rotateY(90deg);
}

/***** Player token *****/
.circle .player {
  margin-bottom: 10px;

  &:before {
    content: " ";
    display: block;
    padding-top: 100%;
  }

  .shroud {
    top: 0;
    left: 0;
    position: absolute;
    width: 100%;
    height: 45%;
    cursor: pointer;
    transform: rotateX(0deg);
    transform-origin: top center;
    transition: transform 200ms ease-in-out;
    z-index: 2;
    filter: drop-shadow(0 0 5px rgba(0, 0, 0, 0.8));

    &:before {
      content: " ";
      // the original pennant of the dead
      background: url("../assets/shroud.png") center -10px no-repeat;
      background-size: auto 110%;
      position: absolute;
      margin-left: -50%;
      width: 100%;
      height: 100%;
      left: 50%;
      top: -30%;
      opacity: 0;
      transform: perspective(400px) scale(1.5);
      transform-origin: top center;
      transition: all 200ms;
      pointer-events: none;
    }

    #townsquare.spectator & {
      pointer-events: none;
    }

    #townsquare:not(.spectator) &:hover:before {
      opacity: 0.5;
      top: -10px;
      transform: scale(1);
    }
  }

  &.dead .shroud:before {
    opacity: 1;
    top: 0;
    transform: perspective(400px) scale(1);
  }

  #townsquare:not(.spectator) &.dead .shroud:hover:before {
    opacity: 1;
  }
}

/****** Private talk and messages *******/
.player .token.fixed {
  cursor: default;
}
.player .info-seen {
  position: absolute;
  top: -12%;
  left: 50%;
  z-index: 4;
  width: 44%;
  aspect-ratio: 1;
  transform: translateX(-50%);
  display: grid;
  place-content: center;
  padding: 0;
  font-size: inherit;
  color: var(--accent);
  background: rgba(13, 22, 29, 0.92);
  border: 2px solid var(--accent);
  border-radius: 50%;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
  svg {
    width: 1.5em;
    height: 1.5em;
  }
  &:disabled {
    cursor: default;
  }
  &.seen {
    color: var(--on-accent);
    background: var(--speaking);
    border-color: var(--speaking);
    cursor: pointer;
    &:hover {
      background: var(--accent);
      border-color: var(--accent);
    }
  }
  &.answered {
    background: var(--accent);
    border-color: #fff;
    animation: answered 1.2s ease-in-out infinite alternate;
  }
}

@keyframes answered {
  to {
    box-shadow: 0 0 0 6px rgba(244, 179, 80, 0.35);
  }
}

// covers the camera, the seats around the circle ignore the mouse
.seat-camera .talk {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4%;
  opacity: 0;
  pointer-events: auto;
  transition: opacity 150ms;
  button {
    flex: none;
    width: max(28%, 26px);
    aspect-ratio: 1;
    display: grid;
    place-content: center;
    padding: 0;
    font-size: inherit;
    color: var(--text);
    background: rgba(13, 22, 29, 0.85);
    border: 1px solid var(--line);
    border-radius: 50%;
    cursor: pointer;
    pointer-events: none;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
    svg {
      width: 1.1em;
      height: 1.1em;
    }
    &:hover:not(:disabled) {
      color: var(--on-accent);
      background: var(--accent);
      border-color: var(--accent);
    }
    &:disabled {
      opacity: 0.55;
      cursor: default;
    }
  }
}
.seat-camera:hover .talk,
.seat-camera:focus-within .talk {
  opacity: 1;
  button {
    pointer-events: auto;
    // on phones the tap that shows the buttons must not press one of them
    transition: pointer-events 0s 100ms allow-discrete;
  }
}
// nothing to talk about during a vote
#townsquare.vote .seat-camera .talk {
  display: none;
}

/****** Camera *******/
// The seat is rotated around the middle of the circle, so "above" the seat is
// always the outside. The size is set in App.vue, the circle leaves room for it.
.circle > li > .seat-camera {
  position: absolute;
  left: 0;
  // overlaps the token by a tenth of its height, the token stays in front
  z-index: 1;
  top: calc(var(--camera) * -0.9);
  margin-left: calc(var(--camera) / -2);
}

/****** Life token *******/
.player {
  z-index: 2;
  .life {
    border-radius: 50%;
    width: 100%;
    background: radial-gradient(circle at 50% 35%, #3a586a, #22394a 70%);
    border: 1px solid var(--line);
    box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
    cursor: pointer;
    transition: transform 200ms ease-in-out;
    transform: perspective(400px) rotateY(180deg);
    backface-visibility: hidden;
    position: absolute;
    left: 0;
    top: 0;

    &:before {
      content: " ";
      display: block;
      padding-top: 100%;
    }
  }

  &.dead {
    &.no-vote .life:after {
      display: none;
    }

    .life {
      background: #18232b;

      &:after {
        content: " ";
        position: absolute;
        inset: 34%;
        border-radius: 50%;
        background: var(--accent);
        pointer-events: none;
      }
    }
  }

  &.traveler .life {
    filter: grayscale(100%);
  }
}

#townsquare.public .player {
  .shroud {
    transform: perspective(400px) rotateX(90deg);
    pointer-events: none;
  }

  .life {
    transform: perspective(400px) rotateY(0deg);
  }

  &.traveler:not(.dead) .token {
    transform: perspective(400px) scale(0.8);
    pointer-events: none;
    transition-delay: 0s;
  }

  &.traveler.dead .token {
    transition-delay: 0s;
  }
}

/***** Role token ******/
.player .token {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  transition: transform 200ms ease-in-out;
  transform: perspective(400px) rotateY(0deg);
  backface-visibility: hidden;
}

#townsquare.public .circle .token {
  transform: perspective(400px) rotateY(-180deg);
}

/****** Reveal of the grimoire *******/
.player .unveil {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  aspect-ratio: 1; // the name below may be part of the seat
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding: 6% 0 0;
  color: #fff;
  background: rgba(10, 18, 26, 0.45);
  border: 2px dashed var(--accent);
  border-radius: 50%;
  cursor: pointer;
  svg {
    width: 26%;
    height: auto;
    padding: 4%;
    box-sizing: content-box;
    color: var(--on-accent);
    background: var(--accent);
    border-radius: 50%;
  }
  small {
    margin-top: 2%;
    padding: 0 6px;
    font-weight: 700;
    line-height: 1.3;
    background: rgba(10, 18, 26, 0.9);
    border-radius: 6px;
  }
  &:hover {
    background: rgba(244, 179, 80, 0.35);
    border-style: solid;
  }
}

.player.revealed {
  --side: #{$traveler};
  &.side-good {
    --side: #{$townsfolk};
  }
  &.side-evil {
    --side: #{$demon};
  }
  // the scale leaves the rotation of the seat alone
  animation: unveil 1.5s var(--delay, 0ms) ease-in-out;
  // instead of the glow of the own seat
  &.player .token.token {
    animation: none;
    box-shadow: 0 0 0 4px var(--side), 0 0 22px 6px var(--side);
  }
  .halo {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    aspect-ratio: 1;
    z-index: -1;
    border-radius: 50%;
    border: 3px solid var(--side);
    box-shadow: 0 0 40px 12px var(--side);
    opacity: 0;
    pointer-events: none;
    animation: halo 1.7s calc(var(--delay, 0ms) + 350ms) ease-out;
  }
}
#townsquare.public .circle .player.revealed {
  .token {
    transform: perspective(400px) rotateY(0deg);
    transition: transform 900ms var(--delay, 0ms)
      cubic-bezier(0.35, 0, 0.25, 1.25);
  }
  .life {
    transform: perspective(400px) rotateY(180deg);
    transition: transform 900ms var(--delay, 0ms)
      cubic-bezier(0.35, 0, 0.25, 1.25);
  }
  .shroud {
    transform: rotateX(0deg);
    transition-delay: calc(var(--delay, 0ms) + 700ms);
  }
  .ability {
    display: block;
  }
}
@keyframes unveil {
  45% {
    scale: 1.45;
  }
}
@keyframes halo {
  0% {
    opacity: 1;
    transform: scale(0.9);
  }
  100% {
    opacity: 0;
    transform: scale(2.6);
  }
}

/****** Player choice icons *******/
.player .overlay {
  width: 100%;
  position: absolute;
  pointer-events: none;
  top: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  &:after {
    content: " ";
    display: block;
    padding-top: 100%;
  }
}
.player .overlay svg {
  position: absolute;
  filter: drop-shadow(0 0 3px black);
  z-index: 2;
  cursor: pointer;
  &.swap,
  &.move,
  &.nominate,
  &.vote,
  &.cancel {
    width: 50%;
    height: 60%;
    opacity: 0;
    pointer-events: none;
    transition: all 250ms;
    transform: scale(0.2);
    * {
      stroke-width: 10px;
      stroke: white;
      fill: url(#default);
    }
    &:hover *,
    &.fa-hand-paper * {
      fill: url(#demon);
    }
    &.fa-times * {
      fill: url(#townsfolk);
    }
  }
}

// other player voted yes, but is not locked yet
#townsquare.vote .player.vote-yes .overlay svg.vote.fa-hand-paper {
  opacity: 0.5;
  transform: scale(1);
}

// you voted yes | a locked vote yes | a locked vote no
#townsquare.vote .player.you.vote-yes .overlay svg.vote.fa-hand-paper,
#townsquare.vote .player.vote-lock.vote-yes .overlay svg.vote.fa-hand-paper,
#townsquare.vote .player.vote-lock:not(.vote-yes) .overlay svg.vote.fa-times {
  opacity: 1;
  transform: scale(1);
}

// a Banshee votes with both hands
.player .overlay .twice {
  display: none;
}
#townsquare.vote .player.vote-yes .overlay .twice {
  display: block;
  position: absolute;
  left: 4%;
  top: 8%;
  z-index: 1;
  padding: 0 6px;
  font-weight: bold;
  font-size: 1.1em;
  color: #fff;
  background: $demon;
  border-radius: 999px;
  pointer-events: none;
}

// a locked vote can be clicked on by the ST
#townsquare.vote:not(.spectator) .player.vote-lock .overlay svg.vote {
  pointer-events: all;
}

li.from:not(.nominate) .player .overlay svg.cancel {
  opacity: 1;
  transform: scale(1);
  pointer-events: all;
}

li.swap:not(.from) .player .overlay svg.swap,
li.nominate .player .overlay svg.nominate,
li.move:not(.from) .player .overlay svg.move {
  opacity: 1;
  transform: scale(1);
  pointer-events: all;
}

/****** Vote icon ********/
.player .has-vote {
  color: #fff;
  filter: drop-shadow(0 0 3px black);
  transition: opacity 250ms;
  z-index: 2;

  #townsquare.public & {
    opacity: 0;
    pointer-events: none;
  }
}

.has-vote {
  position: absolute;
  margin-top: -15%;
  right: 2px;
}

/****** Session seat glow *****/
@mixin glow($name, $color) {
  @keyframes #{$name}-glow {
    0% {
      box-shadow: 0 0 rgba($color, 1);
      border-color: $color;
    }
    50% {
      border-color: var(--line);
    }
    100% {
      box-shadow: 0 0 20px 16px transparent;
      border-color: $color;
    }
  }

  .player.you.#{$name} .token {
    animation: #{$name}-glow 5s ease-in-out infinite;
  }
}

@include glow("townsfolk", $townsfolk);
@include glow("outsider", $outsider);
@include glow("demon", $demon);
@include glow("minion", $minion);
@include glow("traveler", $traveler);

.player.you .token {
  animation: townsfolk-glow 5s ease-in-out infinite;
}

/****** Marked icon ******/
.player .marked {
  position: absolute;
  width: 100%;
  top: 0;
  filter: drop-shadow(0px 0px 6px black);
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: opacity 250ms;
  opacity: 0;
  &:before {
    content: " ";
    padding-top: 100%;
    display: block;
  }
  svg {
    height: 60%;
    width: 60%;
    position: absolute;
    stroke: white;
    stroke-width: 15px;
    path {
      fill: white;
    }
  }
}
.player.marked .marked {
  opacity: 0.5;
}

/****** Seat icon ********/
.player .seat {
  position: absolute;
  left: 2px;
  margin-top: -15%;
  color: #fff;
  filter: drop-shadow(0 0 3px black);
  cursor: default;
  z-index: 2;
  &.highlight {
    animation-iteration-count: 1;
    animation: redToWhite 1s normal forwards;
  }
}

// highlight animation
@keyframes redToWhite {
  from {
    color: $demon;
  }
  to {
    color: white;
  }
}

.player.you .seat {
  color: $townsfolk;
}

/***** Player name *****/
.player > .name {
  right: 10%;
  top: 6px;
  width: 120%;
  display: flex;
  justify-content: center;
  padding: 3px 10px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  white-space: nowrap;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 99px;
  z-index: 2;

  svg {
    top: 3px;
    margin-right: 2px;
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: center;
    flex-grow: 1;
  }

  #townsquare:not(.spectator) &:hover,
  &.active {
    color: var(--accent);
  }

  &:hover .pronouns {
    opacity: 1;
    color: white;
  }

  .pronouns {
    display: flex;
    position: absolute;
    right: 110%;
    max-width: 250px;
    z-index: 25;
    background: var(--surface);
    border-radius: 10px;
    border: 1px solid var(--line);
    filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
    align-items: center;
    pointer-events: none;
    opacity: 0;
    transition: opacity 200ms ease-in-out;
    padding: 0 4px;
    bottom: -3px;

    &:before {
      content: " ";
      border: 10px solid transparent;
      width: 0;
      height: 0;
      border-left-color: var(--line);
      position: absolute;
      margin-left: 2px;
      left: 100%;
    }
  }
}

.player.you > .name {
  border-color: var(--accent);
}
.player.dead > .name {
  color: var(--muted);
}

/***** Player menu *****/
.player > .menu {
  position: absolute;
  left: 110%;
  bottom: -5px;
  text-align: left;
  white-space: nowrap;
  background: var(--surface);
  padding: 6px;
  border-radius: 10px;
  border: 1px solid var(--line);
  margin-left: 15px;
  z-index: 30;
  li {
    padding: 5px 10px;
    border-radius: 6px;
  }
  cursor: pointer;
  box-shadow: 0 0 5px rgba(0, 0, 0, 0.5);

  &:before {
    content: " ";
    width: 0;
    height: 0;
    position: absolute;
    border: 10px solid transparent;
    border-right-color: var(--line);
    right: 100%;
    bottom: 5px;
    margin-right: 2px;
  }

  li:hover {
    color: var(--accent);
  }

  li.disabled {
    cursor: not-allowed;
    opacity: 0.5;
    &:hover {
      color: white;
    }
  }

  svg {
    margin-right: 2px;
  }
}

// on small screens there is no space next to the seat
.menu-backdrop {
  position: fixed;
  inset: 0;
  z-index: 90;
  background: rgba(0, 0, 0, 0.5);
}
.menu.sheet {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 10px;
  z-index: 91;
  width: calc(100vw - 20px);
  max-width: 420px;
  max-height: calc(100vh - 20px);
  max-height: calc(100dvh - 20px);
  margin: 0 auto;
  padding: 6px;
  overflow-y: auto;
  list-style: none;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: 0 0 20px rgba(0, 0, 0, 0.6);
  cursor: pointer;

  li {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 9px 12px;
    border-radius: 6px;
    &.disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }
  }
  .title {
    justify-content: space-between;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
  }
  svg {
    width: 1.25em;
    margin: 0;
  }

  // phones on their side
  @media (max-height: 500px) {
    display: grid;
    grid-template-columns: 1fr 1fr;
    max-width: 560px;
    .title {
      grid-column: 1 / -1;
    }
  }
}
.sheet-enter-active,
.sheet-leave-active {
  transition:
    transform 200ms,
    opacity 200ms;
}
.sheet-enter-from,
.sheet-leave-to {
  transform: translateY(40px);
  opacity: 0;
}

/***** Ability text *****/
#townsquare.public .circle .ability {
  display: none;
}
.circle .player .shroud:hover ~ .token .ability,
.circle .player .token:hover .ability {
  opacity: 1;
}

/**** Night reminders ****/
.player .night-order {
  z-index: 3;
}

.player.dead .night-order em {
  color: #ddd;
  background: #51626c;
}

/***** Reminder token *****/
.circle .reminder {
  background: var(--card);
  width: 50%;
  height: 0;
  padding-bottom: 50%;
  box-sizing: content-box;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 5px 0 0 -25%;
  border-radius: 50%;
  border: 1px solid var(--line);
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
  transition: all 200ms;
  cursor: pointer;

  .text {
    line-height: 90%;
    color: black;
    font-size: 50%;
    font-weight: bold;
    text-align: center;
    margin-top: 50%;
    height: 100%;
    width: 100%;
    position: absolute;
    top: 15%;
  }

  .icon,
  &:after {
    content: " ";
    position: absolute;
    top: 0;
    width: 90%;
    height: 90%;
    background-size: 100%;
    background-position: center 0;
    background-repeat: no-repeat;
    background-image: url("../assets/icons/plus.png");
    transition: opacity 200ms;
  }

  &:after {
    background-image: url("../assets/icons/x.png");
    opacity: 0;
    top: 5%;
  }

  &.add {
    opacity: 0;
    top: 30px;
    &:after {
      display: none;
    }
    .icon {
      top: 5%;
    }
  }

  &.custom {
    .icon {
      display: none;
    }
    .text {
      font-size: 70%;
      word-break: break-word;
      margin-top: 0;
      display: flex;
      align-items: center;
      align-content: center;
      justify-content: center;
      border-radius: 50%;
      top: 0;
    }
  }

  &:hover:before {
    opacity: 0;
  }
  &:hover:after {
    opacity: 1;
  }
}

.circle .reminderHoverTarget {
  opacity: 0;
  width: calc(50% + 8px);
  padding-top: calc(50% + 38px);
  margin-top: calc(-25% - 33px);
  margin-left: calc(-25% - 1px);
  border-radius: 0 0 999px 999px;
  pointer-events: auto;
  transform: none !important;
  z-index: -1;
}

.circle li:hover .reminder.add {
  opacity: 1;
  top: 0;
}
.circle li:hover .reminder.add:before {
  opacity: 1;
}

#townsquare.public .circle .reminder {
  opacity: 0;
  pointer-events: none;
}
</style>
