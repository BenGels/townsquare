const state = () => ({
  user: null, // {username, isAdmin}
  accounts: [], // all accounts, admin only
  error: "",
  message: "",
});

async function request(path, body) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body && JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "Server not available.");
  return result;
}

// run a request and show its error, returns whether it was successful
async function attempt(commit, task) {
  commit("update", { error: "", message: "" });
  try {
    await task();
    return true;
  } catch (err) {
    commit("update", { error: err.message });
    return false;
  }
}

const getters = {
  pendingCount: ({ accounts }) =>
    accounts.filter(({ status }) => status === "pending").length,
};

const actions = {
  async load({ commit, dispatch }) {
    try {
      commit("update", { user: (await request("account")).account });
      await dispatch("loadAccounts");
    } catch (err) {
      commit("update", { user: null, accounts: [] });
    }
  },
  async loadAccounts({ commit, state }) {
    const isAdmin = state.user && state.user.isAdmin;
    commit("update", {
      accounts: isAdmin ? (await request("admin/accounts")).accounts : [],
    });
  },
  login: ({ commit, dispatch }, credentials) =>
    attempt(commit, async () => {
      commit("update", { user: (await request("login", credentials)).account });
      await dispatch("loadAccounts");
    }),
  register: ({ commit }, credentials) =>
    attempt(commit, async () => {
      await request("register", credentials);
      commit("update", {
        message:
          "Thank you! You can log in once an admin approved your account.",
      });
    }),
  changePassword: ({ commit }, passwords) =>
    attempt(commit, async () => {
      await request("password", passwords);
      commit("update", {
        message: "Your password has been changed. Other devices are logged out.",
      });
    }),
  logout: ({ commit }) =>
    attempt(commit, async () => {
      await request("logout", {});
      commit("update", { user: null, accounts: [] });
    }),
  manage: ({ commit }, change) =>
    attempt(commit, async () => {
      commit("update", await request("admin/accounts", change));
    }),
};

const mutations = {
  update(state, changes) {
    Object.assign(state, changes);
  },
};

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations,
};
