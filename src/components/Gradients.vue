<template>
  <!-- SVG Gradients -->
  <div id="gradients">
    <!-- turn the blue and red of the icons into one of them, white stays -->
    <svg width="0" height="0">
      <filter id="to-evil" color-interpolation-filters="sRGB">
        <feColorMatrix
          values="1 0.35 0.55 0 0  1 0 1 0 -1  1 0 1 0 -1  0 0 0 1 0"
        />
      </filter>
      <filter id="to-good" color-interpolation-filters="sRGB">
        <feColorMatrix
          values="1 0 1 0 -1  0.35 1 0 0 0  1 0 1 0 0  0 0 0 1 0"
        />
      </filter>
    </svg>
    <svg
      width="0"
      height="0"
      v-for="(gradient, index) in gradients"
      :key="index"
    >
      <linearGradient :id="gradient[0]" x1="50%" y1="100%" x2="50%" y2="0%">
        <stop
          offset="0%"
          :style="{ 'stop-color': gradient[2], 'stop-opacity': 1 }"
        ></stop>
        <stop
          offset="100%"
          :style="{ 'stop-color': gradient[1], 'stop-opacity': 1 }"
        ></stop>
      </linearGradient>
    </svg>
  </div>
</template>

<script>
export default {
  data() {
    return {
      gradients: [
        ["demon", "#f0645f", "#c9443f"],
        ["townsfolk", "#5b9dff", "#3a78d6"],
        ["default", "#3b5566", "#22394a"]
      ]
    };
  }
};
</script>

<style lang="scss" scoped>
svg {
  position: absolute;
  z-index: -1;
}
</style>
