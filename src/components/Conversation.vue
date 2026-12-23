<template>
  <transition name="blur">
    <button
      v-if="isTalking"
      id="conversation"
      type="button"
      :class="{ small: isSmall }"
      :style="{ '--tile-height': tileHeight }"
      :title="$t(isSmall ? 'Enlarge cameras' : 'Show the Town Square')"
      @click="isSmall = !isSmall"
    >
      <span class="tiles">
        <span
          class="tile"
          v-for="user in roomMates"
          :key="user.peer"
          :style="{ '--ratio': ratioOf(user) }"
          :class="{ speaking: voice.speaking.includes(user.peer) }"
        >
          <!-- only the picture, sound is played by the voice panel -->
          <VoiceStream
            v-if="user.video && streamOf(user)"
            :stream="streamOf(user)"
            muted
            @ratio="ratios[user.peer] = $event"
          />
          <span class="initial" v-else>{{ nameOf(user).charAt(0) }}</span>
          <span class="name" :class="{ 'with-role': roleOf(user) }">
            <font-awesome-icon v-if="!user.audio" icon="microphone-slash" />
            {{ nameOf(user) }}
          </span>
          <!-- the character we set for this player in our own grimoire -->
          <span class="role" v-if="roleOf(user)">
            <Token :role="roleOf(user)" :side="sideOfUser(user)" />
          </span>
        </span>
      </span>
      <span class="hint"
        >{{ $t("Click to show the Town Square, Backspace to leave") }}</span
      >
    </button>
  </transition>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import VoiceStream from "./VoiceStream.vue";
import Token from "./Token.vue";
import { tokenSideOf } from "../reveal.js";

/** Large cameras while talking to others outside of the Town Square. */
export default {
  components: { VoiceStream, Token },
  computed: {
    ...mapState(["session", "voice"]),
    ...mapGetters("voice", ["me", "roomMates", "nameOf", "isTalking"]),
    // The largest height at which all tiles fit, trying every number of columns.
    // All tiles are equally high and as wide as their picture.
    tileHeight() {
      const count = this.roomMates.length;
      const widest = Math.max(...this.roomMates.map(this.ratioOf));
      const sizes = this.roomMates.map((user, index) => {
        const columns = index + 1;
        const rows = Math.ceil(count / columns);
        const width = `(100cqw - ${columns - 1} * var(--gap)) / ${columns}`;
        const height = `(100cqh - ${rows - 1} * var(--gap)) / ${rows}`;
        return `min((${width} - 1px) / ${widest}, ${height} - 1px)`;
      });
      return `max(${sizes.join(", ")})`;
    },
  },
  data() {
    return {
      isSmall: false,
      ratios: {}, // map of peer ID to the format of their camera
    };
  },
  watch: {
    // every new conversation starts large
    isTalking(isTalking) {
      if (isTalking) this.isSmall = !!this.session.nomination;
    },
    "me.room"() {
      this.isSmall = !!this.session.nomination;
    },
    // never hide a vote
    "session.nomination"(nomination) {
      if (nomination) this.isSmall = true;
    },
  },
  mounted() {
    window.addEventListener("keydown", this.keydown);
  },
  beforeUnmount() {
    window.removeEventListener("keydown", this.keydown);
  },
  methods: {
    // on the window, as the focus is often lost when a clicked button vanishes
    keydown(event) {
      if (event.key !== "Backspace" || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest?.("input, textarea, select")) return;
      if (!this.me || this.me.room === "square") return;
      event.preventDefault();
      this.$store.commit("voice/command", { action: "move", room: "square" });
    },
    // the player of this seat if it has a character in our own grimoire,
    // whatever the truth is
    playerWithRole({ playerId }) {
      if (!playerId || playerId === "host") return null;
      const player = this.$store.state.players.players.find(
        ({ id }) => id === playerId,
      );
      return player && player.role.id ? player : null;
    },
    roleOf(user) {
      const player = this.playerWithRole(user);
      return player && player.role;
    },
    sideOfUser(user) {
      return tokenSideOf(this.playerWithRole(user));
    },
    ratioOf(user) {
      return (user.video && this.ratios[user.peer]) || 4 / 3;
    },
    streamOf(user) {
      return user === this.me
        ? this.voice.localStream
        : this.voice.streams[user.peer];
    },
  },
};
</script>

<style scoped lang="scss">
#conversation {
  --gap: 12px;
  position: absolute;
  inset: var(--bar) var(--side) 0 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 0;
  color: var(--text);
  background: rgba(14, 24, 32, 0.94);
  cursor: pointer;
  // above the square, but below the voice panel with its countdown
  z-index: 55;
  &:focus-visible {
    outline-offset: -4px;
  }
}

.tiles {
  flex: 1 1 0;
  min-height: 0;
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-content: center;
  gap: var(--gap);
  // the size of the tiles depends on the space in here
  container-type: size;
}
.tile {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  height: var(--tile-height);
  aspect-ratio: var(--ratio);
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  transition:
    border-color 150ms,
    box-shadow 150ms;
  &.speaking {
    border-color: var(--speaking);
    box-shadow:
      0 0 0 2px var(--speaking),
      0 0 18px 2px var(--speaking);
  }
  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.initial {
  display: grid;
  place-content: center;
  width: 110px;
  height: 110px;
  border-radius: 50%;
  background: var(--raised);
  font-size: 3rem;
  font-weight: 700;
}
.name {
  position: absolute;
  left: 10px;
  bottom: 10px;
  max-width: calc(100% - 20px);
  padding: 3px 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-radius: 99px;
  background: rgba(20, 33, 43, 0.85);
  font-weight: 600;
}
.name.with-role {
  max-width: calc(100% - 30px - var(--role-size));
}
.role {
  position: absolute;
  right: 10px;
  bottom: 10px;
  width: var(--role-size);
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6));
}
// the tile is too small for the ability text
.role :deep(.ability) {
  display: none;
}
.tile {
  --role-size: clamp(44px, calc(var(--tile-height) * 0.26), 130px);
}
.hint {
  color: var(--muted);
}

// small pictures in the header
#conversation.small {
  --gap: 6px;
  inset: 0 130px auto 230px;
  height: var(--bar);
  padding: 5px 0;
  background: none;
  z-index: 81;
  .tiles {
    flex-wrap: nowrap;
    justify-content: safe center;
    overflow-x: auto;
  }
  .tile {
    height: 100%;
    border-color: var(--accent);
    border-radius: 8px;
  }
  .initial {
    width: auto;
    height: auto;
    background: none;
    font-size: 1.2rem;
  }
  .name,
  .role,
  .hint {
    display: none;
  }
}

@media (max-width: 900px) {
  #conversation:not(.small) {
    padding: 10px;
    // keep the voice controls at the bottom usable
    bottom: 130px;
  }
}
@media (max-width: 600px) {
  #conversation.small {
    left: 120px;
    right: 115px;
  }
}
</style>
