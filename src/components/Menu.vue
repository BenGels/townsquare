<template>
  <div id="controls">
    <span
      class="again"
      v-if="session.isSpectator && info.last"
      :title="$t('Show the Storyteller\'s last information again')"
      @click="$store.commit('info/reopen')"
    >
      <font-awesome-icon icon="eye" />
    </span>
    <template v-if="voice.self">
      <span
        :class="{ off: !voice.audio }"
        :title="$t(voice.audio ? 'Mute microphone' : 'Unmute microphone')"
        @click="voiceCommand('toggleAudio')"
      >
        <font-awesome-icon
          :icon="voice.audio ? 'microphone' : 'microphone-slash'"
        />
      </span>
      <span
        :class="{ off: !voice.video, disabled: isCameraBlocked }"
        :title="
          $t(
            isCameraBlocked
              ? 'Cameras in the Town Square are off at night'
              : voice.video
              ? 'Turn camera off'
              : 'Turn camera on',
          )
        "
        @click="isCameraBlocked || voiceCommand('toggleVideo')"
      >
        <font-awesome-icon :icon="voice.video ? 'video' : 'video-slash'" />
      </span>
    </template>
    <span
      class="nomlog-summary"
      v-show="session.voteHistory.length && session.sessionId"
      @click="toggleModal('voteHistory')"
      :title="
        session.voteHistory.length == 1
          ? $t('1 recent nomination')
          : $t('{count} recent nominations', {
              count: session.voteHistory.length,
            })
      "
    >
      <font-awesome-icon icon="book-dead" />
      {{ session.voteHistory.length }}
    </span>
    <span
      class="session"
      :class="{
        spectator: session.isSpectator,
        reconnecting: session.isReconnecting,
      }"
      v-if="session.sessionId"
      @click="leaveSession"
      :title="
        $t('{count} other players in this session', {
          count: session.playerCount,
        }) +
        (session.ping
          ? ' ' + $t('({ping}ms latency)', { ping: session.ping })
          : '')
      "
    >
      <font-awesome-icon icon="broadcast-tower" />
      {{ session.playerCount }}
    </span>
    <LanguagePicker />
    <div class="menu" :class="{ open: grimoire.isMenuOpen }">
      <font-awesome-icon icon="cog" @click="toggleMenu" />
      <ul>
        <li class="tabs" :class="tab">
          <font-awesome-icon icon="book-open" @click="tab = 'grimoire'" />
          <font-awesome-icon icon="broadcast-tower" @click="tab = 'session'" />
          <font-awesome-icon
            icon="users"
            v-if="!session.isSpectator"
            @click="tab = 'players'"
          />
          <font-awesome-icon icon="theater-masks" @click="tab = 'characters'" />
          <font-awesome-icon icon="question" @click="tab = 'help'" />
        </li>
        <li class="devices" @click="openDevices">
          {{ $t("Camera & microphone") }}
          <em><font-awesome-icon icon="video" /></em>
        </li>

        <template v-if="tab === 'grimoire'">
          <!-- Grimoire -->
          <li class="headline">{{ $t("Grimoire") }}</li>
          <li @click="toggleGrimoire" v-if="players.length">
            <template v-if="!grimoire.isPublic">{{ $t("Hide") }}</template>
            <template v-if="grimoire.isPublic">{{ $t("Show") }}</template>
            <em>[G]</em>
          </li>
          <li @click="toggleNight" v-if="!session.isSpectator">
            <template v-if="!grimoire.isNight">{{ $t("Switch to Night") }}</template>
            <template v-if="grimoire.isNight">{{ $t("Switch to Day") }}</template>
            <em>[S]</em>
          </li>
          <li @click="toggleReveal" v-if="players.length && !session.isSpectator">
            {{ $t(session.isReveal ? "End the reveal" : "Grim reveal") }}
            <em><font-awesome-icon icon="eye" /></em>
          </li>
          <li @click="toggleNightOrder" v-if="players.length">
            {{ $t("Night order") }}
            <em>
              <font-awesome-icon
                :icon="[
                  'fas',
                  grimoire.isNightOrder ? 'check-square' : 'square',
                ]"
              />
            </em>
          </li>
          <li v-if="players.length">
            {{ $t("Zoom") }}
            <em>
              <font-awesome-icon
                @click="setZoom(grimoire.zoom - 1)"
                icon="search-minus"
              />
              {{ Math.round(100 + grimoire.zoom * 10) }}%
              <font-awesome-icon
                @click="setZoom(grimoire.zoom + 1)"
                icon="search-plus"
              />
            </em>
          </li>
          <li @click="setBackground">
            {{ $t("Background image") }}
            <em><font-awesome-icon icon="image" /></em>
          </li>
          <li v-if="!edition.isOfficial" @click="imageOptIn">
            <small>{{ $t("Show Custom Images") }}</small>
            <em
              ><font-awesome-icon
                :icon="[
                  'fas',
                  grimoire.isImageOptIn ? 'check-square' : 'square',
                ]"
            /></em>
          </li>
          <li @click="toggleStatic">
            {{ $t("Disable Animations") }}
            <em
              ><font-awesome-icon
                :icon="['fas', grimoire.isStatic ? 'check-square' : 'square']"
            /></em>
          </li>
          <li @click="toggleMuted">
            {{ $t("Mute Sounds") }}
            <em
              ><font-awesome-icon
                :icon="['fas', grimoire.isMuted ? 'volume-mute' : 'volume-up']"
            /></em>
          </li>
        </template>

        <template v-if="tab === 'session'">
          <!-- Session -->
          <li class="headline" v-if="session.sessionId">
            {{ $t(session.isSpectator ? "Playing" : "Hosting") }}
          </li>
          <li class="headline" v-else>{{ $t("Live Session") }}</li>
          <li class="account" @click="toggleModal('account')">
            {{ account.user ? account.user.username : $t("Log in / Register") }}
            <em v-if="pendingCount">{{ $t("{count} new", { count: pendingCount }) }}</em>
            <em v-else><font-awesome-icon icon="user" /></em>
          </li>
          <template v-if="!session.sessionId">
            <li @click="hostSession">{{ $t("Host (Storyteller)") }}<em>[H]</em></li>
            <li @click="joinSession">{{ $t("Join (Player)") }}<em>[J]</em></li>
          </template>
          <template v-else>
            <li v-if="session.ping">
              {{ $t(session.isSpectator ? "Delay to host" : "Delay to players") }}
              <em>{{ session.ping }}ms</em>
            </li>
            <li @click="copySessionUrl">
              {{ $t("Copy player link") }}
              <em><font-awesome-icon icon="copy" /></em>
            </li>
            <li v-if="!session.isSpectator" @click="prepareRound">
              {{ $t("Prepare the round") }}
              <em><font-awesome-icon icon="check-square" /></em>
            </li>
            <li v-if="!session.isSpectator" @click="distributeRoles">
              {{ $t("Send Characters") }}
              <em><font-awesome-icon icon="theater-masks" /></em>
            </li>
            <li
              v-if="session.voteHistory.length || !session.isSpectator"
              @click="toggleModal('voteHistory')"
            >
              {{ $t("Vote history") }}<em>[V]</em>
            </li>
            <li @click="leaveSession">
              {{ $t("Leave Session") }}
              <em>{{ session.sessionId }}</em>
            </li>
          </template>
        </template>

        <template v-if="tab === 'players' && !session.isSpectator">
          <!-- Users -->
          <li class="headline">{{ $t("Players") }}</li>
          <li @click="addPlayer" v-if="players.length < 20">{{ $t("Add") }}<em>[A]</em></li>
          <li @click="randomizeSeatings" v-if="players.length > 2">
            {{ $t("Randomize") }}
            <em><font-awesome-icon icon="dice" /></em>
          </li>
          <li @click="clearPlayers" v-if="players.length">
            {{ $t("Remove all") }}
            <em><font-awesome-icon icon="trash-alt" /></em>
          </li>
        </template>

        <template v-if="tab === 'characters'">
          <!-- Characters -->
          <li class="headline">{{ $t("Characters") }}</li>
          <li v-if="!session.isSpectator" @click="toggleModal('edition')">
            {{ $t("Select Edition") }}
            <em>[E]</em>
          </li>
          <li
            @click="toggleModal('roles')"
            v-if="!session.isSpectator && players.length > 4"
          >
            {{ $t("Choose & Assign") }}
            <em>[C]</em>
          </li>
          <li v-if="!session.isSpectator" @click="toggleModal('fabled')">
            {{ $t("Add Fabled") }}
            <em><font-awesome-icon icon="dragon" /></em>
          </li>
          <li @click="clearRoles" v-if="players.length">
            {{ $t("Remove all") }}
            <em><font-awesome-icon icon="trash-alt" /></em>
          </li>
        </template>

        <template v-if="tab === 'help'">
          <!-- Help -->
          <li class="headline">{{ $t("Help") }}</li>
          <li @click="toggleModal('reference')">
            {{ $t("Reference Sheet") }}
            <em>[R]</em>
          </li>
          <li @click="toggleModal('nightOrder')">
            {{ $t("Night Order Sheet") }}
            <em>[N]</em>
          </li>
          <li @click="toggleModal('gameState')">
            {{ $t("Game State JSON") }}
            <em><font-awesome-icon icon="file-code" /></em>
          </li>
          <li>
            <a href="https://discord.gg/Gd7ybwWbFk" target="_blank">
              {{ $t("Join Discord") }}
            </a>
            <em>
              <a href="https://discord.gg/Gd7ybwWbFk" target="_blank">
                <font-awesome-icon :icon="['fab', 'discord']" />
              </a>
            </em>
          </li>
          <li>
            <a href="https://github.com/BenGels/townsquare" target="_blank">
              {{ $t("Source code") }}
            </a>
            <em>
              <a href="https://github.com/BenGels/townsquare" target="_blank">
                <font-awesome-icon :icon="['fab', 'github']" />
              </a>
            </em>
          </li>
        </template>
      </ul>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapMutations, mapState } from "vuex";
