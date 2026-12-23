<template>
  <Modal v-if="modals.account" class="account" @close="close">
    <template v-if="!account.user">
      <h3>{{ $t(isRegistering ? "Register" : "Log in") }}</h3>
      <p>
        {{ $t("You only need an account to host sessions as a Storyteller, not to play.") }}
      </p>
      <form @submit.prevent="submit" @keyup.stop="">
        <label>
          {{ $t("Username") }}
          <input
            v-model.trim="username"
            autocomplete="username"
            maxlength="20"
            required
          />
        </label>
        <label>
          {{ $t("Password") }}
          <input
            v-model="password"
            type="password"
            :autocomplete="isRegistering ? 'new-password' : 'current-password'"
            :minlength="isRegistering ? 10 : null"
            maxlength="200"
            required
          />
        </label>
        <label v-if="isRegistering">
          {{ $t("Repeat password") }}
          <input
            v-model="repeated"
            type="password"
            autocomplete="new-password"
            required
          />
        </label>
        <button class="button townsfolk" :disabled="isBusy">
          {{ $t(isRegistering ? "Register" : "Log in") }}
        </button>
      </form>
      <a href="#" @click.prevent="switchMode">
        {{
          $t(isRegistering ? "I already have an account" : "Create an account")
        }}
      </a>
    </template>

    <template v-else>
      <h3>{{ account.user.username }}</h3>
      <table v-if="account.user.isAdmin">
        <tr v-for="entry in sortedAccounts" :key="entry.username">
          <td>{{ entry.username }}</td>
          <td :class="entry.status">
            {{ $t(entry.isAdmin ? "admin" : entry.status) }}
          </td>
          <td>
            <template v-if="!entry.isAdmin">
              <button
                v-if="entry.status !== 'approved'"
                @click="manage(entry, 'approve')"
              >
                {{ $t("Approve") }}
              </button>
              <button v-else @click="manage(entry, 'block')">{{ $t("Block") }}</button>
              <button @click="manage(entry, 'delete')">{{ $t("Delete") }}</button>
            </template>
          </td>
        </tr>
      </table>
      <form v-if="isChanging" @submit.prevent="changePassword" @keyup.stop="">
        <input
          :value="account.user.username"
          autocomplete="username"
          readonly
          hidden
        />
        <label>
          {{ $t("Current password") }}
          <input
            v-model="current"
            type="password"
            autocomplete="current-password"
            maxlength="200"
            required
          />
        </label>
        <label>
          {{ $t("New password") }}
          <input
            v-model="password"
            type="password"
            autocomplete="new-password"
            minlength="10"
            maxlength="200"
            required
          />
        </label>
        <label>
          {{ $t("Repeat password") }}
          <input
            v-model="repeated"
            type="password"
            autocomplete="new-password"
            required
          />
        </label>
        <button class="button townsfolk" :disabled="isBusy">
          {{ $t("Change password") }}
        </button>
      </form>
      <div v-else class="button townsfolk" @click="startChange">
        {{ $t("Change password") }}
      </div>
      <div class="button demon" @click="$store.dispatch('account/logout')">
        {{ $t("Log out") }}
      </div>
    </template>
    <p class="error" v-if="account.error" role="alert">{{
      $tMessage(account.error)
    }}</p>
    <p v-if="account.message" role="status">{{
      $tMessage(account.message)
    }}</p>
  </Modal>
</template>

<script>
import { mapState } from "vuex";
import Modal from "./Modal.vue";

export default {
  components: { Modal },
  computed: {
    ...mapState(["account", "modals"]),
    sortedAccounts() {
      const order = ["pending", "approved", "blocked"];
      return [...this.account.accounts].sort(
        (a, b) => order.indexOf(a.status) - order.indexOf(b.status),
      );
    },
  },
  data() {
    return {
      isRegistering: false,
      isChanging: false,
      isBusy: false,
      current: "",
      username: "",
      password: "",
      repeated: "",
    };
  },
  watch: {
    "modals.account"(isOpen) {
      this.current = this.password = this.repeated = "";
      this.isChanging = false;
      if (isOpen && this.account.user) this.$store.dispatch("account/load");
      if (!isOpen) this.clearMessages();
    },
  },
  methods: {
    close() {
      this.$store.commit("toggleModal", "account");
    },
    clearMessages() {
      this.$store.commit("account/update", { error: "", message: "" });
    },
    switchMode() {
      this.isRegistering = !this.isRegistering;
      this.clearMessages();
    },
    startChange() {
      this.isChanging = true;
      this.clearMessages();
    },
    async changePassword() {
      const { current, password } = this;
      if (password !== this.repeated) {
        return this.$store.commit("account/update", {
          error: "The passwords don't match.",
          message: "",
        });
      }
      this.isBusy = true;
      const isSuccessful = await this.$store.dispatch(
        "account/changePassword",
        { current, password },
      );
      this.isBusy = false;
      if (!isSuccessful) return;
      this.current = this.password = this.repeated = "";
      this.isChanging = false;
    },
    async submit() {
      const { username, password, isRegistering } = this;
      if (isRegistering && password !== this.repeated) {
        return this.$store.commit("account/update", {
          error: "The passwords don't match.",
        });
      }
      this.isBusy = true;
      const isSuccessful = await this.$store.dispatch(
        isRegistering ? "account/register" : "account/login",
        { username, password },
      );
      this.isBusy = false;
      if (!isSuccessful) return;
      this.password = this.repeated = "";
      this.isRegistering = false;
    },
    manage({ username }, action) {
      const question = {
        block: "Block {name}?",
        delete: "Delete {name}?",
      }[action];
      if (question && !confirm(this.$t(question, { name: username }))) return;
      this.$store.dispatch("account/manage", { username, action });
    },
  },
};
</script>

<style lang="scss" scoped>
@import "../../vars.scss";

h3 {
  margin: 0 70px;
}
p {
  margin: 8px 0;
  max-width: 420px;
}
form,
label {
  display: flex;
  flex-direction: column;
}
input {
  font: inherit;
  color: var(--text);
  background: var(--ground);
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 5px 8px;
  margin-bottom: 8px;
}
form .button {
  font-size: inherit;
}
.button {
  text-align: center;
}
table {
  margin: 10px 0;
  width: 100%;
}
td {
  padding: 3px 8px;
  &.pending {
    color: #ffc857;
  }
  &.blocked {
    color: #ff9c9c;
  }
}
td button {
  font: inherit;
  color: var(--text);
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 5px;
  margin-left: 5px;
  cursor: pointer;
}
.error {
  color: #ff9c9c;
}
</style>
