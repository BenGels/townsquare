<template>
  <Modal
    class="characters script-sheet"
    @close="toggleModal('reference')"
    v-if="modals.reference && roles.size"
  >
    <div class="sheet">
      <font-awesome-icon
        @click="toggleModal('nightOrder')"
        icon="cloud-moon"
        class="toggle"
        :title="$t('Show Night Order')"
      />
      <header>
        <img v-if="logo" :src="logo" alt="" />
        <h3>{{ edition.name || $t("Custom Script") }}</h3>
      </header>

      <section
        v-for="(teamRoles, team) in rolesGrouped"
        :key="team"
        :class="['team', team]"
      >
        <h4>{{ $t(team) }}</h4>
        <ul>
          <li v-for="role in teamRoles" :key="role.id">
            <span class="icon" v-if="role.id" :style="iconOf(role)"></span>
            <div class="role">
              <span class="player" v-if="playersByRole[role.id]">{{
                playersByRole[role.id].join(", ")
              }}</span>
              <span class="name">{{ $tRole(role) }}</span>
              <span class="ability">{{ $tRole(role, "ability") }}</span>
            </div>
          </li>
        </ul>
      </section>

      <section class="team jinxed" v-if="jinxed.length">
        <h4>{{ $t("Jinxed") }}</h4>
        <ul>
          <li v-for="(jinx, index) in jinxed" :key="index">
            <span class="icon" :style="iconOf(jinx.first)"></span>
            <span class="icon" :style="iconOf(jinx.second)"></span>
            <div class="role">
              <span class="player" v-if="jinx.players.length">{{
                jinx.players.join(", ")
              }}</span>
              <span class="name"
                >{{ $tRole(jinx.first) }} & {{ $tRole(jinx.second) }}</span
              >
              <span class="ability">{{
                $tJinx(jinx.first, jinx.second, jinx.reason)
              }}</span>
            </div>
          </li>
        </ul>
      </section>

      <section class="team rules" v-if="houseRules.length">
        <h4>{{ $t("House rules") }}</h4>
        <ul>
          <li>
            <span class="icon" :style="iconOf(bootlegger)"></span>
            <div class="role">
              <span class="name">{{ $tRole(bootlegger) }}</span>
              <p class="ability" v-for="(rule, index) in houseRules" :key="index">
                {{ rule }}
              </p>
            </div>
          </li>
        </ul>
      </section>

      <footer>{{ $t("* not on the first night") }}</footer>
    </div>
  </Modal>
</template>

<script>
import Modal from "./Modal.vue";
import sheet from "./sheet.js";
import { mapGetters, mapMutations, mapState } from "vuex";

export default {
  mixins: [sheet],
  components: {
    Modal
  },
  computed: {
    /**
     * Return the jinxes between the characters of the script. Characters in
     * our own grimoire count as well, like a Traveller added to the game.
     * @returns {*[]} [{first, second, reason, players}]
     */
    jinxed: function() {
      const characters = new Map(this.roles);
      this.players.forEach(({ role }) => {
        if (role && role.id) characters.set(role.id, role);
      });
      const jinxed = [];
      characters.forEach((first, id) => {
        const jinxes = this.jinxes.get(id);
        if (!jinxes) return;
        jinxes.forEach((reason, other) => {
          const second = characters.get(other);
          if (other === id || !second) return;
          // only named if the jinx matters in this game
          const names = [id, other].map(role => this.playersByRole[role]);
          const players = names.every(Boolean) ? [].concat(...names) : [];
          jinxed.push({ first, second, reason, players });
        });
      });
      return jinxed;
    },
    rolesGrouped: function() {
      const rolesGrouped = {};
      this.roles.forEach(role => {
        if (!rolesGrouped[role.team]) {
          rolesGrouped[role.team] = [];
        }
        rolesGrouped[role.team].push(role);
      });
      delete rolesGrouped["traveler"];
      return rolesGrouped;
    },
    playersByRole: function() {
      const players = {};
      this.players.forEach(player => {
        const { name } = player;
        const role = this.turnRoleOf(player);
        if (role && role.id && role.team !== "traveler") {
          if (!players[role.id]) {
            players[role.id] = [];
          }
          players[role.id].push(name);
        }
      });
      return players;
    },
    bootlegger() {
      return this.fabled.get("bootlegger");
    },
    ...mapGetters(["houseRules"]),
    ...mapGetters("players", ["turnRoleOf"]),
    ...mapState(["roles", "modals", "jinxes", "fabled"]),
    ...mapState("players", ["players"])
  },
  methods: {
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
@import "./sheet.scss";

// the binding on the left is 7% of the width of the picture
.sheet {
  padding: 20px 5% 20px 10%;
  background: url("../../assets/parchment.webp") top left / 100% auto repeat-y,
    url("../../assets/binding.svg") top left / 40px repeat;
}

.toggle {
  left: 10%;
}

.team {
  // a golden line that fades out towards the name of the team
  h4 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 10px 0 4px;
    font-family: "Almendra SC", serif;
    word-spacing: 0.12em;
    font-size: 1.1rem;
    font-weight: 400;
    text-transform: capitalize;
    &:before {
      content: "\2766";
      color: $gold;
      font-size: 1.3rem;
      line-height: 1;
      order: -2;
    }
    &:after {
      content: "";
      order: -1;
      flex-grow: 1;
      height: 2px;
      background: linear-gradient(90deg, $gold, rgba($gold, 0.15));
    }
  }
}

ul {
  display: block;
  li {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 5px 0;
  }
}

.role {
  flex-grow: 1;
  min-width: 0;
}

.name {
  display: block;
  font-family: "Almendra SC", serif;
  word-spacing: 0.12em;
  font-size: 1.3rem;
  line-height: 1.15;
}

.ability {
  font-size: 0.92rem;
  line-height: 1.3;
}

.rules p {
  margin: 3px 0 5px;
}

.player {
  float: right;
  margin-left: 10px;
  color: #6b4f22;
  font-size: 0.85rem;
  font-weight: 600;
}

footer {
  margin-top: 14px;
  text-align: center;
  font-size: 0.8rem;
  color: #5c4d38;
}

@media screen and (max-width: 599.98px) {
  .sheet {
    padding: 14px 14px 16px 11%;
  }
  ul li {
    gap: 9px;
  }
  .icon {
    width: 42px;
    height: 42px;
  }
  .jinxed .icon {
    width: 34px;
    height: 34px;
  }
}

/** hide players when town square is set to "public" **/
#app.is-public .player {
  display: none;
}
</style>
