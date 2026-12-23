<template>
  <ol class="info-thread" v-if="entries.length" ref="list">
    <li
      v-for="(entry, index) in entries"
      :key="index"
      :class="{ own: entry.from === own }"
    >
      <small>{{ entry.from === own ? $t("You") : nameOf(entry) }}</small>
      <div class="parts">
        <InfoItem v-for="(item, i) in entry.items" :key="i" :item="item" />
      </div>
    </li>
  </ol>
</template>

<script>
import InfoItem from "./InfoItem.vue";

/** The information the Storyteller and a player sent each other. */
export default {
  components: { InfoItem },
  props: {
    entries: { type: Array, default: () => [] }, // { from, items, at }
    own: { type: String, default: "host" }, // "host" or "player"
    name: { type: String, default: "" }, // of the player
  },
  watch: {
    entries() {
      this.scrollDown();
    },
  },
  mounted() {
    this.scrollDown();
  },
  methods: {
    nameOf({ from }) {
      return from === "host"
        ? this.$t("Storyteller")
        : this.name || this.$t("Player");
    },
    scrollDown() {
      this.$nextTick(() => {
        const { list } = this.$refs;
        if (list) list.scrollTop = list.scrollHeight;
      });
    },
  },
};
</script>

<style scoped lang="scss">
.info-thread {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 26vh;
  overflow-y: auto;
  margin: 0 0 12px;
  padding: 0 2px;
  list-style: none;
}

li {
  align-self: flex-start;
  max-width: 90%;
  padding: 6px 10px 8px;
  border-radius: 10px 10px 10px 2px;
  background: var(--raised);
  &.own {
    align-self: flex-end;
    border-radius: 10px 10px 2px 10px;
    background: #2f4d40;
  }
  small {
    display: block;
    margin-bottom: 4px;
    color: var(--muted);
    font-size: 0.75rem;
  }
}

.parts {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 0.85rem;
}
</style>
