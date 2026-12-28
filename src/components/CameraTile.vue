<template>
  <div class="camera-tile">
    <div
      class="camera"
      :class="{ dead, empty: !stream, speaking: isSpeaking }"
      :title="title"
    >
      <VoiceStream v-if="stream" :stream="stream" muted />
      <span v-else>{{ label.charAt(0) }}</span>
    </div>
    <!-- buttons on top of the picture -->
    <slot></slot>
    <!-- name on the edge away from the middle, crossed out microphone if muted -->
    <div
      v-if="name"
      class="label"
      :class="{
        active,
        own,
        dead,
        below: nameBelow,
        clickable,
      }"
      :title="nameTitle"
      @click="$emit('name-click')"
    >
      <span>{{ name }}</span>
      <font-awesome-icon
        v-if="isMuted"
        icon="microphone-slash"
        class="muted"
        :title="$t('Microphone off')"
      />
    </div>
  </div>
</template>

<script>
import { mapState } from "vuex";
import VoiceStream from "./VoiceStream.vue";

/**
 * The camera of a player or the Storyteller in the Town Square, or a
 * placeholder with the initial. Lights up while this person is speaking.
 */
export default {
  components: { VoiceStream },
  emits: ["name-click"],
  props: {
    playerId: { type: String, default: "" }, // "host" for the Storyteller
    label: { type: String, default: "" },
    title: { type: String, default: "" },
    dead: Boolean,
    name: { type: String, default: "" }, // shown on the upper or lower edge
    nameTitle: { type: String, default: "" },
    active: Boolean, // the menu of the name is open
    clickable: Boolean, // a click on the name does something
    own: Boolean, // our own seat
    nameBelow: Boolean, // on the lower edge, away from the middle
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
    // in the voice chat, but with the microphone off
    isMuted() {
      return !!this.user && !this.user.audio;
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
.camera-tile {
  position: relative;
  width: var(--camera);
}
.label {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 1;
  max-width: max(calc(var(--camera) * 1.3), 110px);
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 1px 9px;
  font-size: 0.8rem;
  font-weight: 600;
  line-height: 1.3;
  white-space: nowrap;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 99px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .muted {
    flex-shrink: 0;
    color: #e5737a;
    font-size: 0.75rem;
  }
  &.own {
    border-color: var(--accent);
  }
  &.dead {
    color: var(--muted);
  }
  &.below {
    top: auto;
    bottom: 0;
    transform: translate(-50%, 50%);
  }
  &.clickable {
    cursor: pointer;
    pointer-events: auto; // the seats around the circle ignore the mouse
  }
  &.clickable:hover,
  &.active {
    color: var(--accent);
  }
}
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
