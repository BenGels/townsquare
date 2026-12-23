<template>
  <!-- the end of the game, over everything else -->
  <transition name="outcome">
    <div
      id="outcome"
      v-if="outcome"
      :key="outcome.id"
      :class="outcome.team"
      role="status"
      @click="close"
    >
      <template v-if="outcome.team === 'good'">
        <div class="rays"></div>
        <div class="rays slow"></div>
        <div class="sun"></div>
      </template>
      <template v-else>
        <div class="smoke"></div>
        <div class="smoke other"></div>
        <svg class="blood" viewBox="0 0 1200 300" preserveAspectRatio="none">
          <path
            v-for="(drip, index) in drips"
            :key="index"
            :d="drip.path"
            :style="{ animationDelay: drip.delay }"
          />
        </svg>
      </template>
      <i
        v-for="(spark, index) in sparks"
        :key="'spark' + index"
        class="spark"
        :style="spark"
      ></i>
      <div class="words">
        <div class="emblem"></div>
        <h1>{{ $t(isGood ? "Good has won" : "Evil has won") }}</h1>
        <p>
          {{
            $t(
              isGood
                ? "The Demon is defeated, the sun rises over the town."
                : "The town has fallen, the night will never end.",
            )
          }}
        </p>
      </div>
    </div>
  </transition>
</template>

<script>
import { mapState } from "vuex";
import playFanfare from "../fanfare.js";

const DURATION = 10000;
const between = (min, max) => min + Math.random() * (max - min);

export default {
  data() {
    return { sparks: [], drips: [] };
  },
  computed: {
    ...mapState({ outcome: ({ session }) => session.outcome }),
    ...mapState(["grimoire"]),
    isGood() {
      return this.outcome.team === "good";
    },
  },
  watch: {
    outcome(outcome) {
      clearTimeout(this.timer);
      if (!outcome) return;
      this.sparks = Array.from({ length: 46 }, () => ({
        left: between(0, 100) + "%",
        width: between(3, 9) + "px",
        "--drift": between(-90, 90) + "px",
        animationDuration: between(3.5, 8) + "s",
        animationDelay: between(-6, 1.5) + "s",
      }));
      this.drips = Array.from({ length: 24 }, (x, index) => {
        const left = index * 50;
        const end = between(50, 285);
        return {
          delay: between(0, 1.4) + "s",
          path: `M${left - 8} -5 H${left + 58} C${left + 40} 14 ${
            left + 36
          } 24 ${left + 35} ${end - 14} A10 14 0 0 1 ${left + 15} ${
            end - 14
          } C${left + 14} 24 ${left + 10} 14 ${left - 8} -5Z`,
        };
      });
      if (!this.grimoire.isMuted) playFanfare(outcome.team);
      this.timer = setTimeout(this.close, DURATION);
    },
  },
  mounted() {
    window.addEventListener("keyup", this.keyup);
  },
  beforeUnmount() {
    clearTimeout(this.timer);
    window.removeEventListener("keyup", this.keyup);
  },
  methods: {
    close() {
      this.$store.commit("session/setOutcome", null);
    },
    keyup({ key }) {
      if (key === "Escape" && this.outcome) this.close();
    },
  },
};
</script>

<style lang="scss" scoped>
@import "@fontsource/almendra-sc/index.css";

// without animations everything is in its final place
#outcome {
  position: fixed;
  inset: 0;
  z-index: 200;
  display: grid;
  place-items: center;
  overflow: hidden;
  cursor: pointer;
}
.outcome-enter-active {
  transition: opacity 0.7s;
}
.outcome-leave-active {
  transition: opacity 1.2s;
}
.outcome-enter-from,
.outcome-leave-to {
  opacity: 0;
}

.words {
  z-index: 3;
  max-width: 94vw;
  text-align: center;
}
h1 {
  font-family: "Almendra SC", serif;
  font-size: clamp(3rem, 11vw, 9rem);
  font-weight: 400;
  line-height: 1;
  word-spacing: 0.15em;
}
p {
  margin: 18px 0 0;
  font-size: clamp(1rem, 2.2vw, 1.5rem);
}
.emblem {
  width: min(34vmin, 300px);
  aspect-ratio: 1;
  margin: 0 auto -2vmin;
  background: center / contain no-repeat;
}
.spark {
  position: absolute;
  bottom: -20px;
  z-index: 2;
  aspect-ratio: 1;
  border-radius: 50%;
  animation: rise linear infinite;
}

