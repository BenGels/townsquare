<template>
  <Modal class="info-modal" v-if="player" @close="close">
    <h3>
      <font-awesome-icon icon="scroll" />
      Info for {{ player.name || "this seat" }}
    </h3>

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
import InfoComposer from "../InfoComposer";
import InfoThread from "../InfoThread";
import { newInfoId } from "../../store/modules/info";

/** The Storyteller puts together information for one player and sends it. */
export default {
  components: { Modal, InfoComposer, InfoThread },
  computed: {
    ...mapState(["info"]),
    ...mapState("players", ["players"]),
    player() {
      const { target } = this.info;
      return target ? this.players.find(({ id }) => id === target) : null;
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

h3 {
  margin: 0 0 12px;
  padding: 0 56px;
  text-align: center;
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
