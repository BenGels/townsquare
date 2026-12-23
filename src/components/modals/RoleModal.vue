<template>
  <Modal
    class="characters"
    v-if="modals.role && availableRoles.length"
    @close="close"
  >
    <h3>
      {{
        playerIndex >= 0 && players.length
          ? $t("Choose a new character for {name}", {
              name: players[playerIndex].name,
            })
          : $t("Choose a new character for bluffing")
      }}
    </h3>
    <ul class="tokens" v-if="tab === 'editionRoles' || !otherTravelers.size">
      <li
        v-for="role in availableRoles"
        :class="[role.team]"
        :key="role.id"
        @click="setRole(role)"
      >
        <Token :role="role" />
      </li>
    </ul>
    <ul class="tokens" v-if="tab === 'otherTravelers' && otherTravelers.size">
      <li
        v-for="role in otherTravelers.values()"
        :class="[role.team]"
        :key="role.id"
        @click="setRole(role)"
      >
        <Token :role="role" />
      </li>
    </ul>
    <div
      class="button-group"
      v-if="playerIndex >= 0 && otherTravelers.size && !session.isSpectator"
    >
      <span
        class="button"
        :class="{ townsfolk: tab === 'editionRoles' }"
        @click="tab = 'editionRoles'"
        >{{ $t("Edition Roles") }}</span
      >
      <span
        class="button"
        :class="{ townsfolk: tab === 'otherTravelers' }"
        @click="tab = 'otherTravelers'"
        >{{ $t("Other Travelers") }}</span
      >
    </div>
  </Modal>
</template>

<script>
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal.vue";
import Token from "../Token.vue";
import { realRoleId } from "../../reminders.js";

export default {
  components: { Token, Modal },
  props: ["playerIndex"],
  computed: {
    availableRoles() {
      const availableRoles = [];
      const players = this.$store.state.players.players;
      this.$store.state.roles.forEach((role) => {
        // don't show bluff roles that are already assigned to players
        if (
          this.playerIndex >= 0 ||
          (this.playerIndex < 0 &&
            !players.some(
              (player) =>
                player.role.id === role.id || realRoleId(player) === role.id,
            ))
        ) {
          availableRoles.push(role);
        }
      });
      availableRoles.push({});
      return availableRoles;
    },
    ...mapState(["modals", "roles", "session"]),
    ...mapState("players", ["players"]),
    ...mapState(["otherTravelers"]),
  },
  data() {
    return {
      tab: "editionRoles",
    };
  },
  methods: {
    setRole(role) {
      if (this.playerIndex < 0) {
        // assign to bluff slot (index < 0)
        this.$store.commit("players/setBluff", {
          index: this.playerIndex * -1 - 1,
          role,
        });
      } else {
        if (this.session.isSpectator && role.team === "traveler") return;
        // assign to player
        const player = this.$store.state.players.players[this.playerIndex];
        const wasBeggar = player.role.id === "beggar";
        this.$store.commit("players/update", {
          player,
          property: "role",
          value: role,
        });
        // the Beggar starts without a vote token, see votes.js
        const isBeggar = role.id === "beggar";
        if (!this.session.isSpectator && !player.isDead) {
          if (isBeggar !== wasBeggar && isBeggar !== player.isVoteless) {
            this.$store.commit("players/update", {
              player,
              property: "isVoteless",
              value: isBeggar,
            });
          }
        }
      }
      this.tab = "editionRoles";
      this.$store.commit("toggleModal", "role");
    },
    close() {
      this.tab = "editionRoles";
      this.toggleModal("role");
    },
    ...mapMutations(["toggleModal"]),
  },
};
</script>

<style scoped lang="scss">
@import "../../vars.scss";

// keep the title clear of the buttons in the upper right corner
h3 {
  padding: 0 56px;
}

ul.tokens li {
  border-radius: 50%;
  // large enough to tap on a phone, the list scrolls if needed
  width: max(6vw, 58px);
  margin: 5px;
  transition: transform 500ms ease;

  &.townsfolk {
    box-shadow: 0 0 0 3px $townsfolk;
  }
  &.outsider {
    box-shadow: 0 0 0 3px $outsider;
  }
  &.minion {
    box-shadow: 0 0 0 3px $minion;
  }
  &.demon {
    box-shadow: 0 0 0 3px $demon;
  }
  &.traveler {
    box-shadow: 0 0 0 3px $traveler;
  }
  &:hover {
    transform: scale(1.2);
    z-index: 10;
  }
}

#townsquare.spectator ul.tokens li.traveler {
  display: none;
}
</style>
