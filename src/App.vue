<template>
  <div
    id="app"
    tabindex="-1"
    :class="{
      night: grimoire.isNight,
      'is-public': grimoire.isPublic,
      static: grimoire.isStatic,
    }"
    :style="{
      backgroundImage: grimoire.background
        ? `url('${grimoire.background}')`
        : '',
    }"
  >
    <video
      id="background"
      v-if="grimoire.background && grimoire.background.match(/\.(mp4|webm)$/i)"
      :src="grimoire.background"
      autoplay
      loop
    ></video>
    <header id="bar">
      <img src="/static/logo.svg" alt="" />
      <strong>Town Square</strong>
      <template v-if="players.length">
        <span class="phase" v-if="session.isSpectator">
          {{ $t(grimoire.isNight ? "Night" : "Day") }}
        </span>
        <button
          class="phase"
          type="button"
          v-else
          :title="
            $t(grimoire.isNight ? 'Switch to Day' : 'Switch to Night') + ' [S]'
          "
          @click="$refs.menu.toggleNight()"
        >
          {{ $t(grimoire.isNight ? "Night" : "Day") }}
        </button>
      </template>
      <Menu ref="menu"></Menu>
    </header>
    <main
      id="stage"
      :class="{
        cameras: hasCameras,
        crowded: players.length > 15,
        scripted: characterCount,
      }"
      :style="{ '--characters': characterCount }"
    >
      <div class="backdrop"></div>
      <transition name="blur">
        <Intro
          v-if="!players.length"
          @host="$refs.menu.hostSession()"
          @join="$refs.menu.joinSession()"
          @add="$refs.menu.addPlayer()"
        ></Intro>
        <Vote v-else-if="session.nomination"></Vote>
      </transition>
      <TownSquare></TownSquare>
      <StorytellerCamera></StorytellerCamera>
      <ScriptStrip v-if="characterCount" />
      <ChatLines></ChatLines>
      <TownInfo v-if="players.length"></TownInfo>
      <RevealPanel />
      <RoundGuide />
    </main>
    <Voice></Voice>
    <Conversation></Conversation>
    <EditionModal />
    <FabledModal />
    <RolesModal />
    <ReferenceModal />
    <NightOrderModal />
    <VoteHistoryModal />
    <GameStateModal />
    <AccountModal />
    <DeviceModal />
    <InfoModal />
    <InfoView />
    <div id="waiting" v-if="session.isWaiting" role="status">
      {{ $t("Waiting for the Storyteller to start this session…") }}
    </div>
    <Outcome />
    <Gradients />
    <span id="version" :class="{ raised: characterCount }">v{{ version }}</span>
  </div>
</template>

<script>
import { mapState } from "vuex";
import { version } from "../package.json";
import TownSquare from "./components/TownSquare.vue";
import TownInfo from "./components/TownInfo.vue";
import Menu from "./components/Menu.vue";
import RolesModal from "./components/modals/RolesModal.vue";
import EditionModal from "./components/modals/EditionModal.vue";
import Intro from "./components/Intro.vue";
import ReferenceModal from "./components/modals/ReferenceModal.vue";
import Vote from "./components/Vote.vue";
import Conversation from "./components/Conversation.vue";
import StorytellerCamera from "./components/StorytellerCamera.vue";
import ChatLines from "./components/ChatLines.vue";
import Voice from "./components/Voice.vue";
import ScriptStrip from "./components/ScriptStrip.vue";
import RoundGuide from "./components/RoundGuide.vue";
import RevealPanel from "./components/RevealPanel.vue";
import Outcome from "./components/Outcome.vue";
import Gradients from "./components/Gradients.vue";
import NightOrderModal from "./components/modals/NightOrderModal.vue";
import FabledModal from "./components/modals/FabledModal.vue";
import VoteHistoryModal from "./components/modals/VoteHistoryModal.vue";
import AccountModal from "./components/modals/AccountModal.vue";
import DeviceModal from "./components/modals/DeviceModal.vue";
import InfoModal from "./components/modals/InfoModal.vue";
import InfoView from "./components/InfoView.vue";
import GameStateModal from "./components/modals/GameStateModal.vue";

const MAX_CHARACTERS = 26; // in the row at the bottom

