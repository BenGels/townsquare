<template>
  <Modal
    class="night-reference script-sheet"
    @close="toggleModal('nightOrder')"
    v-if="modals.nightOrder && roles.size"
  >
    <div class="sheet">
      <font-awesome-icon
        @click="toggleModal('reference')"
        icon="address-card"
        class="toggle"
        :title="$t('Show Character Reference')"
      />
      <header>
        <img v-if="logo" :src="logo" alt="" />
        <h3>
          {{ edition.name || $t("Custom Script") }}
          <small>{{ $t("Night Order") }}</small>
        </h3>
      </header>
      <div class="night">
        <section class="first">
          <h4>{{ $t("First Night") }}</h4>
          <ul>
            <li
              v-for="role in rolesFirstNight"
              :key="role.name"
              :class="[role.team, { idle: isIdle(role, 'first') }]"
              tabindex="0"
            >
              <button
                v-if="isInPlayKnown"
                type="button"
                class="turn"
                :title="
                  $t(
                    isIdle(role, 'first')
                      ? 'Active at night again'
                      : 'No longer active at night',
                  )
                "
                @click="toggleTurn(role, 'first')"
              >
                <span :style="iconOf(role)"></span>
              </button>
              <span class="icon" v-if="role.id" :style="iconOf(role)"></span>
              <div class="role">
                <span class="name">{{ $tRole(role) }}</span>
                <span class="player" v-if="role.players.length">
                  <PlayerCalls :players="role.players" />
                </span>
              </div>
              <span class="reminder" v-if="role.firstNightReminder">
                {{ $tRole(role, "firstNightReminder") }}
              </span>
            </li>
          </ul>
        </section>
        <section class="other">
          <h4>{{ $t("Other Nights") }}</h4>
          <ul>
            <li
              v-for="role in rolesOtherNight"
              :key="role.name"
              :class="[role.team, { idle: isIdle(role, 'other') }]"
              tabindex="0"
            >
              <button
                v-if="isInPlayKnown"
                type="button"
                class="turn"
                :title="
                  $t(
                    isIdle(role, 'other')
                      ? 'Active at night again'
                      : 'No longer active at night',
                  )
                "
                @click="toggleTurn(role, 'other')"
              >
                <span :style="iconOf(role)"></span>
              </button>
              <span class="icon" v-if="role.id" :style="iconOf(role)"></span>
              <div class="role">
                <span class="name">{{ $tRole(role) }}</span>
                <span class="player" v-if="role.players.length">
                  <PlayerCalls :players="role.players" />
                </span>
              </div>
              <span class="reminder" v-if="role.otherNightReminder">
                {{ $tRole(role, "otherNightReminder") }}
              </span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </Modal>
</template>

<script>
import nightOrder from "../../nightorder.json";
import Modal from "./Modal.vue";
import PlayerCalls from "../PlayerCalls.vue";
import sheet from "./sheet.js";
import { hasTurn } from "../../lastTurn.js";
import { turnRoleId } from "../../reminders.js";
import { mapGetters, mapMutations, mapState } from "vuex";

