<template>
  <!-- SVG Gradients -->
  <div id="gradients">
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