export default {
  components: {
    Outcome,
    RevealPanel,
    RoundGuide,
    ScriptStrip,
    ChatLines,
    StorytellerCamera,
    AccountModal,
    DeviceModal,
    InfoModal,
    InfoView,
    GameStateModal,
    VoteHistoryModal,
    FabledModal,
    NightOrderModal,
    Vote,
    Conversation,
    Voice,
    ReferenceModal,
    Intro,
    TownInfo,
    TownSquare,
    Menu,
    EditionModal,
    RolesModal,
    Gradients,
  },
  computed: {
    ...mapState(["grimoire", "session", "voice", "roles"]),
    // shown in a row at the bottom, as soon as there are players; with too many
    // characters the icons would be too small
    characterCount() {
      if (!this.players.length) return 0;
      const { length } = [...this.roles.values()].filter(
        ({ team }) => team !== "traveler",
      );
      return length > MAX_CHARACTERS ? 0 : length;
    },
    // whether the camera of a seated player is shown in the circle
    hasCameras() {
      // pictures or placeholders next to every seat during a live session
      return !!this.session.sessionId;
    },
    ...mapState("players", ["players"]),
  },
  created() {
    this.$store.dispatch("account/load");
  },
  data() {
    return {
      version,
    };
  },
  // on the window, as the focus is often lost when a clicked button vanishes
  mounted() {
    window.addEventListener("keyup", this.keyup);
  },
  beforeUnmount() {
    window.removeEventListener("keyup", this.keyup);
  },
  methods: {
    keyup({ key, ctrlKey, metaKey, target }) {
      if (ctrlKey || metaKey) return;
      // typing a message is no shortcut
      if (target.closest?.("input, textarea, select")) return;
      switch (key.toLocaleLowerCase()) {
        case "g":
          this.$store.commit("toggleGrimoire");
          break;
        case "a":
          this.$refs.menu.addPlayer();
          break;
        case "h":
          this.$refs.menu.hostSession();
          break;
        case "j":
          this.$refs.menu.joinSession();
          break;
        case "r":
          this.$store.commit("toggleModal", "reference");
          break;
        case "n":
          this.$store.commit("toggleModal", "nightOrder");
          break;
        case "e":
          if (this.session.isSpectator) return;
          this.$store.commit("toggleModal", "edition");
          break;
        case "c":
          if (this.session.isSpectator) return;
          this.$store.commit("toggleModal", "roles");
          break;
        case "v":
          if (this.session.voteHistory.length || !this.session.isSpectator) {
            this.$store.commit("toggleModal", "voteHistory");
          }
          break;
        case "s":
          if (this.session.isSpectator) return;
          this.$refs.menu.toggleNight();
          break;
        case "escape":
          this.$store.commit("toggleModal");
      }
    },
  },
};
</script>

<style lang="scss">
@import "@fontsource-variable/bricolage-grotesque/index.css";
@import "vars";

:root {
  --ground: #14212b;
  --surface: #1c2e3a;
  --raised: #294252;
  --line: #3d5a6b;
  --text: #f3ede2;
  --muted: #a9bcc6;
  --speaking: #6fe3a1; // glow around whoever is speaking
  --accent: #f4b350;
  --on-accent: #22190a;
  --danger: #f0645f;
  --card: #efe4cf; // face of character and reminder tokens
  --shadow: 0 6px 20px rgba(6, 14, 20, 0.45);
  --bar: 56px;
  --side: 320px;
}

html,
body {
  height: 100%;
  margin: 0;
  padding: 0;
  overflow: hidden;
  font-family: "Bricolage Grotesque Variable", system-ui, sans-serif;
  font-size: 16px;
  line-height: 1.4;
  background: var(--ground);
  color: var(--text);
}

@import "media";

// only holds the page, see index.html
#root {
  display: contents;
}

* {
  box-sizing: border-box;
  position: relative;
}

a {
  color: var(--accent);
  &:hover {
    color: var(--text);
  }
}

h1,
h2,
h3,
h4,
h5 {
  margin: 0;
  text-align: center;
  font-weight: 700;
  line-height: 1.2;
}

ul {
  list-style-type: none;
  margin: 0;
  padding: 0;
}

button,
input,
select,
textarea {
  font: inherit;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

#app {
  height: 100%;
  // unlike "hidden" this can't be scrolled by the browser either, to a focused
  // button for example, which moved the whole page up
  overflow: clip;
  background-position: center center;
  background-size: cover;
  outline: none;

  // disable all animations
  &.static *,
  &.static *:after,
  &.static *:before {
    transition: none !important;
    animation: none !important;
  }
}

