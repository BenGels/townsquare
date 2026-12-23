<template>
  <section class="intro">
    <h1>{{ $t("Gather your town") }}</h1>
    <p>
      {{ $t("Host a game as the Storyteller, or join your friends with the link they sent you.") }}
    </p>
    <div class="button-group">
      <template v-if="!session.sessionId">
        <button class="button townsfolk" @click="$emit('host')">
          {{ $t("Host a game") }}
        </button>
        <button class="button" @click="$emit('join')">{{ $t("Join a game") }}</button>
      </template>
      <button
        v-if="!session.isSpectator"
        class="button"
        :class="{ townsfolk: session.sessionId }"
        @click="$emit('add')"
      >
        {{ $t("Add a player") }}
      </button>
    </div>
    <small>
      {{ $t("Free and open source on") }}
      <a href="https://github.com/BenGels/townsquare" target="_blank">GitHub</a
      >{{ $t(", based on") }}
      <a href="https://github.com/bra1n/townsquare" target="_blank"
        >bra1n/townsquare</a
      >{{
        $t(
          '. Not affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a trademark of Steven Medway and The Pandemonium Institute.'
        )
      }}
    </small>
  </section>
</template>

<script>
import { mapState } from "vuex";

export default {
  emits: ["host", "join", "add"],
  computed: mapState(["session"])
};
</script>

<style scoped lang="scss">
.intro {
  position: absolute;
  width: min(520px, calc(100% - 32px));
  padding: 32px;
  text-align: center;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: var(--shadow);
  z-index: 3;
}
h1 {
  font-size: 2.4rem;
}
p {
  margin: 10px auto 18px;
  max-width: 24em;
  font-size: 1.1rem;
}
small {
  display: block;
  margin-top: 22px;
  color: var(--muted);
}
</style>