import LanguagePicker from "./LanguagePicker.vue";

export default {
  components: { LanguagePicker },
  computed: {
    ...mapState(["account", "grimoire", "session", "edition", "info", "voice"]),
    ...mapGetters("account", ["pendingCount"]),
    ...mapGetters("voice", ["isCameraBlocked"]),
    ...mapState("players", ["players"]),
  },
  data() {
    return {
      tab: "grimoire",
    };
  },
  methods: {
    openDevices() {
      this.$store.commit("toggleMenu");
      this.$store.commit("openModal", "devices");
    },
    voiceCommand(action) {
      this.$store.commit("voice/command", { action });
    },
    setBackground() {
      const background = prompt(this.$t("Enter custom background URL"));
      if (background || background === "") {
        this.$store.commit("setBackground", background);
      }
    },
    hostSession() {
      if (this.session.sessionId) return;
      if (!this.account.user) {
        this.$store.commit("account/update", {
          error: "Please log in to host a session.",
        });
        return this.$store.commit("openModal", "account");
      }
      const sessionId = prompt(
        this.$t("Enter a channel number / name for your session"),
        // hard to guess, because everybody with the name can join the voice chat
        Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) =>
          (n % 36).toString(36),
        ).join(""),
      );
      if (sessionId) {
        this.$store.commit("session/clearVoteHistory");
        this.$store.commit("session/setSpectator", false);
        this.$store.commit("session/setSessionId", sessionId);
        this.copySessionUrl();
        this.$store.commit("guide/start");
      }
    },
    copySessionUrl() {
      const url = window.location.href.split("#")[0];
      const link = url + "#" + this.session.sessionId;
      navigator.clipboard.writeText(link);
    },
    distributeRoles() {
      if (this.session.isSpectator) return;
      const popup = this.$t(
        "Do you want to distribute assigned characters to all SEATED players?",
      );
      if (confirm(popup)) {
        this.$store.dispatch("session/sendRoles");
      }
    },
    imageOptIn() {
      const popup = this.$t(
        "Are you sure you want to allow custom images? A malicious script file author might track your IP address this way.",
      );
      if (this.grimoire.isImageOptIn || confirm(popup)) {
        this.toggleImageOptIn();
      }
    },
    joinSession() {
      if (this.session.sessionId) return this.leaveSession();
      let sessionId = prompt(
        this.$t(
          "Enter the channel number / name of the session you want to join",
        ),
      );
      if (sessionId.match(/^https?:\/\//i)) {
        sessionId = sessionId.split("#").pop();
      }
      if (sessionId) {
        this.$store.commit("session/clearVoteHistory");
        this.$store.commit("session/setSpectator", true);
        this.$store.commit("toggleGrimoire", false);
        this.$store.commit("session/setSessionId", sessionId);
      }
    },
    leaveSession() {
      if (confirm(this.$t("Are you sure you want to leave the active live game?"))) {
        this.$store.commit("session/setSpectator", false);
        this.$store.commit("session/setSessionId", "");
      }
    },
    addPlayer() {
      if (this.session.isSpectator) return;
      if (this.players.length >= 20) return;
      const name = prompt(this.$t("Player name"));
      if (name) {
        this.$store.commit("players/add", name);
      }
    },
    randomizeSeatings() {
      if (this.session.isSpectator) return;
      if (confirm(this.$t("Are you sure you want to randomize seatings?"))) {
        this.$store.dispatch("players/randomize");
      }
    },
    clearPlayers() {
      if (this.session.isSpectator) return;
      if (confirm(this.$t("Are you sure you want to remove all players?"))) {
        // abort vote if in progress
        if (this.session.nomination) {
          this.$store.commit("session/nomination");
        }
        this.$store.dispatch("session/endReveal");
        this.$store.commit("players/clear");
      }
    },
    clearRoles() {
      if (confirm(this.$t("Are you sure you want to remove all player roles?"))) {
        this.$store.dispatch("players/clearRoles");
      }
    },
    toggleReveal() {
      this.toggleMenu();
      if (this.session.isReveal) {
        this.$store.dispatch("session/endReveal");
        this.$store.commit("guide/start", { isNext: true });
      } else {
        this.$store.dispatch("session/startReveal");
      }
    },
    prepareRound() {
      this.toggleMenu();
      this.$store.commit("guide/start");
    },
    toggleNight() {
      this.$store.commit("toggleNight");
      if (this.grimoire.isNight) {
        this.$store.commit("session/setMarkedPlayer", -1);
      } else {
        // the dead had their last turn
        this.players
          .filter(({ diedIn }) => diedIn)
          .forEach((player) =>
            this.$store.commit("players/update", {
              player,
              property: "diedIn",
              value: "",
            }),
          );
      }
    },
    ...mapMutations([
      "toggleGrimoire",
      "toggleMenu",
      "toggleImageOptIn",
      "toggleMuted",
      "toggleNightOrder",
      "toggleStatic",
      "setZoom",
      "toggleModal",
    ]),
  },
};
</script>

