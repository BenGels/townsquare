<template>
  <div
    class="camera"
    :class="{ dead, empty: !stream, speaking: isSpeaking }"
    :title="title"
  >
    <VoiceStream v-if="stream" :stream="stream" muted />
    <span v-else>{{ label.charAt(0) }}</span>
  </div>
</template>

<script>
import { mapState } from "vuex";
import VoiceStream from "./VoiceStream";

/**
 * The camera of a player or the Storyteller in the Town Square, or a
 * placeholder with the initial. Lights up while this person is speaking.
 */
export default {
  components: { VoiceStream },
  props: {
    playerId: { type: String, default: "" }, // "host" for the Storyteller
    label: { type: String, default: "" },
    title: { type: String, default: "" },
    dead: Boolean,
  },
  computed: {
    ...mapState(["voice"]),
    user() {
      const { playerId } = this;
      return playerId
        ? this.voice.users.find((user) => user.playerId === playerId)
        : null;
    },
    // only the picture, and only of people who are in the Town Square
    stream() {
      const { user } = this;
      if (!user || !user.video || user.room !== "square") return null;
      const { self, localStream, streams } = this.voice;
      return user.user === self ? localStream : streams[user.peer];
    },
    // only of people we can hear, so only within our own room
    isSpeaking() {
      const { user } = this;
      return !!user && !!user.peer && this.voice.speaking.includes(user.peer);
    },
  },
};
</script>

<style scoped lang="scss">
.camera {
  width: var(--camera);
  height: var(--camera);
  overflow: hidden;
  border: 2px solid var(--accent);
  border-radius: 22%;
  background: var(--ground);
  transition:
    border-color 150ms,
    box-shadow 150ms;
  video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  &.empty {
    display: grid;
    place-content: center;
    border-color: var(--line);
    background: var(--raised);
    color: var(--muted);
    font-size: calc(var(--camera) * 0.4);
    font-weight: 700;
  }
  &.dead {
    border-color: var(--line);
    > * {
      filter: grayscale(1) brightness(0.7);
    }
  }
  &.speaking {
    border-color: var(--speaking);
    box-shadow:
      0 0 0 2px var(--speaking),
      0 0 18px 4px var(--speaking);
  }
}
</style>
