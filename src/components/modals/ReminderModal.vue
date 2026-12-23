<template>
  <Modal
    v-if="modals.reminder && availableReminders.length && players[playerIndex]"
    @close="toggleModal('reminder')"
  >
    <h3>{{ $t("Choose a reminder token:") }}</h3>
    <ul class="reminders">
      <li
        v-for="(reminder, index) in availableReminders"
        class="reminder"
        :class="[reminder.role]"
        :key="index + reminder.role + ' ' + reminder.name"
        @click="addReminder(reminder)"
      >
        <span
          class="icon"
          :style="{
            backgroundImage: `url(${
              reminder.image && grimoire.isImageOptIn
                ? reminder.image
                : iconUrl(reminder.imageAlt || reminder.role)
            })`
          }"
        ></span>
        <span class="text">{{
          reminder.role === "custom" ? $t(reminder.name) : $tReminder(reminder)
        }}</span>
      </li>
    </ul>
    <div class="button-group">
      <div class="button" @click="showAll = !showAll">
        <font-awesome-icon :icon="showAll ? 'minus-circle' : 'plus-circle'" />
        {{ $t(showAll ? "Less" : "More") }}
      </div>
    </div>
    <p class="hint" v-if="showAll">
      {{ $t("All reminders of the characters on the script.") }}
    </p>
  </Modal>
</template>

<script>
import Modal from "./Modal.vue";
import { iconUrl } from "../../images.js";
import { turnRoleId } from "../../reminders.js";
import { mapMutations, mapState } from "vuex";

/**
 * Helper function that maps a reminder name with a role-based object that provides necessary visual data.
 * @param role The role for which the reminder should be generated
 * @return {function(*): {image: string|string[]|string|*, role: *, name: *, imageAlt: string|*}}
 */
const mapReminder = ({ id, image, imageAlt }) => name => ({
  role: id,
  image,
  imageAlt,
  name
});

export default {
  components: { Modal },
  props: ["playerIndex"],
  data() {
    return {
      showAll: false // also the reminders of characters that are not in play
    };
  },
  watch: {
    // start with the characters in play every time
    "modals.reminder"() {
      this.showAll = false;
    }
  },
  computed: {
    availableReminders() {
      let reminders = [];
      const { players, bluffs } = this.$store.state.players;
      this.$store.state.roles.forEach(role => {
        // add reminders from player roles, or from all roles on the script
        if (
          this.showAll ||
          players.some(p => p.role.id === role.id || turnRoleId(p) === role.id)
        ) {
          reminders = [...reminders, ...role.reminders.map(mapReminder(role))];
        }
        // add reminders from bluff/other roles
        else if (bluffs.some(bluff => bluff.id === role.id)) {
          reminders = [...reminders, ...role.reminders.map(mapReminder(role))];
        }
        // add global reminders
        if (role.remindersGlobal && role.remindersGlobal.length) {
          reminders = [
            ...reminders,
            ...role.remindersGlobal.map(mapReminder(role))
          ];
        }
      });
      // add fabled reminders
      this.$store.state.players.fabled.forEach(role => {
        reminders = [...reminders, ...role.reminders.map(mapReminder(role))];
      });

      // add out of script traveler reminders
      this.$store.state.otherTravelers.forEach(role => {
        if (players.some(p => p.role.id === role.id)) {
          reminders = [...reminders, ...role.reminders.map(mapReminder(role))];
        }
      });

      reminders.push({ role: "good", name: "Good" });
      reminders.push({ role: "evil", name: "Evil" });
      reminders.push({ role: "custom", name: "Custom note" });
      return reminders;
    },
    ...mapState(["modals", "grimoire"]),
    ...mapState("players", ["players"])
  },
  methods: {
    iconUrl,
    addReminder(reminder) {
      const player = this.$store.state.players.players[this.playerIndex];
      let value;
      if (reminder.role === "custom") {
        const name = prompt(this.$t("Add a custom reminder note"));
        if (!name) return;
        value = [...player.reminders, { role: "custom", name }];
      } else {
        value = [...player.reminders, reminder];
      }
      this.$store.commit("players/update", {
        player,
        property: "reminders",
        value
      });
      this.$store.commit("toggleModal", "reminder");
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style scoped lang="scss">
// keep the title clear of the buttons in the upper right corner
h3 {
  padding: 0 56px;
}
.button-group {
  justify-content: center;
}
// with all reminders of the script the list scrolls, the button stays visible
ul.reminders {
  max-height: 60vh;
  overflow-y: auto;
  padding: 12px 4px;
  // centred rows would spill over the top, where scrolling can't reach them
  align-content: flex-start;
}
.hint {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 0.85rem;
  text-align: center;
}
ul.reminders .reminder {
  background: var(--card);
  width: 14vh;
  height: 14vh;
  max-width: 100px;
  max-height: 100px;
  display: flex;
  justify-content: center;
  align-items: center;
  margin: 1%;

  border-radius: 50%;
  border: 1px solid var(--line);
  box-shadow: 0 0 10px rgba(0, 0, 0, 0.5);
  cursor: pointer;
  line-height: 100%;
  transition: transform 500ms ease;

  .icon {
    position: absolute;
    top: 0;
    width: 90%;
    height: 90%;
    background-size: 100%;
    background-position: center center;
    background-repeat: no-repeat;
  }

  .text {
    color: black;
    font-size: 65%;
    font-weight: bold;
    text-align: center;
    top: 28%;
    width: 80%;
    line-height: 1;
  }

  &:hover {
    transform: scale(1.2);
  }
}
</style>
