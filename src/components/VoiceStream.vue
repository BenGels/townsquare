<template>
  <video autoplay playsinline :muted.prop="muted" :srcObject.prop="stream" />
</template>

<script>
export default {
  props: {
    stream: { required: true },
    muted: Boolean,
  },
};
</script>
