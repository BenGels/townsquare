<template>
  <div class="language" @keyup.esc.stop="isOpen = false">
    <button
      type="button"
      class="current"
      :title="$t('Language')"
      :aria-label="$t('Language')"
      :aria-expanded="String(isOpen)"
      @click="toggle"
    >
      <Flag :language="language" />
    </button>
    <ul v-if="isOpen">
      <li v-for="{ id, name } in languages" :key="id">
        <button
          type="button"
          :lang="id"
          :class="{ active: id === language }"
          @click="choose(id)"
        >
          <Flag :language="id" /> {{ name }}
        </button>
      </li>
    </ul>
  </div>
</template>

<script>
import Flag from "./Flag.vue";
import { LANGUAGES, getLanguage, setLanguage } from "../i18n/index.js";

/** The flag in the bar: everybody picks the language of their own page. */
export default {
  components: { Flag },
  data() {
    return { isOpen: false, languages: LANGUAGES };
  },
  computed: {
    language: getLanguage,
  },
  mounted() {
    document.addEventListener("click", this.clickOutside);
  },
  beforeUnmount() {
    document.removeEventListener("click", this.clickOutside);
  },
  methods: {
    toggle() {
      this.isOpen = !this.isOpen;
      // both lists open in the same corner
      if (this.isOpen) this.$store.commit("toggleMenu", false);
    },
    choose(id) {
      setLanguage(id);
      this.isOpen = false;
    },
    clickOutside({ target }) {
      if (!this.$el.contains(target)) this.isOpen = false;
    },
  },
};
</script>

<style scoped lang="scss">
.language {
  display: flex;
}
button {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 0;
  color: inherit;
  font: inherit;
  background: none;
  cursor: pointer;
}
.current {
  height: 40px;
  padding: 0 4px;
  border-radius: 8px;
  &:hover {
    background: var(--raised);
  }
}
ul {
  position: absolute;
  right: 0;
  top: calc(100% + 10px);
  width: 180px;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: var(--shadow);
  li button {
    width: 100%;
    min-height: 40px;
    padding: 4px 10px;
    border-radius: 7px;
    &:hover {
      background: var(--raised);
    }
    &.active {
      color: var(--accent);
    }
  }
}
</style>
