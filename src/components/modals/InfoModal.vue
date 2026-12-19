<template>
  <Modal class="info-modal" v-if="player" @close="close">
    <div class="who" :class="alignment">
      <div class="who-token" v-if="player.role.id">
        <Token :role="player.role" />
      </div>
      <div class="who-text">
        <h3>
          <font-awesome-icon icon="scroll" />
          Info for {{ player.name || "this seat" }}
        </h3>
        <p class="night" v-for="line in nightTexts" :key="line.label">
          <em v-if="line.label">{{ line.label }}:</em> {{ line.text }}
        </p>
      </div>
    </div>

    <InfoThread :entries="thread" :name="player.name" />

    <InfoComposer
      ref="composer"
      storyteller
      hint="Pick cards, words, players or characters."
      :value="items"
      @input="setItems"
    >
      <div class="send">
        <span class="status" v-if="sent">
          <template v-if="sent.answered">
            <font-awesome-icon icon="reply" /> {{ player.name }} answered.
          </template>
          <template v-else-if="sent.seen">
            <font-awesome-icon icon="eye" /> {{ player.name }} has seen it.
          </template>
          <template v-else>Sent, not seen yet.</template>
        </span>
        <button
          type="button"
          class="button townsfolk"
          :disabled="!items.length || !player.id"
          @click="send"
        >
          <font-awesome-icon icon="paper-plane" /> Send
        </button>
      </div>
    </InfoComposer>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal";
import Token from "../Token";
import InfoComposer from "../InfoComposer";
import InfoThread from "../InfoThread";
import { newInfoId } from "../../store/modules/info";

/** The Storyteller puts together information for one player and sends it. */
export default {
  components: { Modal, Token, InfoComposer, InfoThread },
  computed: {
    ...mapState(["info"]),
    ...mapState("players", ["players"]),
    player() {
      const { target } = this.info;
      return target ? this.players.find(({ id }) => id === target) : null;
    },
    /** good or evil, from the character's team; travellers stay neutral */
    alignment() {
      const team = this.player.role.team;
      if (team === "townsfolk" || team === "outsider") return "good";
      if (team === "minion" || team === "demon") return "evil";
      return "";
    },
    /** the night order texts of the player's character, if there are any */
    nightTexts() {
      const role = this.player.role;
      const first = (role.firstNightReminder || "").trim();
      const other = (role.otherNightReminder || "").trim();
      // the same text for every night is shown only once, without a label
      if (first && first === other) return [{ label: "", text: first }];
      return [
        { label: "First night", text: role.firstNightReminder },
        { label: "Other nights", text: role.otherNightReminder },
      ].filter(({ text }) => text);
    },
    items() {
      return this.info.drafts[this.info.target] || [];
    },
    sent() {
      return this.info.sent[this.info.target];
    },
    thread() {
      return this.info.threads[this.info.target] || [];
    },
  },
  watch: {
    "info.target"() {
      if (this.$refs.composer) this.$refs.composer.reset();
    },
  },
  methods: {
    setItems(items) {
      const playerId = this.info.target;
      this.$store.commit("info/setDraft", { playerId, items });
    },
    send() {
      const to = this.info.target;
      if (!to || !this.items.length) return;
      this.$store.commit("info/send", {
        to,
        id: newInfoId(),
        items: this.items,
      });
      this.setItems([]);
      this.$refs.composer.reset();
    },
    close() {
      this.$store.commit("info/close");
    },
  },
};
</script>

<style scoped lang="scss">
.info-modal ::v-deep .modal {
  width: min(760px, 96vw);
  max-height: 90vh;
  overflow-y: auto;
}

@import "../../vars";

.who {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin: 0 0 12px;
  padding-right: 48px;
}

.who-token {
  flex: 0 0 auto;
  width: 92px;
  height: 92px;
  ::v-deep .token {
    position: relative;
    height: 100%;
    cursor: default;
    pointer-events: none;
  }
}

.who-text {
  flex: 1 1 auto;
  min-width: 0;
}

h3 {
  margin: 0 0 6px;
  text-align: left;
}

.night {
  margin: 0 0 4px;
  line-height: 1.35;
  font-size: 0.95rem;
  em {
    font-style: normal;
    font-weight: bold;
  }
}

.good .night {
  color: $townsfolk;
}

.evil .night {
  color: $demon;
}

@media (max-width: 600px) {
  .who-token {
    width: 64px;
    height: 64px;
  }
  .night {
    font-size: 0.85rem;
  }
}

.send {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  margin: 6px 0 10px;
  .button {
    margin: 0;
  }
  .status {
    color: var(--muted);
  }
}
</style>
