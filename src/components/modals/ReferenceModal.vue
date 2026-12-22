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

      <footer>{{ $t("* not on the first night") }}</footer>
    </div>
  </Modal>
</template>

<script>
import Modal from "./Modal";
import { mapMutations, mapState } from "vuex";

export default {
  components: {
    Modal
  },
  computed: {
    /**
     * The logo of the edition, own ones only if images are allowed
     * @returns {string}
     */
    logo: function() {
      const { id, logo, isOfficial } = this.edition;
      if (isOfficial) return require("../../assets/editions/" + id + ".png");
      return (this.grimoire.isImageOptIn && logo) || "";
    },
    /**
     * Return the jinxes of characters that are both in play, as set in our
     * own grimoire, in the form of roles and a reason
     * @returns {*[]} [{first, second, reason}]
     */
    jinxed: function() {
      const inPlay = new Map();
      this.players.forEach(({ role }) => {
        if (role && role.id) inPlay.set(role.id, role);
      });
      const jinxed = [];
      inPlay.forEach((role, id) => {
        const jinxes = this.jinxes.get(id);
        if (!jinxes) return;
        jinxes.forEach((reason, second) => {
          if (second !== id && inPlay.has(second)) {
            jinxed.push({ first: role, second: inPlay.get(second), reason });
          }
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
      this.players.forEach(({ name, role }) => {
        if (role && role.id && role.team !== "traveler") {
          if (!players[role.id]) {
            players[role.id] = [];
          }
          players[role.id].push(name);
        }
      });
      return players;
    },
    ...mapState(["roles", "modals", "edition", "grimoire", "jinxes"]),
    ...mapState("players", ["players"])
  },
  methods: {
    iconOf(role) {
      const url =
        role.image && this.grimoire.isImageOptIn
          ? role.image
          : require("../../assets/icons/" + (role.imageAlt || role.id) + ".png");
      return { backgroundImage: `url(${url})` };
    },
    ...mapMutations(["toggleModal"])
  }
};
</script>

<style lang="scss" scoped>
@import "~@fontsource/almendra-sc/index.css";
@import "~@fontsource/libre-franklin/400.css";
@import "~@fontsource/libre-franklin/600.css";

$ink: #1f1a17;
$gold: #8a6a35;

// the sheet of a printed script: parchment with a blue binding on the left.
// The binding is 7% of the width of the picture, which is seamless downwards.
.script-sheet ::v-deep .modal {
  width: 900px;
  padding: 0;
  background: #efe7d6;
  border-color: #1d215a;
  color: $ink;

  &.maximized {
    width: 100%;
  }
  > .slot {
    width: 100%;
  }
  > .top-right-buttons > .top-right-button:hover {
    color: $gold;
  }
}

.sheet {
  position: relative;
  box-sizing: border-box;
  min-height: 100%;
  padding: 20px 5% 20px 10%;
  background: url("../../assets/parchment.webp") top left / 100% auto repeat-y,
    url("../../assets/binding.svg") top left / 40px repeat;
  font-family: "Libre Franklin", system-ui, sans-serif;
}

.toggle {
  position: absolute;
  left: 10%;
  top: 18px;
  cursor: pointer;
  &:hover {
    color: $gold;
  }
}

header {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  min-height: 64px;
  margin: 0 56px 4px 32px;
  img {
    max-width: 130px;
    max-height: 84px;
  }
  h3 {
    margin: 0;
    font-family: "Almendra SC", serif;
    font-size: 2.1rem;
    font-weight: 400;
    line-height: 1.05;
    text-align: center;
    overflow-wrap: anywhere;
  }
}

.team {
  // a golden line that fades out towards the name of the team
  h4 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 10px 0 4px;
    font-family: "Almendra SC", serif;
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

.icon {
  flex: none;
  width: 58px;
  height: 58px;
  // the pictures have a wide empty border, and are drawn for a dark table
  background: center / 138% no-repeat;
  filter: brightness(0.72) contrast(1.15)
    drop-shadow(1px 2px 1px rgba(0, 0, 0, 0.25));
}

.role {
  flex-grow: 1;
  min-width: 0;
}

.name {
  display: block;
  font-family: "Almendra SC", serif;
  font-size: 1.3rem;
  line-height: 1.15;
}

.ability {
  font-size: 0.92rem;
  line-height: 1.3;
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
  header {
    margin: 26px 0 4px;
    h3 {
      font-size: 1.6rem;
    }
    img {
      max-width: 90px;
      max-height: 60px;
    }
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
