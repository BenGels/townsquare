<template>
  <div id="storyteller" v-if="session.sessionId">
    <CameraTile player-id="host" label="Storyteller" />
    <span class="name">Storyteller</span>
    <!-- Shown on hover: ask for a private talk, write a message -->
    <div class="talk" v-if="session.isSpectator">
      <button
        v-if="canCall"
        type="button"
        :disabled="isAsked"
        :title="
          isAsked
            ? 'The Storyteller has been asked'
            : 'Ask the Storyteller for a private talk'
        "
        @click="call"
      >
        <font-awesome-icon icon="volume-up" />
      </button>
      <button
        type="button"
        title="Write to the Storyteller"
        @click="$store.dispatch('chat/openWith', 'host')"
      >
        <font-awesome-icon icon="comment" />
      </button>
    </div>
  </div>
</template>

<script>
import { mapState } from "vuex";
import CameraTile from "./CameraTile";

/** The Storyteller has no seat, so their camera is in the upper left corner. */
export default {
  components: { CameraTile },
  computed: {
    ...mapState(["session", "voice"]),
    user() {
      return this.voice.users.find(({ playerId }) => playerId === "host");
    },
    canCall() {
      return !!this.user && this.$store.getters["voice/canInvite"](this.user);
    },
    isAsked() {
      return this.canCall && this.voice.invited.includes(this.user.user);
    },
  },
  methods: {
    call() {
      const { user } = this.user;
      this.$store.commit("voice/command", { action: "invite", user });
    },
  },
};
</script>

<style scoped lang="scss">
#storyteller {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.name {
  padding: 1px 10px;
  font-size: 0.8rem;
  font-weight: 600;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 8px;
}
.talk {
  position: absolute;
  top: calc(var(--camera) / 2);
  left: 0;
  right: 0;
  transform: translateY(-50%);
  display: flex;
  justify-content: center;
  gap: 10%;
  opacity: 0;
  pointer-events: none;
  transition: opacity 150ms;
  button {
    width: 34%;
    max-width: 44px;
    aspect-ratio: 1;
    display: grid;
    place-content: center;
    padding: 0;
    color: var(--text);
    background: rgba(13, 22, 29, 0.85);
    border: 1px solid var(--line);
    border-radius: 50%;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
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
#storyteller:hover .talk,
#storyteller:focus-within .talk {
  opacity: 1;
  pointer-events: auto;
}
</style>
