<template>
  <div id="storyteller" v-if="session.sessionId">
    <CameraTile
      player-id="host"
      :label="$t('Storyteller')"
      :name="$t('Storyteller')"
      :own="!session.isSpectator"
    >
      <TalkButtons
        v-if="session.isSpectator && !session.isHostVacant"
        :name="$t('Storyteller')"
        :actions="talkActions"
      />
    </CameraTile>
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
  </div>
</template>

<script>
import { mapState } from "vuex";
import CameraTile from "./CameraTile.vue";
import TalkButtons from "./TalkButtons.vue";

/** The Storyteller has no seat, so their camera is in the upper left corner. */
export default {
  components: { CameraTile, TalkButtons },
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
    // ask for a private talk, write a message
    talkActions() {
      const actions = [
        {
          icon: "comment",
          label: this.$t("Message"),
          title: this.$t("Write to the Storyteller"),
          run: () => this.$store.dispatch("chat/openWith", "host"),
        },
      ];
      if (this.canCall)
        actions.unshift({
          icon: "volume-up",
          label: this.$t(this.isAsked ? "Asked" : "Private talk"),
          title: this.$t(
            this.isAsked
              ? "The Storyteller has been asked"
              : "Ask the Storyteller for a private talk",
          ),
          disabled: this.isAsked,
          run: this.call,
        });
      return actions;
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
// the camera is smaller than its name there and the edge of the screen near
@media (max-width: 600px) {
  #storyteller :deep(.label) {
    left: 0;
    max-width: 140px;
    transform: translate(-6px, -50%);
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
</style>
