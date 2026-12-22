<template>
  <span>
    <template v-for="(player, index) in players">
      <button
        v-if="userOf(player) && canInvite(userOf(player))"
        :key="index"
        type="button"
        :class="{ dead: player.isDead }"
        :disabled="isAsked(player)"
        :title="$t('Ask {name} for a private talk', { name: player.name })"
        @click="call(player)"
      >
        <font-awesome-icon icon="phone" />
        {{ player.name }}{{ isAsked(player) ? " " + $t("(asked)") : "" }}
      </button>
      <small v-else :key="index" :class="{ dead: player.isDead }">{{
        player.name
      }}</small>
      <button
        v-if="canInform(player)"
        :key="'info' + index"
        type="button"
        class="inform"
        :title="$t('Show {name} information', { name: player.name })"
        @click="$store.commit('info/open', player.id)"
      >
        <font-awesome-icon icon="scroll" />
      </button>
    </template>
  </span>
</template>

<script>
import { mapGetters, mapState } from "vuex";

/** Names of players, as buttons if they can be asked for a private talk. */
export default {
  props: {
    players: { type: Array, required: true },
  },
  computed: {
    ...mapState(["voice", "session"]),
    ...mapGetters("voice", ["canInvite"]),
  },
  methods: {
    userOf({ id }) {
      return id && this.voice.users.find(({ playerId }) => playerId === id);
    },
    canInform({ id }) {
      return !!id && !!this.session.sessionId && !this.session.isSpectator;
    },
    isAsked(player) {
      return this.voice.invited.includes(this.userOf(player).user);
    },
    call(player) {
      const { user } = this.userOf(player);
      this.$store.commit("voice/command", { action: "invite", user });
    },
  },
};
</script>

<style scoped lang="scss">
small,
button {
  margin: 3px 5px 0 0;
}
small {
  color: var(--muted);
}
button {
  padding: 3px 8px;
  font: inherit;
  font-size: 0.8em;
  color: var(--text);
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 8px;
  cursor: pointer;
  &:hover:not(:disabled) {
    border-color: var(--accent);
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
}
.dead {
  text-decoration: line-through;
}
</style>
