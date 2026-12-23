<template>
  <transition name="modal-fade">
    <div class="info-view" v-if="info.received" role="dialog">
      <div class="panel">
        <InfoThread :entries="earlier" own="player" class="earlier" />
        <h3>
          <font-awesome-icon icon="scroll" />
          {{ $t("The Storyteller shows you") }}
        </h3>
        <div class="parts">
          <InfoItem
            v-for="(item, index) in info.received.items"
            :key="index"
            :item="item"
            :class="{ wide: item.type === 'card' }"
          />
        </div>

        <InfoComposer
          v-if="isAnswering"
          ref="composer"
          class="answer"
          label="Answer:"
          hint="Players, characters, words or a note."
          v-model="answer"
        />

        <div class="actions">
          <template v-if="isAnswering">
            <button type="button" class="button" @click="isAnswering = false">
              {{ $t("Cancel") }}
            </button>
            <button
              type="button"
              class="button townsfolk"
              :disabled="!answer.length"
              @click="send"
            >
              <font-awesome-icon icon="paper-plane" /> {{ $t("Send answer") }}
            </button>
          </template>
          <template v-else>
            <button type="button" class="button" @click="isAnswering = true">
              <font-awesome-icon icon="reply" /> {{ $t("Answer") }}
            </button>
            <button type="button" class="button townsfolk" @click="dismiss">
              <font-awesome-icon icon="thumbs-up" /> {{ $t("Got it") }}
            </button>
          </template>
        </div>
      </div>
    </div>
  </transition>
</template>

<script>
import { mapState } from "vuex";
import InfoItem from "./InfoItem.vue";
import InfoComposer from "./InfoComposer.vue";
import InfoThread from "./InfoThread.vue";

/**
 * A player sees the Storyteller's information until they confirm it, and
 * can answer it.
 */
export default {
  components: { InfoItem, InfoComposer, InfoThread },
  data() {
    return { isAnswering: false, answer: [] };
  },
  computed: {
    ...mapState(["info"]),
    // what was sent back and forth before this information
    earlier() {
      const { thread, received } = this.info;
      const index = thread.map(({ at }) => at).lastIndexOf(received.at);
      return index < 0 ? thread : thread.slice(0, index);
    },
  },
  watch: {
    "info.received"(received, before) {
      if (received && before && received.id === before.id) return;
      this.isAnswering = false;
      this.answer = [];
    },
  },
  methods: {
    dismiss() {
      // the Storyteller only needs to learn it once
      const { id, isAgain } = this.info.received;
      this.$store.commit("info/dismiss", isAgain ? "" : id);
    },
    send() {
      if (!this.answer.length) return;
      const { id } = this.info.received;
      this.$store.commit("info/answer", { id, items: this.answer });
      this.answer = [];
      this.isAnswering = false;
    },
  },
};
</script>

<style scoped lang="scss">
.info-view {
  position: fixed;
  inset: 0;
  z-index: 90; // above the bar and the chat, below other dialogs
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(6, 14, 20, 0.7);
}

.panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  width: min(640px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 22px 24px;
  border: 1px solid var(--accent);
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--shadow);
}

h3 {
  margin: 0;
  color: var(--muted);
  font-weight: 600;
}

.parts {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 12px;
  font-size: 1.5rem;
  .wide {
    flex-basis: 100%;
    justify-content: center;
    padding: 0.5em 1em;
  }
}

.answer {
  align-self: stretch;
  font-size: 0.95rem;
}

.earlier {
  align-self: stretch;
  max-height: 22vh;
  margin: 0;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  .button {
    margin: 0;
    font-size: 1.1rem;
  }
}

@media (max-width: 600px) {
  .parts {
    font-size: 1.15rem;
  }
}
</style>
