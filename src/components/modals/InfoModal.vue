<template>
  <Modal class="info-modal" v-if="player" @close="close">
    <h3>
      <font-awesome-icon icon="scroll" />
      Info for {{ player.name || "this seat" }}
    </h3>

    <div class="message">
      <span class="label">Message:</span>
      <div class="parts">
        <button
          v-for="(item, index) in items"
          :key="index"
          type="button"
          class="part"
          title="Remove"
          @click="remove(index)"
        >
          <InfoItem :item="item" />
        </button>
        <em v-if="!items.length">Pick cards, words, players or characters.</em>
      </div>
      <button
        type="button"
        class="clear"
        title="Remove everything"
        :disabled="!items.length"
        @click="setItems([])"
      >
        <font-awesome-icon icon="trash-alt" />
      </button>
    </div>

    <div class="send">
      <span class="status" v-if="sent">
        <template v-if="sent.seen">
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

    <div class="words">
      <button
        v-for="word in words"
        :key="word.id"
        type="button"
        @click="add({ type: 'word', id: word.id })"
      >
        <span v-if="word.number !== undefined" class="number">{{
          word.number
        }}</span>
        <font-awesome-icon v-else :icon="word.icon" />
        <small>{{ word.text }}</small>
      </button>
    </div>

    <div class="words">
      <button
        type="button"
        :class="{ active: picker === 'player' }"
        @click="toggle('player')"
      >
        <font-awesome-icon icon="user" /><small>Player</small>
      </button>
      <button
        type="button"
        :class="{ active: picker === 'role' }"
        @click="toggle('role')"
      >
        <font-awesome-icon icon="theater-masks" /><small>Character</small>
      </button>
      <button
        type="button"
        :disabled="!bluffs.length"
        title="The Demon bluffs in your grimoire"
        @click="addBluffs"
      >
        <font-awesome-icon icon="dragon" /><small>Bluffs</small>
      </button>
      <button
        type="button"
        :class="{ active: picker === 'text' }"
        @click="toggle('text')"
      >
        <font-awesome-icon icon="font" /><small>Custom</small>
      </button>
    </div>

    <ul class="pick players" v-if="picker === 'player'">
      <li v-for="(other, index) in players" :key="index">
        <button
          type="button"
          @click="add({ type: 'player', id: other.id, name: nameOf(other) })"
        >
          {{ nameOf(other) }}
        </button>
      </li>
    </ul>
    <ul class="pick roles" v-else-if="picker === 'role'">
      <li v-for="role in pickableRoles" :key="role.id">
        <button
          type="button"
          :title="role.ability"
          @click="addRole(role)"
          :class="role.team"
        >
          <InfoItem :item="{ type: 'role', id: role.id, name: role.name }" />
        </button>
      </li>
    </ul>
    <form
      class="pick text"
      v-else-if="picker === 'text'"
      @submit.prevent="addText"
    >
      <input
        ref="text"
        v-model="text"
        maxlength="200"
        placeholder="Your own words"
      />
      <button type="submit" class="button" :disabled="!text.trim()">Add</button>
    </form>

    <div class="cards">
      <button
        v-for="card in cards"
        :key="card.id"
        type="button"
        :class="['card', card.color]"
        @click="addCard(card)"
      >
        {{ card.text }}
      </button>
    </div>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal";
import InfoItem from "../InfoItem";
import { CARDS, WORDS, newInfoId } from "../../store/modules/info";

const TEAMS = ["townsfolk", "outsider", "minion", "demon", "traveler"];

