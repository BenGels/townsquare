<template>
  <div id="storyteller" v-if="session.sessionId">
    <CameraTile
      player-id="host"
      :label="$t('Storyteller')"
      :name="$t('Storyteller')"
      :own="!session.isSpectator"
    />
    <!-- The Storyteller handed over their role: anybody can take it -->
    <button
      v-if="session.isSpectator && session.isHostVacant"
      type="button"
      class="button take"
      :title="$t('Take the Storyteller\'s seat and get the grimoire')"
      @click="takeOver"
    >
      <font-awesome-icon icon="book-open" /> {{ $t("Become Storyteller") }}
    </button>
    <!-- Shown on hover: ask for a private talk, write a message -->
    <div class="talk" v-if="session.isSpectator && !session.isHostVacant">
      <button
        v-if="canCall"
        type="button"
        :disabled="isAsked"
        :title="
          $t(
            isAsked
              ? 'The Storyteller has been asked'
              : 'Ask the Storyteller for a private talk',
          )
        "
        @click="call"
      >
        <font-awesome-icon icon="volume-up" />
      </button>
      <button
        type="button"
        :title="$t('Write to the Storyteller')"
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
    takeOver() {
      const question = this.$t(
        "Become the Storyteller? You leave your seat and get the grimoire with all characters.",
      );
      if (confirm(question)) this.$store.commit("session/takeStoryteller");
    },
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
  top: 20px;
  left: 12px;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
// the camera is smaller than its name there and the edge of the screen near;
// the name is below, next to the camera are the characters of the script
@media (max-width: 600px), (max-width: 950px) and (max-height: 500px) {
  #storyteller {
    top: 8px;
  }
  #storyteller ::v-deep .label {
    top: auto;
    bottom: 0;
    left: 0;
    max-width: 140px;
    transform: translate(-6px, 50%);
  }
}
.take {
  margin: 4px 0 0;
  padding: 6px 10px;
  font-size: 0.85rem;
  white-space: nowrap;
  color: var(--on-accent);
  background: var(--accent);
  border-color: var(--accent);
  animation: take 1.6s ease-in-out infinite;
}
@keyframes take {
  50% {
    box-shadow: 0 0 14px var(--accent);
  }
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
