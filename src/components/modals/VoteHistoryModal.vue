<template>
  <Modal
    class="vote-history"
    v-if="modals.voteHistory && (session.voteHistory || !session.isSpectator)"
    @close="toggleModal('voteHistory')"
  >
    <font-awesome-icon
      @click="clearVoteHistory"
      icon="trash-alt"
      class="clear"
      :title="$t('Clear vote history')"
      v-if="session.isSpectator"
    />

    <h3>{{ $t("Vote history") }}</h3>

    <template v-if="!session.isSpectator">
      <div class="options">
        <div class="option" @click="setRecordVoteHistory">
          <font-awesome-icon
            :icon="[
              'fas',
              session.isVoteHistoryAllowed ? 'check-square' : 'square',
            ]"
          />
          {{ $t("Accessible to players") }}
        </div>
        <div class="option" @click="clearVoteHistory">
          <font-awesome-icon icon="trash-alt" />
          {{ $t("Clear for everyone") }}
        </div>
      </div>
    </template>
    <table>
      <thead>
        <tr>
          <td>{{ $t("Time") }}</td>
          <td>{{ $t("Nominator") }}</td>
          <td>{{ $t("Nominee") }}</td>
          <td>{{ $t("Type") }}</td>
          <td>{{ $t("Votes") }}</td>
          <td>{{ $t("Majority") }}</td>
          <td>
            <font-awesome-icon icon="user-friends" />
            {{ $t("Voters") }}
          </td>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(vote, index) in session.voteHistory" :key="index">
          <td>
            {{ vote.timestamp.getHours().toString().padStart(2, "0") }}:{{
              vote.timestamp.getMinutes().toString().padStart(2, "0")
            }}
          </td>
          <td>{{ vote.nominator }}</td>
          <td>{{ vote.nominee }}</td>
          <td>{{ $t(vote.type) }}</td>
          <td>
            {{ handsOf(vote) }}
            <font-awesome-icon icon="hand-paper" />
            <span
              v-if="
                vote.counted !== undefined && vote.counted !== handsOf(vote)
              "
              class="counted"
              :title="$t('Counted by the grimoire')"
            >
              ({{ vote.counted }})
            </span>
          </td>
          <td>
            <template v-if="vote.majority">
              {{ vote.majority }}
              <font-awesome-icon
                :icon="[
                  'fas',
                  countOf(vote) >= vote.majority ? 'check-square' : 'square',
                ]"
              />
            </template>
            <template v-else>–</template>
          </td>
          <td>
            {{ vote.votes.join(", ") }}
          </td>
        </tr>
      </tbody>
    </table>
  </Modal>
</template>

<script>
import Modal from "./Modal.vue";
import { mapMutations, mapState } from "vuex";

export default {
  components: {
    Modal,
  },
  computed: {
    ...mapState(["session", "modals"]),
  },
  methods: {
    // older entries have no hands, every voter was one hand then
    handsOf(vote) {
      return vote.hands !== undefined ? vote.hands : vote.votes.length;
    },
    countOf(vote) {
      return vote.counted !== undefined ? vote.counted : this.handsOf(vote);
    },
    clearVoteHistory() {
      this.$store.commit("session/clearVoteHistory");
    },
    setRecordVoteHistory() {
      this.$store.commit(
        "session/setVoteHistoryAllowed",
        !this.session.isVoteHistoryAllowed,
      );
    },
    ...mapMutations(["toggleModal"]),
  },
};
</script>

<style lang="scss" scoped>
@import "../../vars.scss";

.clear {
  position: absolute;
  left: 20px;
  top: 15px;
  cursor: pointer;
  &:hover {
    color: var(--accent);
  }
}

.options {
  display: flex;
  justify-content: center;
  align-items: center;
  justify-content: center;
  align-content: center;
}

.option {
  color: white;
  text-decoration: none;
  margin: 0 15px;
  &:hover {
    color: var(--accent);
    cursor: pointer;
  }
}

h3 {
  margin: 0 40px 0 10px;
  svg {
    vertical-align: middle;
  }
}

table {
  border-spacing: 10px 0;
  margin-left: auto;
  margin-right: auto;
}

thead td {
  font-weight: bold;
  border-bottom: 1px solid white;
  text-align: center;
  padding: 0 3px;
}

tbody {
  td:nth-child(2) {
    color: $townsfolk;
  }
  td:nth-child(3) {
    color: $demon;
  }
  td:nth-child(5) {
    text-align: center;
  }
  td:nth-child(6) {
    text-align: center;
  }
}
</style>
