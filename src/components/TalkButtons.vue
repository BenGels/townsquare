<template>
  <div class="talk" :class="{ touch: isTouch }">
    <template v-if="!isTouch">
      <button
        v-for="action in actions"
        :key="action.icon"
        type="button"
        :disabled="action.disabled"
        :title="action.title"
        @click.stop="action.run()"
      >
        <font-awesome-icon :icon="action.icon" />
      </button>
    </template>
    <button
      v-else
      ref="opener"
      type="button"
      class="opener"
      :class="{ open: isOpen }"
      :aria-label="$t('Contact {name}', { name })"
      :aria-expanded="isOpen"
      @click.stop="isOpen = true"
    ></button>

    <Teleport to="body">
      <transition name="talk-bar">
        <div v-if="isTouch && isOpen" ref="bar" class="talk-bar" role="dialog">
          <div class="who">
            <strong>{{ name }}</strong>
            <button type="button" :title="$t('Close')" @click="isOpen = false">
              <font-awesome-icon icon="times-circle" />
            </button>
          </div>
          <div class="actions">
            <button
              v-for="action in actions"
              :key="action.icon"
              type="button"
              :disabled="action.disabled"
              :aria-label="action.title"
              @click="run(action)"
            >
              <font-awesome-icon :icon="action.icon" />
              <span>{{ action.label }}</span>
            </button>
          </div>
        </div>
      </transition>
    </Teleport>
  </div>
</template>

<script>
import { touchScreen } from "../smallScreen.js";

/**
 * The ways to contact somebody, on top of their camera: small buttons that
 * appear on hover. On touch screens a tap on the camera opens a bar with large
 * buttons at the bottom of the screen instead.
 */
export default {
  props: {
    name: { type: String, required: true },
    // { icon, label, title, disabled, run }
    actions: { type: Array, required: true },
  },
  data() {
    return { isOpen: false };
  },
  computed: {
    isTouch: () => touchScreen.matches,
  },
  watch: {
    isOpen(isOpen) {
      if (isOpen) document.addEventListener("click", this.clickAway, true);
      else document.removeEventListener("click", this.clickAway, true);
    },
    // nothing to talk about during a vote
    "$store.state.session.nomination"() {
      this.isOpen = false;
    },
  },
  beforeUnmount() {
    document.removeEventListener("click", this.clickAway, true);
  },
  methods: {
    run(action) {
      this.isOpen = false;
      action.run();
    },
    // A tap next to the bar only closes it, but another camera opens its own.
    clickAway(event) {
      const { target } = event;
      if (this.$refs.bar?.contains(target)) return;
      this.isOpen = false;
      if (target.closest(".opener") && target !== this.$refs.opener) return;
      event.stopPropagation();
      event.preventDefault();
    },
  },
};
</script>

<style scoped lang="scss">
// covers the camera, the seats around the circle ignore the mouse
.talk {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4%;
  opacity: 0;
  pointer-events: auto;
  transition: opacity 150ms;
  &.touch,
  .camera-tile:hover > &,
  &:focus-within {
    opacity: 1;
  }
  > button:not(.opener) {
    flex: none;
    width: max(28%, 26px);
    aspect-ratio: 1;
    display: grid;
    place-content: center;
    padding: 0;
    font-size: inherit;
    color: var(--text);
    background: rgba(13, 22, 29, 0.85);
    border: 1px solid var(--line);
    border-radius: 50%;
    cursor: pointer;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
    svg {
      width: 1.1em;
      height: 1.1em;
    }
    &:hover:not(:disabled) {
      color: var(--on-accent);
      background: var(--accent);
      border-color: var(--accent);
    }
    &:disabled {
      opacity: 0.55;
      cursor: default;
    }
  }
}
.opener {
  position: absolute;
  inset: 0;
  padding: 0;
  background: none;
  border: 0;
  border-radius: 22%; // like the camera
  -webkit-tap-highlight-color: transparent;
  &.open {
    box-shadow:
      0 0 0 3px var(--accent),
      0 0 16px 4px var(--accent);
  }
}

.talk-bar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: max(10px, env(safe-area-inset-bottom));
  z-index: 91; // like the menu of a player
  width: calc(100vw - 20px);
  max-width: 460px;
  margin: 0 auto;
  padding: 4px 10px 10px;
  color: var(--text);
  background: var(--surface);
  border: 1px solid var(--accent);
  border-radius: 14px;
  box-shadow: 0 0 20px rgba(0, 0, 0, 0.6);
  touch-action: manipulation;
  button {
    cursor: pointer;
  }
}
.who {
  display: flex;
  align-items: center;
  justify-content: space-between;
  strong {
    padding-left: 4px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button {
    flex: none;
    width: 44px;
    height: 44px;
    margin-right: -6px;
    color: var(--muted);
    background: none;
    border: 0;
  }
}
.actions {
  display: flex;
  gap: 8px;
  button {
    flex: 1 1 0;
    min-width: 0;
    min-height: 64px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 8px 4px;
    font-size: 0.85rem;
    font-weight: 600;
    line-height: 1.2;
    color: var(--text);
    background: var(--raised);
    border: 1px solid var(--line);
    border-radius: 10px;
    &:active {
      color: var(--on-accent);
      background: var(--accent);
    }
    &:disabled {
      opacity: 0.55;
    }
    svg {
      width: 1.5em;
      height: 1.5em;
    }
  }
}
.talk-bar-enter-active,
.talk-bar-leave-active {
  transition:
    transform 150ms,
    opacity 150ms;
}
.talk-bar-enter-from,
.talk-bar-leave-to {
  transform: translateY(40px);
  opacity: 0;
}
</style>
