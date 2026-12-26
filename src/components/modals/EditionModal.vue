<template>
  <Modal class="editions" v-if="modals.edition" @close="toggleModal('edition')">
    <div v-if="!isCustom">
      <h3>{{ $t("Select an edition:") }}</h3>
      <ul class="editions">
        <li
          v-for="edition in editions"
          class="edition"
          :class="['edition-' + edition.id]"
          :style="{
            backgroundImage: `url(${editionUrl(edition.id)})`
          }"
          :key="edition.id"
          @click="chooseEdition(edition)"
        >
          {{ edition.name }}
        </li>
        <li
          class="edition edition-custom"
          @click="isCustom = true"
          :style="{
            backgroundImage: `url(${editionUrl('custom')})`
          }"
        >
          {{ $t("Custom Script / Characters") }}
        </li>
      </ul>
    </div>
    <div class="custom" v-else>
      <h3>{{ $t("Load custom script / characters") }}</h3>
      <!-- search on botcscripts.com, the server asks for us -->
      <form class="search" @submit.prevent="search" v-if="account.user">
        <input
          ref="search"
          v-model="query"
          type="search"
          maxlength="100"
          :placeholder="$t('Search scripts on botcscripts.com')"
          :aria-label="$t('Search scripts on botcscripts.com')"
        />
        <button type="submit" class="button" :disabled="isSearching">
          <font-awesome-icon icon="search" />
          {{ $t(isSearching ? "Searching…" : "Search") }}
        </button>
      </form>
      <p class="hint" v-else>
        {{ $t("Log in to search scripts on botcscripts.com.") }}
      </p>
      <p class="error" v-if="searchError">{{ $tMessage(searchError) }}</p>
      <ul class="results" v-if="results">
        <li v-if="!results.length" class="empty">{{ $t("No scripts found.") }}</li>
        <li
          v-for="script in results"
          :key="script.id"
          :class="{ selected: selected === script }"
          @click="selected = selected === script ? null : script"
        >
          <span class="title">{{ script.name }}</span>
          <span class="details">
            {{ script.author ? $t("by {name}", { name: script.author }) + " · " : "" }}
            {{ script.type }} · {{
              $t("{count} characters", { count: script.characters })
            }}
            {{ script.version ? "· v" + script.version : "" }}
          </span>
          <span class="confirm" v-if="selected === script">
            <button
              type="button"
              class="button townsfolk"
              :disabled="isLoading"
              @click.stop="loadScript(script)"
            >
              <font-awesome-icon icon="check" />
              {{ $t(isLoading ? "Loading…" : "Load this script") }}
            </button>
            <a
              v-if="script.url"
              :href="script.url"
              target="_blank"
              rel="noopener"
              @click.stop
              >{{ $t("Show on botcscripts.com") }}</a
            >
          </span>
        </li>
      </ul>
      {{
        $t(
          "To play with a custom script, you need to select the characters you want to play with in the official"
        )
      }}
      <a href="https://script.bloodontheclocktower.com/" target="_blank"
        >{{ $t("Script Tool") }}</a
      >
      {{
        $t(
          'and then upload the generated "custom-list.json" either directly here or provide a URL to such a hosted JSON file.'
        )
      }}<br />
      <br />
      {{ $t("To play with custom characters, please read") }}
      <a
        href="https://github.com/bra1n/townsquare#custom-characters"
        target="_blank"
        >{{ $t("the documentation") }}</a
      >
      {{ $t("on how to write a custom character definition file.") }}
      <b>{{ $t("Only load custom JSON files from sources that you trust!") }}</b>
      <h3>{{ $t("Some popular custom scripts:") }}</h3>
      <p class="hint" v-if="!account.user">
        {{ $t("Log in to see the popular scripts of botcscripts.com.") }}
      </p>
      <p class="error" v-else-if="popularError">{{
        $tMessage(popularError)
      }}</p>
      <p class="hint" v-else-if="!popular">{{ $t("Loading…") }}</p>
      <ul class="scripts" v-else>
        <li
          v-for="script in popular"
          :key="script.url"
          :title="script.author ? $t('by {name}', { name: script.author }) : ''"
          @click="loadScript(script)"
        >
          {{ script.name }}{{ isTeensy ? " (Teensyville)" : "" }}&nbsp;<a
            class="external"
            :href="script.url"
            target="_blank"
            rel="noopener"
            :title="$t('Show on botcscripts.com')"
            :aria-label="$t('Show {name} on botcscripts.com', { name: script.name })"
            @click.stop
            >↗</a
          >
        </li>
      </ul>
      <input
        type="file"
        ref="upload"
        accept="application/json"
        @change="handleUpload"
      />
      <div class="button-group">
        <div class="button" @click="openUpload">
          <font-awesome-icon icon="file-upload" /> {{ $t("Upload JSON") }}
        </div>
        <div class="button" @click="promptURL">
          <font-awesome-icon icon="link" /> {{ $t("Enter URL") }}
        </div>
        <div class="button" @click="readFromClipboard">
          <font-awesome-icon icon="clipboard" /> {{ $t("Use JSON from Clipboard") }}
        </div>
        <div class="button" @click="isCustom = false">
          <font-awesome-icon icon="undo" /> {{ $t("Back") }}
        </div>
      </div>
    </div>
  </Modal>
