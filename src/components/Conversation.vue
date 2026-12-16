<template>
  <transition name="blur">
    <button
      v-if="isVisible"
      id="conversation"
      type="button"
      :class="{ small: isSmall }"
      :style="{ '--columns': columns }"
      :title="isSmall ? 'Enlarge cameras' : 'Show the Town Square'"
      @click="isSmall = !isSmall"
    >
      <span class="tiles">
        <span class="tile" v-for="user in roomMates" :key="user.peer">
          <!-- only the picture, sound is played by the voice panel -->
          <VoiceStream
            v-if="user.video && streamOf(user)"
            :stream="streamOf(user)"
            muted
          />
          <span class="initial" v-else>{{ nameOf(user).charAt(0) }}</span>
          <span class="name">
            <font-awesome-icon v-if="!user.audio" icon="microphone-slash" />
            {{ nameOf(user) }}
          </span>
        </span>
      </span>
      <span class="hint">Click to show the Town Square</span>
    </button>
  </transition>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import VoiceStream from "./VoiceStream";

/** Large cameras while talking to others outside of the Town Square. */
export default {
  components: { VoiceStream },
  computed: {
    ...mapState(["session", "voice"]),
    ...mapGetters("voice", ["me", "roomMates", "nameOf"]),
    isVisible() {
      return (
        !!this.me && this.me.room !== "square" && this.roomMates.length > 1
      );
    },
    columns() {
      return Math.ceil(Math.sqrt(this.roomMates.length));
    }
  },
  data() {
    return {
      isSmall: false
    };
  },
  watch: {
    // every new conversation starts large
    isVisible(isVisible) {
      if (isVisible) this.isSmall = !!this.session.nomination;
    },
    "me.room"() {
      this.isSmall = !!this.session.nomination;
    },
    // never hide a vote
    "session.nomination"(nomination) {
      if (nomination) this.isSmall = true;
    }
  },
  methods: {
    streamOf(user) {
      return user === this.me
        ? this.voice.localStream
        : this.voice.streams[user.peer];
    }
  }
};
</script>

<style scoped lang="scss">
#conversation {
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
  display: grid;
  grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
  grid-auto-rows: minmax(0, 1fr);
  gap: 12px;
}
.tile {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--surface);
  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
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
.hint {
  color: var(--muted);
}

// small pictures in the header
#conversation.small {
  inset: 0 130px auto 230px;
  height: var(--bar);
  padding: 5px 0;
  background: none;
  z-index: 81;
  .tiles {
    display: flex;
    justify-content: safe center;
    gap: 6px;
    overflow-x: auto;
  }
  .tile {
    flex: 0 0 auto;
    height: 100%;
    aspect-ratio: 4 / 3;
    border-color: var(--accent);
    border-radius: 8px;
    video {
      object-fit: cover;
    }
  }
  .initial {
    width: auto;
    height: auto;
    background: none;
    font-size: 1.2rem;
  }
  .name,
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
