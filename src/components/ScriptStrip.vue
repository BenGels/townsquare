<template>
  <!-- all characters of the script in one row, next to the Storyteller -->
  <div id="script" v-if="characters.length">
    <ul
      ref="list"
      @pointerdown="point"
      @pointermove="point"
      @pointerleave="leave"
    >
      <li
        v-for="(role, index) in characters"
        :key="role.id"
        :class="{
          active: index === shown,
          next: index && role.team !== characters[index - 1].team,
        }"
        role="img"
        :aria-label="$tRole(role) + ': ' + $tRole(role, 'ability')"
      >
        <span :style="iconOf(role)"></span>
      </li>
    </ul>
    <div
      v-if="characters[shown]"
      class="ability"
      :class="characters[shown].team"
      :style="{ left: left + 'px' }"
    >
      <strong>{{ $tRole(characters[shown]) }}</strong>
      {{ $tRole(characters[shown], "ability") }}
    </div>
  </div>
</template>

<script>
import { mapState } from "vuex";
import sheet from "./modals/sheet";

const WIDTH = 280; // of the text, as in the styles

export default {
  mixins: [sheet],
  data() {
    return { shown: -1, left: 0 };
  },
  computed: {
    ...mapState(["roles"]),
    characters() {
      return [...this.roles.values()].filter(({ team }) => team !== "traveler");
    },
  },
  watch: {
    characters() {
      this.shown = -1;
    },
  },
  mounted() {
    document.addEventListener("pointerdown", this.closeOutside);
  },
  beforeDestroy() {
    document.removeEventListener("pointerdown", this.closeOutside);
  },
  methods: {
    /**
     * Show the character closest to the mouse or finger. The icons are small
     * on a phone, there a finger can also slide along the row.
     */
    point({ type, pointerType, clientX }) {
      const isTap = type === "pointerdown";
      if (pointerType === "mouse" && isTap) return;
      const boxes = [...this.$refs.list.children].map((icon) =>
        icon.getBoundingClientRect(),
      );
      const distance = ({ left, right }) =>
        Math.abs((left + right) / 2 - clientX);
      const index = boxes.reduce(
        (best, box, i) => (distance(box) < distance(boxes[best]) ? i : best),
        0,
      );
      // a second tap closes it
      if (isTap && index === this.shown) return this.leave({});
      this.shown = index;
      // below the icon, but never outside of the Town Square
      const stage = this.$el.parentElement.getBoundingClientRect();
      const width = Math.min(WIDTH, stage.width - 16);
      const middle = (boxes[index].left + boxes[index].right) / 2;
      const left = Math.min(
        Math.max(middle - width / 2, stage.left + 8),
        stage.right - width - 8,
      );
      this.left = left - this.$el.getBoundingClientRect().left;
    },
    // a finger always leaves, the text stays until the next tap
    leave({ pointerType }) {
      if (!pointerType || pointerType === "mouse") this.shown = -1;
    },
    closeOutside({ target }) {
      if (this.shown >= 0 && !this.$el.contains?.(target)) this.shown = -1;
    },
  },
};
</script>

<style lang="scss" scoped>
@import "../vars.scss";

// --strip is the size of an icon, see App.vue
#script {
  position: absolute;
  top: 0;
  left: calc(var(--camera) + 22px);
  right: 8px;
  z-index: 56; // the text is above the panel of a vote
  pointer-events: none;
}
ul {
  display: flex;
  justify-content: center;
  width: fit-content;
  margin: 0 auto;
  padding: 4px 0 6px;
  pointer-events: auto;
  touch-action: none; // sliding along the row doesn't move the page
  cursor: help;
}
li {
  flex: none;
  width: var(--strip);
  height: var(--strip);
  transition: transform 100ms;
  &.next {
    margin-left: 6px;
  }
  &.active {
    z-index: 1;
    transform: scale(1.35);
  }
  span {
    position: absolute;
    inset: 0;
    background: center / 130% no-repeat;
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.7));
  }
}
// tiny icons: more room for the finger, and a magnifier
@media (max-width: 600px) {
  ul {
    padding: 7px 0 20px;
  }
  li.active {
    transform: translateY(9px) scale(2.6);
  }
}
.ability {
  position: absolute;
  top: calc(100% + 2px);
  width: min(280px, 100vw - 16px);
  padding: 8px 12px;
  font-size: 0.9rem;
  line-height: 1.35;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: var(--shadow);
  strong {
    display: block;
  }
  @each $team,
    $color
      in (
        townsfolk: $townsfolk,
        outsider: $outsider,
        minion: $minion,
        demon: $demon
      )
  {
    &.#{$team} strong {
      color: $color;
    }
  }
}
</style>
