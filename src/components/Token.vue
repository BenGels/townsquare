<template>
  <div class="token" @click="setRole" :class="[role.id]">
    <span
      class="icon"
      :class="changedSide && 'to-' + changedSide"
      v-if="role.id"
      :style="{
        backgroundImage: `url(${
          role.image && grimoire.isImageOptIn
            ? role.image
            : iconUrl(role.imageAlt || role.id)
        })`
      }"
    ></span>
    <span
      class="leaf-left"
      v-if="role.firstNight || role.firstNightReminder"
    ></span>
    <span
      class="leaf-right"
      v-if="role.otherNight || role.otherNightReminder"
    ></span>
    <span v-if="reminderLeaves" :class="['leaf-top' + reminderLeaves]"></span>
    <span class="leaf-orange" v-if="role.setup"></span>
    <svg viewBox="0 0 150 150" class="name">
      <path
        d="M 13 75 C 13 160, 138 160, 138 75"
        id="curve"
        fill="transparent"
      />
      <text
        width="150"
        x="66.6%"
        text-anchor="middle"
        class="label mozilla"
        :font-size="nameToFontSize($tRole(role))"
      >
        <textPath xlink:href="#curve">
          {{ $tRole(role) }}
        </textPath>
      </text>
    </svg>
    <div class="edition" :class="[`edition-${role.edition}`, role.team]"></div>
    <div
      class="ability"
      :class="{ 'with-rules': rules.length }"
      v-if="role.ability"
    >
      {{ $tRole(role, "ability") }}
      <p v-for="(rule, index) in rules" :key="index">{{ rule }}</p>
    </div>
  </div>
</template>

<script>
import { mapState } from "vuex";
import { iconUrl } from "../images.js";
import { defaultSideOf } from "../reminders.js";

export default {
  name: "Token",
  emits: ["set-role"],
  props: {
    role: {
      type: Object,
      default: () => ({})
    },
    // "good" or "evil", colours the icon if the character is on the other one
    side: { type: String, default: "" },
    // house rules shown together with the ability
    rules: {
      type: Array,
      default: () => []
    }
  },
  computed: {
    changedSide() {
      return this.side === defaultSideOf(this.role) ? "" : this.side;
    },
    reminderLeaves: function() {
      return (
        (this.role.reminders || []).length +
        (this.role.remindersGlobal || []).length
      );
    },
    ...mapState(["grimoire"])
  },
  data() {
    return {};
  },
  methods: {
    iconUrl,
    nameToFontSize: name =>
      name.length > 16 ? "72%" : name.length > 10 ? "90%" : "110%",
    setRole() {
      this.$emit("set-role");
    }
  }
};
</script>

<style scoped lang="scss">
.token {
  border-radius: 50%;
  width: 100%;
  background: radial-gradient(circle, #fbf4e4 35%, var(--card) 75%);
  text-align: center;
  border: 1px solid var(--line);
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 250ms;

  &:hover .name .label {
    stroke: black;
    fill: white;
    @-moz-document url-prefix() {
      &.mozilla {
        stroke: none;
        filter: drop-shadow(0 1.5px 0 black) drop-shadow(0 -1.5px 0 black)
          drop-shadow(1.5px 0 0 black) drop-shadow(-1.5px 0 0 black)
          drop-shadow(0 2px 2px rgba(0, 0, 0, 0.5));
      }
    }
  }

  .icon,
  &:before {
    background-size: 100%;
    background-repeat: no-repeat;
    background-position: center 30%;
    position: absolute;
    width: 100%;
    height: 100%;
    margin-top: 3%;
  }
  .icon.to-evil {
    filter: url("#to-evil");
  }
  .icon.to-good {
    filter: url("#to-good");
  }

  span {
    position: absolute;
    width: 100%;
    height: 100%;
    background-size: 100%;
    pointer-events: none;

    &.leaf-left {
      background-image: url("../assets/leaf-left.png");
    }

    &.leaf-orange {
      background-image: url("../assets/leaf-orange.png");
    }

    &.leaf-right {
      background-image: url("../assets/leaf-right.png");
    }

    &.leaf-top1 {
      background-image: url("../assets/leaf-top1.png");
    }

    &.leaf-top2 {
      background-image: url("../assets/leaf-top2.png");
    }

    &.leaf-top3 {
      background-image: url("../assets/leaf-top3.png");
    }

    &.leaf-top4 {
      background-image: url("../assets/leaf-top4.png");
    }

    &.leaf-top5 {
      background-image: url("../assets/leaf-top5.png");
    }
  }

  .name {
    width: 100%;
    height: 100%;
    font-size: 24px; // svg fonts are relative to document font size
    .label {
      fill: black;
      stroke: #fbf4e4;
      stroke-width: 3px;
      paint-order: stroke;
      font-family: inherit;
      font-weight: bold;
      text-shadow: 0 2px 2px rgba(0, 0, 0, 0.2);
      

      @-moz-document url-prefix() {
        &.mozilla {
          // Vue doesn't support scoped media queries, so we have to use a second css class
          stroke: none;
          text-shadow: none;
          filter: drop-shadow(0 1.5px 0 white) drop-shadow(0 -1.5px 0 white)
            drop-shadow(1.5px 0 0 white) drop-shadow(-1.5px 0 0 white)
            drop-shadow(0 2px 2px rgba(0, 0, 0, 0.5));
        }
      }
    }
  }

  .edition {
    position: absolute;
    right: 0;
    bottom: 5px;
    width: 30px;
    height: 30px;
    background-size: 100%;
    display: none;
  }

  .ability {
    display: flex;
    position: absolute;
    padding: 5px 10px;
    left: 120%;
    width: 250px;
    z-index: 25;
    font-size: 80%;
    background: var(--surface);
    border-radius: 10px;
    border: 1px solid var(--line);
    filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
    text-align: left;
    justify-items: center;
    align-content: center;
    align-items: center;
    pointer-events: none;
    opacity: 0;
    transition: opacity 200ms ease-in-out;

    &:before {
      content: " ";
      border: 10px solid transparent;
      width: 0;
      height: 0;
      border-right-color: var(--line);
      position: absolute;
      margin-right: 2px;
      right: 100%;
    }
  }

  // house rules may be long, so they grow upwards from the token
  .ability.with-rules {
    flex-direction: column;
    align-items: stretch;
    align-self: flex-end;
    width: min(340px, 55vw);
    padding: 8px 12px;
    &:before {
      bottom: 20px;
    }
    p {
      margin: 6px 0 0;
      padding-top: 6px;
      border-top: 1px solid var(--line);
    }
  }

  &:hover .ability {
    opacity: 1;
  }
}
</style>
