<template>
  <video
    autoplay
    playsinline
    :muted.prop="muted"
    :srcObject.prop="stream"
    @loadedmetadata="sendRatio"
    @resize="sendRatio"
  />
</template>

<script>
export default {
  emits: ["ratio"],
  props: {
    stream: { required: true },
    muted: Boolean,
  },
  methods: {
    // also changes while playing, e.g. when somebody rotates their phone
    sendRatio({ target: { videoWidth, videoHeight } }) {
      if (videoWidth && videoHeight) {
        this.$emit("ratio", videoWidth / videoHeight);
      }
    },
  },
};
</script>
