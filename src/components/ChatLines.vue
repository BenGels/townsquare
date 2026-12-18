<template>
  <svg id="chat-lines" v-if="paths.length" aria-hidden="true">
    <path v-for="{ id, d } in paths" :key="id" :d="d" />
  </svg>
</template>

<script>
import { mapState } from "vuex";

/**
 * Others only see that two neighbours are writing to each other: a dashed,
 * curved line between both seats for a few seconds after every message.
 */
export default {
  data() {
    return { paths: [] };
  },
  computed: {
    ...mapState(["chat"]),
    ...mapState("players", ["players"]),
  },
  watch: {
    "chat.lines"() {
      this.$nextTick(this.draw);
    },
  },
  methods: {
    // the middle and size of a seat's token, relative to the stage
    seatOf(id, stage) {
      const index = this.players.findIndex((player) => player.id === id);
      const seats = document.querySelectorAll(".circle > li");
      const token = seats[index] && seats[index].querySelector(".token");
      if (!token) return null;
      const { left, top, width, height } = token.getBoundingClientRect();
      return {
        x: left + width / 2 - stage.left,
        y: top + height / 2 - stage.top,
        radius: width / 2,
      };
    },
    draw() {
      // also while nothing is drawn, this component is inside of the stage
      const parent = this.$el.parentNode;
      if (!parent) return;
      const stage = parent.getBoundingClientRect();
      const middle = { x: stage.width / 2, y: stage.height / 2 };
      // a point moved by a distance towards the middle of the circle
      const inwards = (point, distance) => {
        const dx = middle.x - point.x;
        const dy = middle.y - point.y;
        const length = Math.hypot(dx, dy) || 1;
        return {
          x: point.x + (dx / length) * distance,
          y: point.y + (dy / length) * distance,
        };
      };
      this.paths = this.chat.lines
        .map(({ id, from, to }) => {
          const a = this.seatOf(from, stage);
          const b = this.seatOf(to, stage);
          if (!a || !b) return null;
          // Neighbours are close to each other, so the line starts at the inner
          // edge of both tokens and bends towards the middle, past the names.
          const start = inwards(a, a.radius * 1.1);
          const end = inwards(b, b.radius * 1.1);
          const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          const control = inwards(centre, a.radius * 3.2);
          const d = `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`;
          return { id, d };
        })
        .filter(Boolean);
    },
  },
};
</script>

<style scoped lang="scss">
#chat-lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 22; // above the seats, below the chat window
  pointer-events: none;
  overflow: visible;
}
path {
  fill: none;
  stroke: var(--accent);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-dasharray: 1 11;
  opacity: 0.85;
  filter: drop-shadow(0 0 4px rgba(0, 0, 0, 0.8));
  animation: line 3s ease-in-out forwards;
}
@keyframes line {
  0% {
    opacity: 0;
    stroke-dashoffset: 0;
  }
  12%,
  80% {
    opacity: 0.85;
  }
  100% {
    opacity: 0;
    stroke-dashoffset: -60;
  }
}
</style>