export default {
  mixins: [sheet],
  components: {
    Modal,
    PlayerCalls
  },
  computed: {
    rolesFirstNight: function() {
      const rolesFirstNight = [];
      // add minion / demon infos to night order sheet
      if (this.players.length > 6) {
        rolesFirstNight.push(
          {
            id: "evil",
            turn: "minioninfo",
            name: this.$t("Minion info"),
            firstNight: nightOrder.firstNight.indexOf("minioninfo"),
            team: "minion",
            players: this.players.filter(p => this.turnRoleOf(p).team === "minion"),
            firstNightReminder: this.$t(
              "• If more than one Minion, they all make eye contact with each other. • Show the “This is the Demon” card. Point to the Demon."
            )
          },
          {
            id: "evil",
            turn: "demoninfo",
            name: this.$t("Demon info & bluffs"),
            firstNight: nightOrder.firstNight.indexOf("demoninfo"),
            team: "demon",
            players: this.players.filter(p => this.turnRoleOf(p).team === "demon"),
            firstNightReminder: this.$t(
              "• Show the “These are your minions” card. Point to each Minion. • Show the “These characters are not in play” card. Show 3 character tokens of good characters not in play."
            )
          }
        );
      }
      this.roles.forEach(role => {
        const players = this.players.filter(p => turnRoleId(p) === role.id);
        if (role.firstNight && (role.team !== "traveler" || players.length)) {
          rolesFirstNight.push(Object.assign({ players }, role));
        }
      });
      this.fabled
        .filter(({ firstNight }) => firstNight)
        .forEach(fabled => {
          rolesFirstNight.push(Object.assign({ players: [] }, fabled));
        });
      rolesFirstNight.sort((a, b) => a.firstNight - b.firstNight);
      return rolesFirstNight;
    },
    rolesOtherNight: function() {
      const rolesOtherNight = [];
      this.roles.forEach(role => {
        const players = this.players.filter(p => turnRoleId(p) === role.id);
        if (role.otherNight && (role.team !== "traveler" || players.length)) {
          rolesOtherNight.push(Object.assign({ players }, role));
        }
      });
      this.fabled
        .filter(({ otherNight }) => otherNight)
        .forEach(fabled => {
          rolesOtherNight.push(Object.assign({ players: [] }, fabled));
        });
      rolesOtherNight.sort((a, b) => a.otherNight - b.otherNight);
      return rolesOtherNight;
    },
    // Only the Storyteller knows who is in play. While the grimoire is hidden
    // somebody else may be looking at the screen.
    isInPlayKnown: function() {
      return (
        !this.session.isSpectator &&
        !this.grimoire.isPublic &&
        this.players.some(({ role }) => role.id)
      );
    },
    ...mapState(["roles", "modals", "session"]),
    ...mapState("players", ["players", "fabled", "nightTurns"]),
    ...mapGetters("players", ["turnRoleOf"]),
    ...mapGetters("voice", ["isTalking"])
  },
  watch: {
    // don't cover the cameras once somebody has answered
    isTalking(isTalking) {
      if (isTalking && this.modals.nightOrder) this.toggleModal("nightOrder");
    }
  },
  methods: {
    /**
     * Without a turn: nobody has this character, or all are dead, as long as
     * the Storyteller did not decide otherwise.
     * @param role
     * @param night "first" or "other"
     */
    isIdle(role, night) {
      if (!this.isInPlayKnown) return false;
      const chosen = this.nightTurns[night + ":" + (role.turn || role.id)];
      return chosen === undefined ? this.isIdleItself(role) : !chosen;
    },
    isIdleItself({ team, players }) {
      return team !== "fabled" && !players.some(hasTurn);
    },
    /** Switch a character on or off, for this night and the following. */
    toggleTurn(role, night) {
      const isActive = this.isIdle(role, night);
      const nights = night === "first" ? ["first", "other"] : ["other"];
      nights.forEach((night) =>
        this.$store.commit("players/setNightTurn", {
          key: night + ":" + (role.turn || role.id),
          // nothing to remember if that is how it would be anyway
          isActive:
            isActive === !this.isIdleItself(role) ? undefined : isActive,
        }),
      );
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
@import "./sheet.scss";

// the binding is 15% of the width of the picture on both sides, the picture is
// wider than the sheet to show less of it
.sheet {
  --width: min(900px, 94vw);
  --edge: 0.1; // the padding, as part of the width
  --turn: 42px;
  padding: 20px 10% 28px;
  background: url("../../assets/parchment-back.webp") top center / 122% auto
      repeat-y,
    url("../../assets/binding.svg") top left / 40px repeat;
}

.script-sheet :deep(.modal > .top-right-buttons) {
  top: 18px;
  right: 10%;
}

.maximized .sheet {
  --width: 100vw;
}

.toggle {
  left: 10%;
}

h3 small {
  display: block;
  color: $gold;
  font-size: 1.25rem;
}

.night {
  display: flex;
  align-items: flex-start;
  gap: 28px;
  section {
    flex: 1 1 0;
    min-width: 0;
  }
  h4 {
    margin: 8px 0 6px;
    padding-bottom: 4px;
    font-family: "Almendra SC", serif;
    word-spacing: 0.12em;
    font-size: 1.3rem;
    font-weight: 400;
    text-align: center;
    border-bottom: 2px solid;
    border-image: linear-gradient(90deg, transparent, $gold, transparent) 1;
  }
}

ul {
  display: block;
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 2px 0;
    outline: none;
  }
}

.icon {
  width: 42px;
  height: 42px;
}

.role {
  flex-grow: 1;
  min-width: 0;
}

.name {
  display: block;
  font-family: "Almendra SC", serif;
  word-spacing: 0.12em;
  font-size: 1.2rem;
  line-height: 1.1;
  color: #1c4a8c;
  .minion &,
  .demon & {
    color: #8f1a1a;
  }
  .fabled &,
  .traveler & {
    color: #6b4f22;
  }
}

.player {
  font-size: 0.85rem;
  font-weight: 600;
}

// a reminder token on the binding for everybody with a turn, to the left of
// the first night and to the right of the others
.turn {
  position: absolute;
  top: 50%;
  width: var(--turn);
  height: var(--turn);
  // the middle of the binding is at 3.6% of the width
  --out: calc(var(--width) * (0.036 - var(--edge)) - var(--turn) / 2);
  padding: 0;
  transform: translateY(-50%);
  background: radial-gradient(circle, #fbf4e4 35%, #efe4cf 75%);
  border: 1px solid #1d215a;
  border-radius: 50%;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.55);
  cursor: pointer;
  transition:
    opacity 150ms,
    background 150ms;
  .first & {
    left: var(--out);
  }
  .other & {
    right: var(--out);
  }
  span {
    position: absolute;
    inset: 8%;
    background: center / 125% no-repeat;
    border-radius: 50%;
  }
  // a cross to take it away
  &:after {
    content: "";
    position: absolute;
    inset: 4%;
    background: url("../../assets/icons/x.png") center / contain no-repeat;
    opacity: 0;
    transition: opacity 150ms;
  }
  // an empty place, a click puts the token back
  .idle & {
    background: rgba(255, 255, 255, 0.05);
    border: 2px dashed rgba(255, 255, 255, 0.35);
    box-shadow: none;
    span {
      opacity: 0;
    }
    &:after {
      background-image: url("../../assets/icons/plus.png");
    }
  }
  // not on touch screens, where it would stay after the tap
  @media (hover: hover) {
    &:hover span {
      opacity: 0.35;
    }
    &:hover:after {
      opacity: 0.9;
    }
  }
}

// not in play or dead: still readable, but the others stand out. Not on the
// whole row, its text at the bottom must stay clear.
.idle {
  .icon {
    opacity: 0.35;
    filter: grayscale(1);
  }
  .role {
    opacity: 0.45;
  }
  .name {
    color: #5b5145;
  }
}

// what to do, for the character under the mouse
.reminder {
  position: fixed;
  left: 50%;
  bottom: 6%;
  z-index: 25;
  box-sizing: border-box;
  width: min(520px, 92vw);
  padding: 10px 16px;
  transform: translateX(-50%);
  background: #fbf6ea;
  border: 2px solid $gold;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
  font-size: 0.95rem;
  line-height: 1.35;
  text-align: left;
  pointer-events: none;
  opacity: 0;
  transition: opacity 200ms ease-in-out;
  li:hover &,
  li:focus & {
    opacity: 1;
  }
}

@media screen and (max-width: 599.98px) {
  .sheet {
    --edge: 0.09;
    --turn: 25px;
    padding: 14px 9% 20px;
  }
  .toggle {
    left: 9%;
  }
  .script-sheet :deep(.modal > .top-right-buttons) {
    right: 9%;
  }
  .night {
    gap: 12px;
    h4 {
      font-size: 1.1rem;
    }
  }
  ul li {
    gap: 6px;
  }
  .icon {
    width: 30px;
    height: 30px;
  }
  .name {
    font-size: 1rem;
    overflow-wrap: anywhere;
    hyphens: auto;
  }
}

/** hide players when town square is set to "public" **/
#app.is-public .player {
  display: none;
}
</style>