/** The Storyteller puts together information for one player and sends it. */
export default {
  components: { Modal, InfoItem },
  data() {
    return { cards: CARDS, words: WORDS, picker: "", text: "" };
  },
  computed: {
    ...mapState(["info", "roles", "otherTravelers", "fabled"]),
    ...mapState("players", ["players", "bluffs"]),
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
    // the characters of the script, then travellers and fabled in play
    pickableRoles() {
      const inPlay = this.players.map(({ role }) => role.id);
      const extra = [...this.otherTravelers.values()].filter(({ id }) =>
        inPlay.includes(id),
      );
      const fabled = this.$store.state.players.fabled;
      const byTeam = (a, b) => TEAMS.indexOf(a.team) - TEAMS.indexOf(b.team);
      return [...this.roles.values(), ...extra]
        .filter(({ team }) => TEAMS.includes(team))
        .sort(byTeam)
        .concat(fabled);
    },
  },
  watch: {
    "info.target"() {
      this.picker = "";
      this.text = "";
    },
  },
  methods: {
    nameOf(player) {
      return player.name || `Seat ${this.players.indexOf(player) + 1}`;
    },
    setItems(items) {
      const playerId = this.info.target;
      this.$store.commit("info/setDraft", { playerId, items });
    },
    add(item) {
      if (this.items.length >= 20) return;
      this.setItems([...this.items, item]);
    },
    remove(index) {
      this.setItems(this.items.filter((item, i) => i !== index));
    },
    addRole({ id, name, team }) {
      this.add({ type: "role", id, name, team });
    },
    // some cards come with the players or characters they are about
    addCard({ id }) {
      this.add({ type: "card", id });
      const team = { demon: "demon", minions: "minion" }[id];
      if (id === "notinplay") {
        this.addBluffs();
      } else if (team) {
        this.players
          .filter(({ role }) => role.team === team)
          .forEach((other) =>
            this.add({
              type: "player",
              id: other.id,
              name: this.nameOf(other),
            }),
          );
      }
    },
    addBluffs() {
      this.bluffs.filter(({ id }) => id).forEach(this.addRole);
    },
    addText() {
      const text = this.text.trim();
      if (!text) return;
      this.add({ type: "text", text });
      this.text = "";
    },
    toggle(picker) {
      this.picker = this.picker === picker ? "" : picker;
      if (this.picker === "text") {
        this.$nextTick(() => this.$refs.text && this.$refs.text.focus());
      }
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
      this.picker = "";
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

button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}

.message {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--ground);
  .label {
    padding-top: 6px;
    font-weight: 600;
  }
  .parts {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    min-height: 34px;
    em {
      padding-top: 6px;
      color: var(--muted);
    }
  }
  .part {
    padding: 0;
    border: none;
    background: none;
    &:hover {
      text-decoration: line-through;
      opacity: 0.75;
    }
  }
  .clear {
    padding: 6px 8px;
    border: none;
    background: none;
    color: var(--muted);
    &:hover:not(:disabled) {
      color: var(--danger);
    }
    &:disabled {
      opacity: 0.4;
      cursor: default;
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

.words {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  margin-bottom: 8px;
  button {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 58px;
    padding: 6px 4px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: none;
    font-size: 1.3rem;
    &:hover:not(:disabled),
    &.active {
      border-color: var(--accent);
      background: var(--raised);
    }
    &:disabled {
      opacity: 0.4;
      cursor: default;
    }
  }
  small {
    font-size: 0.75rem;
    color: var(--muted);
  }
  .number {
    display: grid;
    place-items: center;
    width: 1.25em;
    height: 1.25em;
    border-radius: 5px;
    background: var(--card);
    color: var(--on-accent);
    font-size: 1rem;
    font-weight: 700;
  }
}

.pick {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  max-height: 32vh;
  overflow-y: auto;
  margin: 0 0 10px;
  padding: 8px;
  list-style: none;
  border-radius: 10px;
  background: var(--ground);
  button {
    padding: 0;
    border: none;
    background: none;
    &:hover ::v-deep .info-item {
      border-color: var(--accent);
    }
  }
  &.players button {
    padding: 6px 12px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--raised);
    font-weight: 600;
    &:hover {
      border-color: var(--accent);
    }
  }
  &.text {
    align-items: center;
    input {
      flex: 1;
      min-width: 0;
      padding: 8px 10px;
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--surface);
      color: var(--text);
      font: inherit;
    }
    .button {
      margin: 0;
    }
  }
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(80px, 1fr));
  gap: 8px;
  .card {
    min-height: 96px;
    padding: 8px 3px;
    border: 2px solid rgba(255, 255, 255, 0.75);
    min-width: 0;
    border-radius: 10px;
    color: #fff;
    font-size: 0.74rem;
    font-weight: 700;
    line-height: 1.25;
    overflow-wrap: break-word;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
    transition: transform 120ms;
    &:hover {
      transform: translateY(-3px);
      border-color: var(--accent);
    }
    &.brown {
      background: linear-gradient(160deg, #a35a37, #6e3820);
    }
    &.blue {
      background: linear-gradient(160deg, #3a86cc, #22588e);
    }
    &.red {
      background: linear-gradient(160deg, #cc3048, #8c1a2d);
    }
    &.purple {
      background: linear-gradient(160deg, #9c48a8, #66296f);
    }
    &.green {
      background: linear-gradient(160deg, #3aa356, #226b34);
    }
  }
}

@media (max-width: 600px) {
  .cards {
    grid-template-columns: repeat(4, 1fr);
    .card {
      min-height: 70px;
      padding: 6px 2px;
      font-size: 0.58rem;
    }
  }
  .words button {
    min-width: 48px;
  }
}
</style>
