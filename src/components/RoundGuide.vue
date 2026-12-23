<template>
  <!-- leads the Storyteller through the preparation of a round -->
  <section id="guide" v-if="isShown">
    <button
      type="button"
      class="close"
      :title="$t('Close')"
      @click="$store.commit('guide/close')"
    >
      <font-awesome-icon icon="times-circle" />
    </button>
    <h3>{{ $t(guide.isNext ? "Next round" : "Prepare the round") }}</h3>
    <ol>
      <li v-for="(step, index) in steps" :key="step">
        <button
          type="button"
          :class="{ current: step === guide.step, done: index < position }"
          :title="$t(titles[step])"
          :aria-current="step === guide.step ? 'step' : null"
          @click="$store.commit('guide/go', step)"
        >
          <font-awesome-icon v-if="index < position" icon="check" />
          <template v-else>{{ index + 1 }}</template>
        </button>
      </li>
    </ol>
    <h4>{{ $t(titles[guide.step]) }}</h4>

    <!-- seats -->
    <template v-if="guide.step === 'seats'">
      <template v-if="!players.length">
        <div class="count">
          <button
            type="button"
            :title="$t('Fewer')"
            :disabled="amount <= 1"
            @click="amount--"
          >
            <font-awesome-icon icon="minus-circle" />
          </button>
          <strong>{{ amount }}</strong>
          <button
            type="button"
            :title="$t('More')"
            :disabled="amount >= MAX_SEATS"
            @click="amount++"
          >
            <font-awesome-icon icon="plus-circle" />
          </button>
        </div>
        <button type="button" class="button townsfolk" @click="createSeats">
          {{ $t("Create {count} seats", { count: amount }) }}
        </button>
      </template>
      <template v-else>
        <ul class="seats">
          <li v-for="(player, index) in players" :key="index">
            <span>{{ player.name }}</span>
            <button
              type="button"
              :title="$t('Remove {name}', { name: player.name })"
              @click="removeSeat(index)"
            >
              <font-awesome-icon icon="times" />
            </button>
          </li>
          <li v-if="players.length < MAX_SEATS" class="add">
            <button type="button" @click="addSeat">
              <font-awesome-icon icon="plus-circle" /> {{ $t("Seat") }}
            </button>
          </li>
        </ul>
        <p v-if="isResetting">
          {{
            $t(
              "Characters, deaths, reminders, notes of the players and the vote history of the last game are cleared.",
            )
          }}
        </p>
        <button type="button" class="button townsfolk" @click="finishSeats">
          {{ $t(isResetting ? "Start a new round" : "Continue") }}
        </button>
      </template>
    </template>

    <!-- link -->
    <template v-else-if="guide.step === 'link'">
      <p>{{ $t("Send this link to your players:") }}</p>
      <input ref="link" type="text" readonly :value="link" @focus="select" />
      <button
        type="button"
        class="button"
        :class="{ townsfolk: !isCopied }"
        @click="copyLink"
      >
        <font-awesome-icon :icon="isCopied ? 'check' : 'copy'" />
        {{ $t(isCopied ? "Copied" : "Copy the link") }}
      </button>
      <button
        type="button"
        class="button"
        :class="{ townsfolk: isCopied }"
        @click="finish"
      >
        {{ $t("Continue") }}
      </button>
    </template>

    <!-- script -->
    <template v-else-if="guide.step === 'script'">
      <p>
        {{ $t("Current script:") }}
        <strong>{{ scriptName }}</strong>
      </p>
      <button
        type="button"
        class="button townsfolk"
        @click="$store.commit('openModal', 'edition')"
      >
        {{ $t("Choose a script") }}
      </button>
      <button type="button" class="button" @click="finish">
        {{ $t("Keep this script") }}
      </button>
    </template>

    <!-- characters -->
    <template v-else-if="guide.step === 'roles'">
      <p v-if="nonTravelers < 5">
        {{ $t("At least 5 seats are needed for this.") }}
      </p>
      <button
        type="button"
        class="button townsfolk"
        :disabled="nonTravelers < 5"
        @click="$store.commit('openModal', 'roles')"
      >
        {{ $t("Choose & Assign") }}
      </button>
      <button type="button" class="button" @click="finish">
        {{ $t("Skip") }}
      </button>
    </template>

    <!-- send -->
    <template v-else-if="guide.step === 'send'">
      <p :class="{ warning: seated < players.length }">
        {{
          $t("{count} of {total} seats are taken.", {
            count: seated,
            total: players.length,
          })
        }}
        {{ $t("Only players on a seat get their character.") }}
      </p>
      <button
        type="button"
        class="button townsfolk"
        :disabled="!seated"
        @click="$store.dispatch('session/sendRoles')"
      >
        {{ $t("Send now") }}
      </button>
      <button type="button" class="button" @click="finish">
        {{ $t("Skip") }}
      </button>
    </template>

    <!-- first night -->
    <template v-else>
      <button type="button" class="button townsfolk" @click="startNight">
        <font-awesome-icon icon="cloud-moon" />
        {{ $t("Begin the first night") }}
      </button>
    </template>
  </section>
</template>

<script>
import { mapGetters, mapState } from "vuex";

const MAX_SEATS = 20;

