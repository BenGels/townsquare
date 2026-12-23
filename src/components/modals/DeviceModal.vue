<template>
  <Modal v-if="modals.devices" class="devices" @close="close">
    <h3>{{ $t("Camera & Microphone") }}</h3>
    <div class="settings" @keyup.stop="">
      <label>
        {{ $t("Microphone") }}
        <select :value="voice.audioDevice" @change="select('audio', $event)">
          <option value="">{{ $t("Default") }}</option>
          <option v-for="d in microphones" :key="d.deviceId" :value="d.deviceId">
            {{ d.label || $t("Microphone") }}
          </option>
        </select>
      </label>
      <input
        class="gate"
        :class="{ silent: level < voice.gate }"
        type="range"
        min="0"
        max="100"
        :value="voice.gate"
        :style="{ '--level': level + '%' }"
        :aria-label="$t('Filter quiet sounds')"
        :title="$t('Filter quiet sounds')"
        @input="setGate($event.target.value)"
      />
      <p class="error" v-if="errors.audio" role="alert">{{
        $tMessage(errors.audio)
      }}</p>
      <template v-else>
        <p>{{ $t("Say something, the bar should move.") }}</p>
        <p>
          {{
            $t(
              voice.gate
                ? "Others only hear you while the bar is green. Move the mark so that breathing and typing stay left of it."
                : "The filter is off, others hear every sound.",
            )
          }}
          <a
            v-if="voice.gate !== DEFAULT_GATE"
            href="#"
            @click.prevent="setGate(DEFAULT_GATE)"
            >{{ $t("Reset the filter") }}</a
          >
        </p>
      </template>

      <label>
        {{ $t("Camera") }}
        <select :value="voice.videoDevice" @change="select('video', $event)">
          <option value="">{{ $t("Default") }}</option>
          <option v-for="d in cameras" :key="d.deviceId" :value="d.deviceId">
            {{ d.label || $t("Camera") }}
          </option>
        </select>
      </label>
      <p class="error" v-if="errors.video" role="alert">{{
        $tMessage(errors.video)
      }}</p>
      <VoiceStream v-if="preview" :stream="preview" muted class="preview" />
      <p>{{ $t("Only you can see this preview.") }}</p>
    </div>
    <div class="button townsfolk" @click="close">{{ $t("Done") }}</div>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal.vue";
import VoiceStream from "../VoiceStream.vue";
import { DEFAULT_GATE, positionOf } from "../../store/gate.js";
import { describeMediaError, openDevice } from "../../store/voiceClient.js";

// a click on the keyboard is short, so the loudest part of the time between
// two updates counts
const PART = 1024;

export default {
  components: { Modal, VoiceStream },
  computed: {
    ...mapState(["modals", "voice"]),
    microphones() {
      return this.devices.filter(d => d.kind === "audioinput" && d.deviceId);
    },
    cameras() {
      return this.devices.filter(d => d.kind === "videoinput" && d.deviceId);
    }
  },
  data() {
    return {
      DEFAULT_GATE,
      devices: [],
      preview: null,
      level: 0,
      errors: { audio: "", video: "" }
    };
  },
  watch: {
    "modals.devices"(isOpen) {
      if (isOpen) this.start();
      else this.stop();
    }
  },
  created() {
    this.tracks = {};
    this.requests = { audio: 0, video: 0 };
  },
  beforeUnmount() {
    this.stop();
  },
  methods: {
    close() {
      this.$store.commit("toggleModal", "devices");
    },
    async start() {
      // one after the other, so that the browser shows one question at a time
      await this.open("audio");
      if (this.modals.devices) await this.open("video");
    },
    stop() {
      this.closeTrack("audio");
      this.closeTrack("video");
    },
    closeTrack(kind) {
      this.requests[kind]++; // ignore requests that are still open
      if (this.tracks[kind]) this.tracks[kind].stop();
      this.tracks[kind] = null;
      if (kind === "video") {
        this.preview = null;
      } else {
        clearInterval(this.meter);
        if (this.audioContext) this.audioContext.close();
        this.audioContext = null;
        this.level = 0;
      }
    },
    async open(kind) {
      this.closeTrack(kind);
      const request = this.requests[kind];
      this.errors[kind] = "";
      try {
        const stream = await openDevice(kind, this.voice[kind + "Device"]);
        if (request !== this.requests[kind]) {
          return stream.getTracks().forEach(track => track.stop());
        }
        this.tracks[kind] = stream.getTracks()[0];
        if (kind === "video") this.preview = stream;
        else this.showLevel(stream);
      } catch (err) {
        if (request === this.requests[kind]) {
          this.errors[kind] = describeMediaError(kind, err);
        }
      }
      // device names are only available after access was granted
      if (navigator.mediaDevices) {
        this.devices = await navigator.mediaDevices.enumerateDevices();
      }
    },
    showLevel(stream) {
      this.audioContext = new AudioContext();
      const analyser = this.audioContext.createAnalyser();
      this.audioContext.createMediaStreamSource(stream).connect(analyser);
      analyser.fftSize = 4 * PART;
      const samples = new Float32Array(analyser.fftSize);
      this.meter = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let loudest = 0;
        for (let i = 0; i < samples.length; i += PART) {
          const part = samples.subarray(i, i + PART);
          const sum = part.reduce((total, value) => total + value * value, 0);
          loudest = Math.max(loudest, Math.sqrt(sum / PART));
        }
        this.level = positionOf(loudest);
      }, 80);
    },
    setGate(position) {
      this.$store.commit("voice/command", {
        action: "setGate",
        position: Number(position),
      });
    },
    select(kind, { target }) {
      this.$store.commit("voice/command", {
        action: "setDevice",
        kind,
        id: target.value
      });
      this.open(kind);
    }
  }
};
</script>

<style lang="scss" scoped>
@import "../../vars.scss";

h3 {
  margin: 0 70px 10px;
}
.settings {
  width: 380px;
  max-width: 100%;
}
label {
  display: block;
}
select {
  display: block;
  width: 100%;
  font: inherit;
  color: var(--text);
  background: var(--ground);
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 5px;
}
p {
  margin: 4px 0 10px;
  font-size: 80%;
}
.error {
  color: #ff9c9c;
}
p a {
  color: var(--accent);
}
// the level of the microphone with the mark of the filter on top
.gate {
  --bar: #3ecf5a;
  display: block;
  width: 100%;
  height: 28px;
  margin: 8px 0 0;
  appearance: none;
  background: linear-gradient(var(--bar), var(--bar)) left / var(--level) 10px
      no-repeat,
    linear-gradient(var(--raised), var(--raised)) center / 100% 10px no-repeat;
  cursor: pointer;
  &.silent {
    --bar: var(--muted);
  }
  &::-webkit-slider-runnable-track {
    height: 28px;
    background: none;
  }
  &::-moz-range-track {
    height: 28px;
    background: none;
  }
  @mixin mark {
    box-sizing: border-box;
    width: 8px;
    height: 28px;
    border: 1px solid var(--ground);
    border-radius: 4px;
    background: var(--accent);
  }
  &::-webkit-slider-thumb {
    appearance: none;
    @include mark;
  }
  &::-moz-range-thumb {
    @include mark;
  }
}
.preview {
  display: block;
  width: 240px;
  max-width: 100%;
  margin: 8px auto 0;
  border-radius: 8px;
}
.button {
  text-align: center;
}
</style>
