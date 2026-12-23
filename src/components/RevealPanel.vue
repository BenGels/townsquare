<template>
  <!-- the Storyteller reveals the grimoire and announces the winner -->
  <section
    id="reveal"
    v-if="session.isReveal && !session.isSpectator"
    :class="{ folded: isFolded }"
  >
    <button
      type="button"
      class="fold"
      :title="$t(isFolded ? 'Show' : 'Hide')"
      @click="isFolded = !isFolded"
    >
      <font-awesome-icon :icon="isFolded ? 'plus-circle' : 'minus-circle'" />
    </button>
    <h3>{{ $t("Grim reveal") }}</h3>
    <template v-if="!isFolded">
      <p v-if="isLeft">
        {{ $t("Click a token in the circle to reveal it to everybody.") }}
      </p>
      <p v-else>{{ $t("Everything is revealed.") }}</p>
      <p class="count">
        {{
          $t("{count} of {total} revealed", {
            count: revealed,
            total: players.length,
          })
        }}
      </p>
      <button
        type="button"
        class="button all"
        :disabled="!isLeft"
        @click="$store.commit('players/reveal', players)"
      >
        <font-awesome-icon icon="eye" /> {{ $t("Reveal all") }}
      </button>
      <div class="winner">
        <button
          type="button"
          class="button good"
          @click="$store.commit('session/announceWinner', 'good')"
        >
          {{ $t("Good won") }}
        </button>
        <button
          type="button"
          class="button evil"
          @click="$store.commit('session/announceWinner', 'evil')"
        >
          {{ $t("Evil won") }}
        </button>
      </div>
      <button
        type="button"
        class="end"
        @click="end"
      >
        {{ $t("End the reveal") }}
      </button>
    </template>
  </section>
</template>

<script>
import { mapState } from "vuex";

export default {
  data() {
    return { isFolded: false };
  },
  methods: {
    // the guide goes on with the next round
    end() {
      this.$store.dispatch("session/endReveal");
      this.$store.commit("guide/start", { isNext: true });
    },
  },
  computed: {
    ...mapState(["session"]),
    ...mapState("players", ["players"]),
    revealed() {
      return this.players.filter(({ isRevealed }) => isRevealed).length;
    },
    isLeft() {
      return this.revealed < this.players.length;
    },
  },
};
</script>

<style lang="scss" scoped>
#reveal {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 55; // like the panel of a vote
  width: min(250px, calc(100% - 24px));
  padding: 12px 14px;
  text-align: center;
  font-size: 0.9rem;
  line-height: 1.35;
  background: var(--surface);
  border: 1px solid var(--accent);
  border-radius: 14px;
  box-shadow: var(--shadow);
}
#reveal.folded {
  width: auto;
  padding: 6px 40px 6px 14px;
}
.fold {
  position: absolute;
  top: 6px;
  right: 8px;
  z-index: 1; // above the headline
  padding: 2px;
  color: var(--muted);
  background: none;
  border: 0;
  cursor: pointer;
  &:hover {
    color: var(--accent);
  }
}
p {
  margin: 6px 0 0;
}
.count {
  color: var(--muted);
}
.button {
  margin: 0;
  padding: 7px 8px;
  white-space: normal;
}
.all {
  width: 100%;
  margin-top: 10px;
}
.winner {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 8px;
}
.good {
  color: #fff;
  background: #2866b8;
  border-color: #5b9dff;
}
.evil {
  color: #fff;
  background: #9c2222;
  border-color: #f0645f;
}
.end {
  margin-top: 8px;
  padding: 4px;
  color: var(--muted);
  background: none;
  border: 0;
  cursor: pointer;
  &:hover {
    color: var(--accent);
  }
}

// on narrow screens the circle fills the width, below it is more room
@media (max-width: 600px) {
  #reveal {
    top: auto;
    bottom: 8px;
    left: 8px;
    right: 8px;
    width: auto;
    padding: 8px 10px;
    &.folded {
      left: auto;
    }
  }
  // everything in one row, so the lower seats stay free
  #reveal:not(.folded) {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    align-items: center;
    gap: 6px;
    h3 {
      grid-column: 1 / 3;
      text-align: left;
    }
  }
  p:not(.count) {
    display: none;
  }
  .count {
    margin: 0 24px 0 0;
    font-size: 0.75rem;
  }
  .all {
    margin: 0;
  }
  .winner {
    display: contents;
  }
  .button {
    height: 100%;
    padding: 6px 4px;
    font-size: 0.8rem;
  }
  .end {
    grid-column: 1 / -1;
    margin: 0;
    padding: 0;
  }
}
</style>
