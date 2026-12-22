<template>
  <span v-if="card" class="info-item card" :class="card.color">
    {{ $t(card.text) }}
  </span>
  <span v-else-if="word" class="info-item word">
    <span v-if="word.number !== undefined" class="number">{{
      word.number
    }}</span>
    <font-awesome-icon v-else :icon="word.icon" />
    {{ $t(word.text) }}
  </span>
  <span v-else-if="item.type === 'player'" class="info-item player">
    <font-awesome-icon icon="user" />
    {{ item.name }}
  </span>
  <span v-else-if="item.type === 'role'" class="info-item role" :class="team">
    <span class="icon" :style="{ backgroundImage: `url(${icon})` }"></span>
    {{ $tRole(role) || item.name }}
  </span>
  <span v-else class="info-item text">{{ item.text }}</span>
</template>

<script>
import { mapState } from "vuex";
import { CARDS, WORDS } from "../store/modules/info";

const teamIcon = (team) => {
  const known = ["townsfolk", "outsider", "minion", "demon", "traveler"];
  const icons = {
    townsfolk: "good",
    outsider: "outsider",
    minion: "minion",
    demon: "evil",
    traveler: "custom",
  };
  return require(
    "../assets/icons/" +
      (known.includes(team) ? icons[team] : "custom") +
      ".png",
  );
};

/** One part of a message from the Storyteller. */
export default {
  props: {
    item: { type: Object, required: true },
  },
  computed: {
    ...mapState(["grimoire", "roles", "otherTravelers", "fabled"]),
    card() {
      return this.item.type === "card"
        ? CARDS.find(({ id }) => id === this.item.id)
        : null;
    },
    word() {
      return this.item.type === "word"
        ? WORDS.find(({ id }) => id === this.item.id)
        : null;
    },
    // the character as known here, the message only has its ID and name
    role() {
      const { id } = this.item;
      return (
        this.roles.get(id) ||
        this.otherTravelers.get(id) ||
        this.fabled.get(id) || { id, name: this.item.name }
      );
    },
    team() {
      return this.role.team || this.item.team || "";
    },
    icon() {
      const { role } = this;
      if (role.image && this.grimoire.isImageOptIn) return role.image;
      try {
        return require(
          "../assets/icons/" + (role.imageAlt || role.id) + ".png",
        );
      } catch (e) {
        return teamIcon(this.team);
      }
    },
  },
};
</script>

<style scoped lang="scss">
.info-item {
  display: inline-flex;
  align-items: center;
  gap: 0.4em;
  padding: 0.35em 0.8em;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--raised);
  color: var(--text);
  font-weight: 600;
  line-height: 1.2;
}

.card {
  border: none;
  color: #fff;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  &.brown {
    background: #8a4a2c;
  }
  &.blue {
    background: #2c6fb0;
  }
  &.red {
    background: #b3233a;
  }
  &.purple {
    background: #84398f;
  }
  &.green {
    background: #2f8a45;
  }
}

.word .number {
  display: inline-grid;
  place-items: center;
  width: 1.4em;
  height: 1.4em;
  border-radius: 4px;
  background: var(--card);
  color: var(--on-accent);
}

.player svg {
  color: var(--danger);
}

.role {
  padding-left: 0.3em;
  .icon {
    width: 1.8em;
    height: 1.8em;
    border-radius: 50%;
    background: var(--card) center / 120% no-repeat;
  }
  &.townsfolk,
  &.outsider {
    color: #9fd2ff;
  }
  &.minion,
  &.demon {
    color: #ff9b97;
  }
  &.traveler {
    color: #e1b3ff;
  }
  &.fabled {
    color: var(--accent);
  }
}
</style>