<style scoped lang="scss">
@import "../vars.scss";

#controls {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 14px;

  > span {
    cursor: pointer;
    white-space: nowrap;
    &:hover {
      color: var(--accent);
    }
  }
  @media (max-width: 440px) {
    gap: 10px;
  }

  > span.off {
    color: var(--danger);
  }
  > span.disabled {
    opacity: 0.45;
    cursor: default;
    &:hover {
      color: inherit;
    }
  }
  > span.again {
    color: var(--accent);
  }
  span.session {
    color: var(--accent);
    &.spectator {
      color: $outsider;
    }
    &.reconnecting {
      animation: blink 1s infinite;
    }
  }
}

@keyframes blink {
  50% {
    opacity: 0.4;
  }
}

.menu {
  > svg {
    display: block;
    width: 40px;
    height: 40px;
    padding: 10px;
    border-radius: 8px;
    background: var(--raised);
    cursor: pointer;
    &:hover {
      color: var(--accent);
    }
  }

  ul {
    position: absolute;
    right: 0;
    top: calc(100% + 10px);
    width: 270px;
    // phones on their side
    max-height: calc(100vh - var(--bar) - 10px);
    max-height: calc(100dvh - var(--bar) - 10px);
    overflow-y: auto;
    padding: 6px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 12px;
    box-shadow: var(--shadow);
    opacity: 0;
    visibility: hidden;
    transform: translateY(-8px);
    transition:
      opacity 150ms,
      transform 150ms,
      visibility 150ms;
  }
  &.open ul {
    opacity: 1;
    visibility: visible;
    transform: none;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 38px;
    padding: 4px 10px;
    border-radius: 7px;

    &:not(.headline):not(.tabs):hover {
      cursor: pointer;
      background: var(--raised);
    }

    em {
      margin-left: 10px;
      font-style: normal;
      font-size: 0.85rem;
      color: var(--muted);
      white-space: nowrap;
    }
  }

  .tabs {
    gap: 4px;
    padding: 0;
    svg {
      flex: 1 1 0;
      height: 38px;
      padding: 10px 0;
      border-radius: 7px;
      color: var(--muted);
      cursor: pointer;
      &:hover {
        color: var(--text);
      }
    }
    &.grimoire .fa-book-open,
    &.players .fa-users,
    &.characters .fa-theater-masks,
    &.session .fa-broadcast-tower,
    &.help .fa-question {
      background: var(--raised);
      color: var(--accent);
    }
  }

  .headline {
    padding-top: 10px;
    font-size: 1.1rem;
    font-weight: 700;
  }
}
</style>
