<template>
  <Modal class="info-modal" v-if="player" @close="close">
    <div class="who" :class="alignment">
      <div class="who-token" v-if="role.id">
        <Token :role="role" :side="tokenSide" />
      </div>
      <div class="who-text">
        <h3>
          <font-awesome-icon icon="scroll" />
          {{
            $t("Info for {name}", { name: player.name || $t("this seat") })
          }}
        </h3>
        <p class="night" v-for="line in nightTexts" :key="line.label">
          <em v-if="line.label">{{ $t(line.label) }}:</em> {{ line.text }}
        </p>
      </div>
    </div>

    <InfoThread :entries="thread" :name="player.name" />

    <InfoComposer
      ref="composer"
      storyteller
      hint="Pick cards, words, players or characters."
      :model-value="items"
      @update:model-value="setItems"
    >
      <div class="to">
        <span class="label">{{ $t("To:") }}</span>
        <span class="chip main">
          <font-awesome-icon icon="user" /> {{ player.name }}
        </span>
        <button
          v-for="other in extraPlayers"
          :key="other.id"
          type="button"
          class="chip extra"
          :title="$t('Don\'t send to {name}', { name: other.name })"
          @click="toggleExtra(other.id)"
        >
          <font-awesome-icon icon="user" /> {{ other.name }}
          <font-awesome-icon icon="times" />
        </button>
        <button
          v-if="otherPlayers.length"
          type="button"
          class="chip add"
          :class="{ active: adding }"
          :title="$t('Send the same information to more players')"
          @click="adding = !adding"
        >
          <font-awesome-icon icon="plus-circle" /> {{ $t("More players") }}
        </button>
      </div>
      <ul class="others" v-if="adding && otherPlayers.length">
        <li v-for="other in otherPlayers" :key="other.id">
          <button
            type="button"
            :class="{ picked: extra.includes(other.id) }"
            @click="toggleExtra(other.id)"
          >
            <font-awesome-icon
              :icon="extra.includes(other.id) ? 'check' : 'user'"
            />
            {{ other.name }}
          </button>
        </li>
      </ul>
      <div class="send">
        <span class="status" v-if="sent">
          <template v-if="sent.answered">
            <font-awesome-icon icon="reply" /> {{ $t("{name} answered.", { name: player.name }) }}
          </template>
          <template v-else-if="sent.seen">
            <font-awesome-icon icon="eye" /> {{ $t("{name} has seen it.", { name: player.name }) }}
          </template>
          <template v-else>{{ $t("Sent, not seen yet.") }}</template>
        </span>
        <button
          type="button"
          class="button townsfolk"
          :disabled="!items.length || !player.id"
          @click="send"
        >
          <font-awesome-icon icon="paper-plane" /> {{ $t("Send") }}
        </button>
      </div>
    </InfoComposer>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal.vue";
import Token from "../Token.vue";
import InfoComposer from "../InfoComposer.vue";
import InfoThread from "../InfoThread.vue";
import { sideOf, tokenSideOf } from "../../reveal.js";
import { newInfoId } from "../../store/modules/info.js";

/** The Storyteller puts together information for one player and sends it. */
export default {
  components: { Modal, Token, InfoComposer, InfoThread },
  data() {
    return { extra: [], adding: false };
  },
  computed: {
    ...mapState(["info"]),
    ...mapState("players", ["players"]),
    player() {
      const { target } = this.info;
      return target ? this.players.find(({ id }) => id === target) : null;
    },
    /** the Lunatic is shown as such, with an own text for the night */
    role() {
      return this.$store.getters["players/turnRoleOf"](this.player);
    },
    tokenSide() {
      return tokenSideOf({ ...this.player, role: this.role });
    },
    /** good or evil, also if it was changed; travellers may be neutral */
    alignment() {
      return this.player.role.id ? sideOf(this.player) : "";
    },
    /** the night order texts of the player's character, if there are any */
    nightTexts() {
      const { role } = this;
      const first = this.$tRole(role, "firstNightReminder").trim();
      const other = this.$tRole(role, "otherNightReminder").trim();
      // the same text for every night is shown only once, without a label
      if (first && first === other) return [{ label: "", text: first }];
      return [
        { label: "First night", text: first },
        { label: "Other nights", text: other },
      ].filter(({ text }) => text);
    },
    /** everyone else who sits in the game and can get information */
    otherPlayers() {
      return this.players.filter(({ id }) => id && id !== this.info.target);
    },
    /** the other players picked to get the same information */
    extraPlayers() {
      return this.otherPlayers.filter(({ id }) => this.extra.includes(id));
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
      this.extra = [];
      this.adding = false;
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
      const items = this.items;
      // every player gets an own message, so each one can be seen and answered
      const recipients = [to, ...this.extraPlayers.map(({ id }) => id)];
      recipients.forEach((playerId) =>
        this.$store.commit("info/send", {
          to: playerId,
          id: newInfoId(),
          items,
        }),
      );
      this.extra = [];
      this.adding = false;
      this.setItems([]);
      this.$refs.composer.reset();
    },
    toggleExtra(id) {
      this.extra = this.extra.includes(id)
        ? this.extra.filter((other) => other !== id)
        : [...this.extra, id];
    },
    close() {
      this.$store.commit("info/close");
    },
  },
};
</script>

<style scoped lang="scss">
.info-modal :deep(.modal) {
  width: min(760px, 96vw);
  max-height: 90vh;
  overflow-y: auto;
}

@import "../../vars.scss";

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
  :deep(.token) {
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

.to {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 8px 0 4px;
  .label {
    font-weight: bold;
    margin-right: 2px;
  }
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--raised);
  color: var(--text);
  font: inherit;
  font-size: 0.9rem;
  font-weight: 600;
  &.main {
    border-color: var(--accent);
  }
  &.extra,
  &.add {
    cursor: pointer;
    &:hover {
      border-color: var(--accent);
    }
  }
  &.add {
    background: none;
    color: var(--muted);
    &.active {
      color: var(--accent);
      border-color: var(--accent);
    }
  }
}

.others {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 4px 0 6px;
  padding: 8px;
  list-style: none;
  border-radius: 10px;
  background: var(--ground);
  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--raised);
    color: var(--text);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    &:hover {
      border-color: var(--accent);
    }
    &.picked {
      border-color: var(--speaking, #4cd68a);
      color: var(--speaking, #4cd68a);
    }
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