/* Good: the sun rises */
.good {
  color: #fffaf0;
  background: radial-gradient(
    circle at 50% 42%,
    #ffe9a8,
    #e9b04c 18%,
    #4b7fc4 48%,
    #12264f 88%
  );
  .rays {
    position: absolute;
    left: 50%;
    top: 42%;
    width: 220vmax;
    height: 220vmax;
    margin: -110vmax 0 0 -110vmax;
    background: repeating-conic-gradient(
      rgba(255, 240, 190, 0.38) 0deg 6deg,
      transparent 11deg 19deg,
      rgba(255, 240, 190, 0.38) 24deg
    );
    -webkit-mask: radial-gradient(circle, #000 5%, transparent 48%);
    mask: radial-gradient(circle, #000 5%, transparent 48%);
    animation: turn 70s linear infinite;
    &.slow {
      opacity: 0.6;
      animation: turn 110s linear infinite reverse;
    }
  }
  .sun {
    position: absolute;
    left: 50%;
    top: 42%;
    width: 90vmin;
    height: 90vmin;
    margin: -45vmin 0 0 -45vmin;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      #fffdf2 8%,
      rgba(255, 232, 160, 0.85) 30%,
      transparent 68%
    );
    animation: sunrise 2.4s cubic-bezier(0.2, 0.8, 0.3, 1) backwards;
  }
  .emblem {
    background-image: url("../assets/icons/angel.png");
    filter: drop-shadow(0 0 22px #fff);
    animation: descend 1.6s 0.3s ease-out backwards;
  }
  h1 {
    color: #fff8e0;
    text-shadow:
      0 2px 0 #a8742a,
      0 4px 14px rgba(70, 40, 0, 0.75),
      0 0 60px #ffd977;
    animation: unfold 1.6s 0.7s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
  }
  p {
    text-shadow: 0 1px 8px #0c1c3f;
    animation: appear 1.2s 1.8s backwards;
  }
  .spark {
    background: #fff3c4;
    box-shadow: 0 0 10px 3px rgba(255, 224, 130, 0.8);
  }
}

/* Evil: blood, smoke and embers */
.evil {
  color: #f6dcd8;
  background: radial-gradient(circle at 50% 45%, #6d0d0d, #250404 45%, #050101);
  .words {
    animation: quake 0.55s 0.75s linear;
  }
  .smoke {
    position: absolute;
    inset: -30%;
    background:
      radial-gradient(circle at 25% 70%, rgba(150, 20, 20, 0.5), transparent 32%),
      radial-gradient(circle at 70% 60%, rgba(10, 0, 0, 0.9), transparent 36%),
      radial-gradient(circle at 50% 90%, rgba(200, 50, 20, 0.45), transparent 34%);
    filter: blur(30px);
    animation: drift 11s ease-in-out infinite alternate;
    &.other {
      transform: scaleX(-1);
      animation: drift 15s ease-in-out infinite alternate-reverse;
    }
  }
  .blood {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 1;
    width: 100%;
    height: 38vh;
    path {
      fill: #8a0a0a;
      transform-origin: 0 0;
      animation: bleed 3.6s cubic-bezier(0.3, 0.1, 0.3, 1) backwards;
    }
  }
  .emblem {
    background-image: url("../assets/icons/imp.png");
    filter: drop-shadow(0 0 26px #ff2a1a) brightness(1.15);
    animation:
      loom 1s 0.15s cubic-bezier(0.5, 0, 0.9, 0.5) backwards,
      glow 2.2s 1.3s ease-in-out infinite alternate;
  }
  h1 {
    color: #ff5a4a;
    text-shadow:
      0 2px 0 #4a0505,
      0 5px 16px #000,
      0 0 50px #d01212;
    animation: slam 0.75s 0.1s cubic-bezier(0.6, 0, 1, 0.6) backwards;
  }
  p {
    text-shadow: 0 1px 8px #000;
    animation: appear 1.4s 1.6s backwards;
  }
  .spark {
    background: #ff8a3c;
    box-shadow: 0 0 9px 2px rgba(255, 80, 20, 0.85);
  }
}

@keyframes turn {
  to {
    transform: rotate(360deg);
  }
}
@keyframes sunrise {
  from {
    transform: translateY(70vh) scale(0.4);
    opacity: 0.3;
  }
}
@keyframes descend {
  from {
    transform: translateY(-30vh);
    opacity: 0;
  }
}
@keyframes unfold {
  from {
    letter-spacing: 0.35em;
    opacity: 0;
    filter: blur(10px);
  }
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}
@keyframes rise {
  0% {
    transform: translate(0, 0);
    opacity: 0;
  }
  12% {
    opacity: 1;
  }
  100% {
    transform: translate(var(--drift), -105vh);
    opacity: 0;
  }
}
@keyframes bleed {
  from {
    transform: scaleY(0);
  }
}
@keyframes drift {
  from {
    translate: -6% 3%;
  }
  to {
    translate: 6% -4%;
  }
}
@keyframes loom {
  from {
    transform: scale(4);
    opacity: 0;
  }
}
@keyframes glow {
  to {
    filter: drop-shadow(0 0 60px #ff2a1a) brightness(1.5);
  }
}
@keyframes slam {
  from {
    transform: scale(3.2);
    opacity: 0;
  }
}
@keyframes quake {
  20% {
    transform: translate(-12px, 7px);
  }
  40% {
    transform: translate(10px, -8px);
  }
  60% {
    transform: translate(-7px, -4px);
  }
  80% {
    transform: translate(5px, 4px);
  }
}

// a calm picture for people who don't want motion
@media (prefers-reduced-motion: reduce) {
  #outcome,
  #outcome * {
    animation: none !important;
  }
  .spark {
    display: none;
  }
}
</style>
<style lang="scss">
#app.static #outcome .spark {
  display: none;
}
</style>