/* Header */
#bar {
  position: absolute;
  inset: 0 0 auto;
  height: var(--bar);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 16px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
  z-index: 80;
  > img {
    width: 32px;
    height: 32px;
    // the buttons need the space
    @media (max-width: 440px) {
      display: none;
    }
  }
  .phase {
    padding: 2px 12px;
    border-radius: 99px;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 0.875rem;
    font-weight: 600;
    transition:
      background 1s,
      color 1s;
  }
  button.phase {
    border: 0;
    cursor: pointer;
    &:hover {
      box-shadow: 0 0 0 2px var(--text);
    }
    // easier to hit with a finger
    &::after {
      content: "";
      position: absolute;
      inset: -10px -4px;
    }
  }
}
#app.night #bar .phase {
  background: #30507c;
  color: var(--text);
}

/* Playing area */
#stage {
  --camera: 0px;
  --camera-gap: 0px;
  --seat-scale: 1;
  // the space for the characters of the script, the circle ends above it
  --strip-space: 0px;
  &.scripted {
    // as large as they fit in one row
    --strip: min(
      38px,
      (100vw - var(--side) - 40px) / var(--characters)
    );
    --strip-space: calc(var(--strip) + 8px);
    // not on phones, see ScriptStrip.vue
    @media (max-width: 600px), (max-width: 950px) and (max-height: 500px) {
      --strip-space: 0px;
    }
  }
  &.cameras {
    --camera: 15.5cqmin;
    --camera-gap: 20px;
    --seat-scale: 0.8;
  }
  &.cameras.crowded {
    --camera: 13cqmin;
  }
  position: absolute;
  inset: var(--bar) var(--side) 0 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: url("assets/paving.svg") center / cover;
  > .backdrop {
    position: absolute;
    inset: 0;
    pointer-events: none;
    // lantern light in the middle of the square
    background: radial-gradient(
      circle,
      rgba(244, 179, 80, 0.2),
      rgba(20, 33, 43, 0.25) 45%,
      rgba(20, 33, 43, 0.85) 100%
    );
    &:after {
      content: "";
      position: absolute;
      inset: 0;
      background: rgba(9, 18, 38, 0.72);
      opacity: 0;
      transition: opacity 1s ease-in-out;
    }
  }
}
#app.night #stage > .backdrop:after {
  opacity: 1;
}
// show custom backgrounds instead of the paving
#app[style*="url"] #stage,
video#background ~ #stage {
  background: none;
}
video#background {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

#waiting {
  position: absolute;
  top: calc(var(--bar) + 12px);
  left: calc(50% - var(--side) / 2);
  transform: translateX(-50%);
  padding: 8px 18px;
  background: var(--accent);
  color: var(--on-accent);
  border-radius: 99px;
  font-weight: 600;
  z-index: 70;
}

#version {
  position: absolute;
  right: calc(var(--side) + 10px);
  bottom: 8px;
  font-size: 0.75rem;
  color: var(--muted);
  // above the characters of the script
  &.raised {
    bottom: 50px;
  }
}

.blur-enter-active,
.blur-leave-active {
  transition: opacity 250ms;
}
.blur-enter-from,
.blur-leave-to {
  opacity: 0;
}

// Buttons
.button-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  .button {
    margin: 4px 0;
  }
}
.button {
  display: inline-block;
  padding: 7px 14px;
  margin: 5px auto;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--raised);
  color: var(--text);
  font-weight: 600;
  line-height: 1.4;
  text-shadow: none;
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color 150ms,
    background 150ms;
  &:hover {
    border-color: var(--accent);
  }
  &.townsfolk {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
    &:hover {
      background: #ffc670;
    }
  }
  &.demon {
    background: transparent;
    border-color: var(--danger);
    color: #ffaca8;
    &:hover {
      background: var(--danger);
      color: #2b0908;
    }
  }
  &.disabled,
  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
}

@media (max-width: 900px) {
  :root {
    --side: 0px;
    --bar: 50px;
  }
  #stage {
    bottom: 130px; // closed voice panel
  }
  #version {
    display: none;
  }
}

@media (max-width: 600px) {
  #bar > strong {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *:before,
  *:after {
    animation-duration: 1ms !important;
    transition-duration: 1ms !important;
  }
}
</style>
