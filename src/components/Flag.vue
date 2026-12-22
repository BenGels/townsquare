<template>
  <!-- drawn, because Windows has no flags among its emojis -->
  <svg class="flag" viewBox="0 0 60 40" aria-hidden="true">
    <template v-if="language === 'de'">
      <path fill="#000" d="M0 0h60v14H0z" />
      <path fill="#d00" d="M0 13.3h60v14H0z" />
      <path fill="#ffce00" d="M0 26.7h60V40H0z" />
    </template>
    <template v-else>
      <path fill="#012169" d="M0 0h60v40H0z" />
      <path stroke="#fff" stroke-width="8" d="M0 0l60 40M60 0L0 40" />
      <path stroke="#c8102e" stroke-width="3" d="M0 0l60 40M60 0L0 40" />
      <path stroke="#fff" stroke-width="13" d="M30 0v40M0 20h60" />
      <path stroke="#c8102e" stroke-width="8" d="M30 0v40M0 20h60" />
    </template>
  </svg>
</template>

<script>
export default {
  props: { language: { type: String, required: true } },
};
</script>

<style scoped>
.flag {
  flex: none;
  width: 27px;
  height: 18px;
  border-radius: 3px;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.25);
}
</style>