export default {
  data() {
    return {
      MAX_SEATS,
      amount: 7,
      isCopied: false,
      titles: {
        seats: "Seats",
        link: "Invite the players",
        script: "Choose a script",
        roles: "Choose and assign characters",
        send: "Send the characters to the players",
        night: "First Night",
      },
    };
  },
  computed: {
    ...mapState(["guide", "session", "edition", "grimoire"]),
    ...mapState("players", ["players", "fabled"]),
    ...mapGetters("guide", ["steps"]),
    ...mapGetters("players", ["nonTravelers"]),
    isShown() {
      const { sessionId, isSpectator, isReveal, nomination } = this.session;
      return (
        !!this.guide.step &&
        !!sessionId &&
        !isSpectator &&
        !isReveal &&
        !nomination
      );
    },
    position() {
      return this.steps.indexOf(this.guide.step);
    },
    isResetting() {
      return this.guide.isNext && !this.guide.isReset;
    },
    scriptName() {
      return this.edition.name || this.$t("Custom Script");
    },
    seated() {
      return this.players.filter(({ id }) => id).length;
    },
    link() {
      return location.href.split("#")[0] + "#" + this.session.sessionId;
    },
  },
  created() {
    // a step is also done if the Storyteller took another way, like the menu
    this.unsubscribe = this.$store.subscribe(({ type, payload }) => {
      if (!this.isShown) return;
      if (type === "setEdition" && this.guide.step === "script") {
        // a script brings its own fabled right after this
        if (this.fabled.length) {
          this.$store.commit("players/setFabled", { fabled: [] });
        }
        this.$store.commit("guide/finish", "script");
      } else if (type === "session/distributeRoles" && payload) {
        this.$store.commit("guide/finish", "send");
      } else if (type === "toggleNight" && this.grimoire.isNight) {
        this.$store.commit("guide/finish", "night");
      }
    });
  },
  beforeUnmount() {
    this.unsubscribe();
  },
  methods: {
    finish() {
      this.$store.commit("guide/finish", this.guide.step);
    },
    addSeat() {
      // the next number that is not taken yet
      const names = this.players.map(({ name }) => name);
      let number = names.length + 1;
      while (names.includes(this.$t("Seat {number}", { number }))) number++;
      this.$store.commit("players/add", this.$t("Seat {number}", { number }));
    },
    createSeats() {
      for (let i = 0; i < this.amount; i++) this.addSeat();
      this.$store.commit("guide/setReset");
      this.finish();
    },
    removeSeat(index) {
      const { id, name } = this.players[index];
      const question = this.$t("Do you really want to remove {name}?", {
        name,
      });
      if (id && !confirm(question)) return;
      this.$store.commit("players/remove", index);
    },
    finishSeats() {
      const { isNext, isReset } = this.guide;
      const hasOldGame = this.players.some(({ role }) => role.id);
      if (
        !isReset &&
        (isNext ||
          (hasOldGame &&
            confirm(
              this.$t(
                "There are still characters of another game. Clear them for a new round?",
              ),
            )))
      ) {
        this.$store.dispatch("session/newRound");
      }
      this.$store.commit("guide/setReset");
      this.finish();
    },
    select({ target }) {
      target.select();
    },
    async copyLink() {
      try {
        await navigator.clipboard.writeText(this.link);
        this.isCopied = true;
        setTimeout(() => (this.isCopied = false), 4000);
      } catch (e) {
        // not allowed by the browser: at least it is selected
        this.$refs.link.focus();
      }
    },
    startNight() {
      this.$store.commit("session/setMarkedPlayer", -1);
      this.$store.commit("toggleNight", true);
      this.$store.commit("guide/close");
    },
  },
};
</script>

<style lang="scss" scoped>
#guide {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 55; // like the panel of a vote
  width: min(280px, calc(100% - 24px));
  max-height: calc(100% - 24px);
  overflow-y: auto;
  padding: 12px 14px;
  text-align: center;
  font-size: 0.9rem;
  line-height: 1.35;
  background: var(--surface);
  border: 1px solid var(--accent);
  border-radius: 14px;
  box-shadow: var(--shadow);
}
h4 {
  margin: 10px 0 8px;
  font-size: 1rem;
}
p {
  margin: 0 0 8px;
  color: var(--muted);
  &.warning,
  strong {
    color: var(--text);
  }
}
ol,
.seats {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
ol button {
  display: grid;
  place-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  font-size: 0.8rem;
  font-weight: 700;
  color: var(--muted);
  background: none;
  border: 2px solid var(--line);
  border-radius: 50%;
  cursor: pointer;
  &.done {
    color: var(--accent);
    border-color: var(--accent);
  }
  &.current {
    color: var(--on-accent);
    background: var(--accent);
    border-color: var(--accent);
  }
}
.close {
  position: absolute;
  top: 6px;
  right: 8px;
  z-index: 1; // above the headline
}
.close,
.count button,
.seats button {
  padding: 2px;
  color: var(--muted);
  background: none;
  border: 0;
  cursor: pointer;
  &:hover:not(:disabled) {
    color: var(--accent);
  }
  &:disabled {
    opacity: 0.4;
    cursor: default;
  }
}
.count {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin-bottom: 8px;
  font-size: 1.5rem;
  strong {
    min-width: 2ch;
  }
}
.seats {
  margin: 0 0 10px;
  li {
    display: flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    padding: 1px 4px 1px 10px;
    font-size: 0.8rem;
    background: var(--raised);
    border-radius: 99px;
    &.add {
      padding: 1px 8px;
      background: none;
      border: 1px dashed var(--line);
    }
  }
  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}
input {
  width: 100%;
  margin-bottom: 8px;
  padding: 5px 8px;
  font-size: 0.8rem;
  color: var(--text);
  background: var(--ground);
  border: 1px solid var(--line);
  border-radius: 8px;
}
.button {
  width: 100%;
  margin: 0 0 6px;
  white-space: normal;
  &:last-child {
    margin-bottom: 0;
  }
}

// on narrow screens the circle fills the width, below it is more room
@media (max-width: 600px) {
  #guide {
    top: auto;
    bottom: 8px;
    left: 8px;
    right: 8px;
    width: auto;
    max-height: 60%;
    padding: 10px;
  }
}
</style>
