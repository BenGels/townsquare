<template>
  <div class="info-composer">
    <div class="message">
      <span class="label">{{ $t(label) }}</span>
      <div class="parts">
        <button
          v-for="(item, index) in items"
          :key="index"
          type="button"
          class="part"
          :title="$t('Remove')"
          @click="remove(index)"
        >
          <InfoItem :item="item" />
        </button>
        <em v-if="!items.length">{{ $t(hint) }}</em>
      </div>
      <button
        type="button"
        class="clear"
        :title="$t('Remove everything')"
        :disabled="!items.length"
        @click="setItems([])"
      >
        <font-awesome-icon icon="trash-alt" />
      </button>
    </div>

    <slot></slot>

    <div class="words">
      <button
        v-for="word in shownWords"
        :key="word.id"
        type="button"
        @click="add({ type: 'word', id: word.id })"
      >
        <span v-if="word.number !== undefined" class="number">{{
          word.number
        }}</span>
        <font-awesome-icon v-else :icon="word.icon" />
        <small>{{ $t(word.text) }}</small>
      </button>
    </div>

    <div class="words">
      <button
        type="button"
        :class="{ active: picker === 'player' }"
        @click="toggle('player')"
      >
        <font-awesome-icon icon="user" /><small>{{ $t("Player") }}</small>
      </button>
      <button
        type="button"
        :class="{ active: picker === 'role' }"
        @click="toggle('role')"
      >
        <font-awesome-icon icon="theater-masks" /><small>{{ $t("Character") }}</small>
      </button>
      <button
        v-if="storyteller"
        type="button"
        :disabled="!bluffs.length"
        :title="$t('The Demon bluffs in your grimoire')"
        @click="addBluffs"
      >
        <font-awesome-icon icon="dragon" /><small>{{ $t("Bluffs") }}</small>
      </button>
      <button
        type="button"
        :class="{ active: picker === 'text' }"
        @click="toggle('text')"
      >
        <font-awesome-icon icon="font" /><small>{{ $t("Custom") }}</small>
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
          :title="$tRole(role, 'ability')"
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
        :placeholder="$t('Your own words')"
      />
      <button type="submit" class="button" :disabled="!text.trim()">{{ $t("Add") }}</button>
    </form>

    <div class="cards" v-if="storyteller">
      <button
        v-for="card in cards"
        :key="card.id"
        type="button"
        :class="['card', card.color]"
        @click="addCard(card)"
      >
        {{ $t(card.text) }}
      </button>
    </div>
  </div>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import InfoItem from "./InfoItem.vue";
import { CARDS, WORDS } from "../store/modules/info.js";

const TEAMS = ["townsfolk", "outsider", "minion", "demon", "traveler"];

/**
 * Puts together a message from cards, words, players, characters and own
 * words. The Storyteller also has the cards and the Demon bluffs.
 */
export default {
  components: { InfoItem },
  emits: ["update:modelValue"],
  props: {
    modelValue: { type: Array, default: () => [] }, // the parts of the message
    storyteller: { type: Boolean, default: false },
    label: { type: String, default: "Message:" },
    hint: { type: String, default: "" },
  },
  data() {
    return { cards: CARDS, picker: "", text: "" };
  },
  computed: {
    ...mapState(["roles", "otherTravelers"]),
    ...mapState("players", ["players", "bluffs"]),
    ...mapGetters("players", ["turnRoleOf"]),
    items() {
      return this.modelValue;
    },
    // "Got it" is only an answer of the Storyteller, players close instead
    shownWords() {
      return WORDS.filter(({ id }) => this.storyteller || id !== "gotit");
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
  methods: {
    reset() {
      this.picker = "";
      this.text = "";
    },
    nameOf(player) {
      return (
        player.name ||
        this.$t("Seat {number}", { number: this.players.indexOf(player) + 1 })
      );
    },
    setItems(items) {
      this.$emit("update:modelValue", items);
    },
    add(item) {
      // several parts may be added at once, so the latest value is kept here
      const items = this.pending || this.items;
      if (items.length >= 20) return;
      this.pending = [...items, item];
      this.setItems(this.pending);
      this.$nextTick(() => (this.pending = null));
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
          .filter((player) => this.turnRoleOf(player).team === team)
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
  },
};
</script>

<style scoped lang="scss">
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
    &:hover :deep(.info-item) {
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
