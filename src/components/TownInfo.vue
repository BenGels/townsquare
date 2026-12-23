<template>
  <ul class="info">
    <li class="edition">
      <img v-if="edition.logo && grimoire.isImageOptIn" :src="edition.logo" />
      <strong>{{ edition.name }}</strong>
    </li>
    <li v-if="players.length - teams.traveler < 5">
      {{ $t("Please add more players!") }}
    </li>
    <li>
      <span class="meta" v-if="!edition.isOfficial">
        {{ edition.author ? $t("by {name}", { name: edition.author }) : "" }}
      </span>
      <span>
        {{ players.length }} <font-awesome-icon class="players" icon="users" />
      </span>
      <span>
        {{ teams.alive }}
        <font-awesome-icon class="alive" icon="heartbeat" />
      </span>
      <span>
        {{ teams.votes }} <font-awesome-icon class="votes" icon="vote-yea" />
      </span>
    </li>
    <li v-if="players.length - teams.traveler >= 5">
      <span>
        {{ teams.townsfolk }}
        <font-awesome-icon class="townsfolk" icon="user-friends" />
      </span>
      <span>
        {{ teams.outsider }}
        <font-awesome-icon
          class="outsider"
          :icon="teams.outsider > 1 ? 'user-friends' : 'user'"
        />
      </span>
      <span>
        {{ teams.minion }}
        <font-awesome-icon
          class="minion"
          :icon="teams.minion > 1 ? 'user-friends' : 'user'"
        />
      </span>
      <span>
        {{ teams.demon }}
        <font-awesome-icon
          class="demon"
          :icon="teams.demon > 1 ? 'user-friends' : 'user'"
        />
      </span>
      <span v-if="teams.traveler">
        {{ teams.traveler }}
        <font-awesome-icon
          class="traveler"
          :icon="teams.traveler > 1 ? 'user-friends' : 'user'"
        />
      </span>
      <span v-if="grimoire.isNight">
        {{ $t("Night phase") }}
        <font-awesome-icon :icon="['fas', 'cloud-moon']" />
      </span>
    </li>
  </ul>
</template>

<script>
import gameJSON from "../game.json";
import { mapState } from "vuex";

export default {
  computed: {
    teams: function() {
      const { players } = this.$store.state.players;
      const nonTravelers = this.$store.getters["players/nonTravelers"];
      const alive = players.filter(player => player.isDead !== true).length;
      return {
        ...gameJSON[nonTravelers - 5],
        traveler: players.length - nonTravelers,
        alive,
        votes:
          alive +
          players.filter(
            player => player.isDead === true && player.isVoteless !== true
          ).length
      };
    },
    ...mapState(["edition", "grimoire"]),
    ...mapState("players", ["players"])
  }
};
</script>

<style lang="scss" scoped>
@import "../vars.scss";

.info {
  position: absolute;
  right: 10px;
  bottom: calc(30px + var(--strip-space)); // above the version
  max-width: 230px;
  padding: 6px 14px;
  text-align: center;
  font-size: 0.95rem;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 10px;
  filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5));
  // never in the way of a token
  pointer-events: none;
  z-index: 50;

  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 2px 14px;
    margin: 4px 0;
    font-weight: 600;
  }
  span {
    white-space: nowrap;
  }
  .edition {
    strong {
      max-width: 100%;
    }
    font-size: 1.1rem;
    line-height: 1.15;
    // names of files have no spaces
    overflow-wrap: anywhere;
    img {
      max-width: 100%;
      max-height: 60px;
    }
  }
  .meta {
    flex-basis: 100%;
    font-weight: 400;
  }
  .alive {
    color: $demon;
  }
  .votes {
    color: var(--accent);
  }
  @media (max-width: 900px) {
    bottom: calc(10px + var(--strip-space));
  }
  @media (max-aspect-ratio: 11/7) {
    max-width: 200px;
    padding: 4px 8px;
    font-size: 0.8rem;
  }
  // smaller on phones, upright or on their side
  @media (max-width: 600px), (max-width: 950px) and (max-height: 500px) {
    transform: scale(0.75);
    transform-origin: bottom right;
  }
  @each $team,
    $color
      in (
        townsfolk: $townsfolk,
        outsider: $outsider,
        minion: $minion,
        demon: $demon,
        traveler: $traveler
      )
  {
    .#{$team} {
      color: $color;
    }
  }
}
</style>