</template>

<script>
import editionJSON from "../../editions.json";
import { mapGetters, mapMutations, mapState } from "vuex";
import Modal from "./Modal.vue";
import { editionUrl } from "../../images.js";

export default {
  components: {
    Modal
  },
  data: function() {
    return {
      editions: editionJSON,
      isCustom: false,
      query: "",
      results: null, // found scripts, null before the first search
      selected: null,
      isSearching: false,
      isLoading: false,
      searchError: "",
      popular: null, // popular scripts, null while they are loading
      popularError: ""
    };
  },
  computed: {
    // few seats are played with the small scripts
    isTeensy() {
      return this.players.length < 7;
    },
    // changes whenever other popular scripts are needed, empty for none
    popularType() {
      if (!this.modals.edition || !this.isCustom || !this.account.user) {
        return "";
      }
      return this.isTeensy ? "Teensyville" : "Full";
    },
    ...mapState(["modals", "account", "session"]),
    ...mapState("players", ["players"]),
    ...mapGetters("players", ["nonTravelers"])
  },
  watch: {
    popularType: "loadPopular"
  },
  methods: {
    editionUrl,
    async loadPopular(type) {
      this.popular = null;
      this.popularError = "";
      if (!type) return;
      try {
        const { scripts } = await this.request(
          "/api/scripts/popular?type=" + type
        );
        // seats may have changed in the meantime
        if (type === this.popularType) this.popular = scripts;
      } catch (e) {
        if (type === this.popularType) this.popularError = e.message;
      }
    },
    async search() {
      const query = this.query.trim();
      if (query.length < 2) {
        this.searchError = "Please enter at least 2 characters.";
        return;
      }
      this.isSearching = true;
      this.searchError = "";
      this.selected = null;
      try {
        const { scripts } = await this.request(
          "/api/scripts?search=" + encodeURIComponent(query)
        );
        this.results = scripts;
      } catch (e) {
        this.searchError = e.message;
      }
      this.isSearching = false;
    },
    async loadScript({ id, script: number, version }) {
      if (this.isLoading) return;
      this.isLoading = true;
      this.searchError = "";
      try {
        const { script } = await this.request(
          id
            ? "/api/script?id=" + id
            : `/api/script?script=${number}&version=${version}`
        );
        this.parseRoles(script.content);
        this.results = null;
        this.selected = null;
        this.query = "";
      } catch (e) {
        this.searchError = e.message;
      }
      this.isLoading = false;
    },
    async request(url) {
      let res;
      try {
        res = await fetch(url, { credentials: "same-origin" });
      } catch (e) {
        throw new Error("The server can't be reached.", { cause: e });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      return data;
    },
    openUpload() {
      this.$refs.upload.click();
    },
    handleUpload() {
      const file = this.$refs.upload.files[0];
      if (file && file.size) {
        const reader = new FileReader();
        reader.addEventListener("load", () => {
          try {
            const roles = JSON.parse(reader.result);
            this.parseRoles(roles);
          } catch (e) {
            alert(this.$t("Error reading custom script:") + " " + e.message);
          }
          this.$refs.upload.value = "";
        });
        reader.readAsText(file);
      }
    },
    promptURL() {
      const url = prompt(this.$t("Enter URL to a custom-script.json file"));
      if (url) {
        this.handleURL(url);
      }
    },
    async handleURL(url) {
      const res = await fetch(url);
      if (res && res.json) {
        try {
          const script = await res.json();
          this.parseRoles(script);
        } catch (e) {
          alert(this.$t("Error loading custom script:") + " " + e.message);
        }
      }
    },
    async readFromClipboard() {
      const text = await navigator.clipboard.readText();
      try {
        const roles = JSON.parse(text);
        this.parseRoles(roles);
      } catch (e) {
        alert(this.$t("Error reading custom script:") + " " + e.message);
      }
    },
    parseRoles(roles) {
      if (!roles || !roles.length) return;
      roles = roles.map(role => typeof role === "string" ? { id: role } : role);
      const metaIndex = roles.findIndex(({ id }) => id === "_meta");
      let meta = {};
      if (metaIndex > -1) {
        meta = roles.splice(metaIndex, 1).pop();
      }
      this.$store.commit("setCustomRoles", roles);
      this.$store.commit(
        "setEdition",
        Object.assign({}, meta, { id: "custom" })
      );
      // check for fabled and set those too, if present
      if (roles.some((role) => this.$store.state.fabled.has(role.id || role))) {
        const fabled = [];
        roles.forEach((role) => {
          if (this.$store.state.fabled.has(role.id || role)) {
            fabled.push(this.$store.state.fabled.get(role.id || role));
          }
        });
        this.$store.commit("players/setFabled", { fabled });
      }
      this.isCustom = false;
      this.chooseRoles();
    },
    chooseEdition(edition) {
      this.setEdition(edition);
      this.chooseRoles();
    },
    /** On to the characters, that dialog needs 5 players. */
    chooseRoles() {
      if (this.session.isSpectator || this.nonTravelers < 5) return;
      this.$store.commit("openModal", "roles");
    },
    ...mapMutations(["toggleModal", "setEdition"])
  }
};
</script>

<style scoped lang="scss">
ul.editions .edition {
  font-weight: 700;
  
  text-align: center;
  padding-top: 15%;
  background-position: center center;
  background-size: 100% auto;
  background-repeat: no-repeat;
  width: 30%;
  margin: 5px;
  font-size: 120%;
  text-shadow: -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000,
    1px 1px 0 #000, 0 0 5px rgba(0, 0, 0, 0.75);
  cursor: pointer;
  &:hover {
    color: var(--accent);
  }
}

.custom {
  text-align: center;
  // the search results make it long, the buttons must stay reachable
  max-height: calc(80vh - 40px);
  overflow-y: auto;
  padding: 0 4px;
  input[type="file"] {
    display: none;
  }
  .search {
    display: flex;
    gap: 8px;
    max-width: 560px;
    margin: 8px auto 4px;
    input {
      flex: 1;
      min-width: 0;
      padding: 8px 12px;
      font: inherit;
      color: var(--text);
      background: var(--ground);
      border: 1px solid var(--line);
      border-radius: 8px;
      &:focus {
        outline: none;
        border-color: var(--accent);
      }
    }
    .button {
      margin: 0;
    }
  }
  .hint,
  .error,
  .empty {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .error {
    color: #e5737a;
  }
  .results {
    display: block;
    max-width: 560px;
    max-height: 32vh;
    overflow-y: auto;
    margin: 6px auto 14px;
    padding: 0;
    list-style: none;
    text-align: left;
    border: 1px solid var(--line);
    border-radius: 10px;
    li {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      padding: 8px 12px;
      line-height: 1.3;
      cursor: pointer;
      border-bottom: 1px solid var(--line);
      &:last-child {
        border-bottom: 0;
      }
      &:hover .title {
        color: var(--accent);
      }
      &.selected {
        background: var(--raised);
      }
      &.empty {
        cursor: default;
      }
    }
    .title {
      font-weight: 700;
    }
    .details {
      color: var(--muted);
      font-size: 0.85rem;
    }
    .confirm {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-top: 6px;
      .button {
        margin: 0;
      }
      a {
        color: var(--muted);
        font-size: 0.85rem;
      }
    }
  }
  .scripts {
  // names from the site can be long, without any space
  overflow-wrap: anywhere;
    list-style-type: disc;
    font-size: 120%;
    cursor: pointer;
    display: block;
    width: max(50%, 220px);
    text-align: left;
    margin: 10px auto;
    li:hover {
      color: var(--accent);
    }
    .external {
      // easier to hit with a finger
      padding: 0 8px 0 4px;
      text-decoration: none;
    }
  }
}
</style>
