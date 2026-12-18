<template>
  <Modal class="editions" v-if="modals.edition" @close="toggleModal('edition')">
    <div v-if="!isCustom">
      <h3>Select an edition:</h3>
      <ul class="editions">
        <li
          v-for="edition in editions"
          class="edition"
          :class="['edition-' + edition.id]"
          :style="{
            backgroundImage: `url(${require('../../assets/editions/' +
              edition.id +
              '.png')})`
          }"
          :key="edition.id"
          @click="setEdition(edition)"
        >
          {{ edition.name }}
        </li>
        <li
          class="edition edition-custom"
          @click="isCustom = true"
          :style="{
            backgroundImage: `url(${require('../../assets/editions/custom.png')})`
          }"
        >
          Custom Script / Characters
        </li>
      </ul>
    </div>
    <div class="custom" v-else>
      <h3>Load custom script / characters</h3>
      <!-- search on botcscripts.com, the server asks for us -->
      <form class="search" @submit.prevent="search" v-if="account.user">
        <input
          ref="search"
          v-model="query"
          type="search"
          maxlength="100"
          placeholder="Search scripts on botcscripts.com"
          aria-label="Search scripts on botcscripts.com"
        />
        <button type="submit" class="button" :disabled="isSearching">
          <font-awesome-icon icon="search" />
          {{ isSearching ? "Searching…" : "Search" }}
        </button>
      </form>
      <p class="hint" v-else>
        Log in to search scripts on botcscripts.com.
      </p>
      <p class="error" v-if="searchError">{{ searchError }}</p>
      <ul class="results" v-if="results">
        <li v-if="!results.length" class="empty">No scripts found.</li>
        <li
          v-for="script in results"
          :key="script.id"
          :class="{ selected: selected === script }"
          @click="selected = selected === script ? null : script"
        >
          <span class="title">{{ script.name }}</span>
          <span class="details">
            {{ script.author ? "by " + script.author + " · " : "" }}
            {{ script.type }} · {{ script.characters }} characters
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
              {{ isLoading ? "Loading…" : "Load this script" }}
            </button>
            <a
              v-if="script.url"
              :href="script.url"
              target="_blank"
              rel="noopener"
              @click.stop
              >Show on botcscripts.com</a
            >
          </span>
        </li>
      </ul>
      To play with a custom script, you need to select the characters you want
      to play with in the official
      <a href="https://script.bloodontheclocktower.com/" target="_blank"
        >Script Tool</a
      >
      and then upload the generated "custom-list.json" either directly here or
      provide a URL to such a hosted JSON file.<br />
      <br />
      To play with custom characters, please read
      <a
        href="https://github.com/bra1n/townsquare#custom-characters"
        target="_blank"
        >the documentation</a
      >
      on how to write a custom character definition file.
      <b>Only load custom JSON files from sources that you trust!</b>
      <h3>Some popular custom scripts:</h3>
      <ul class="scripts">
        <li
          v-for="(script, index) in scripts"
          :key="index"
          @click="handleURL(script[1])"
        >
          {{ script[0] }}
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
          <font-awesome-icon icon="file-upload" /> Upload JSON
        </div>
        <div class="button" @click="promptURL">
          <font-awesome-icon icon="link" /> Enter URL
        </div>
        <div class="button" @click="readFromClipboard">
          <font-awesome-icon icon="clipboard" /> Use JSON from Clipboard
        </div>
        <div class="button" @click="isCustom = false">
          <font-awesome-icon icon="undo" /> Back
        </div>
      </div>
    </div>
  </Modal>
</template>

<script>
import editionJSON from "../../editions";
import { mapMutations, mapState } from "vuex";
import Modal from "./Modal";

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
      scripts: [
        [
          "Deadly Penance Day",
          "https://gist.githubusercontent.com/bra1n/0337cc44c6fd2c44f7589256ed5486d2/raw/16be38fa3c01aaf49827303ac80577bdb52c0b25/penanceday.json"
        ],
        [
          "Catfishing 11.1",
          "https://gist.githubusercontent.com/bra1n/8a5ec41a7bbf945f6b7dfc1cef72b569/raw/a312ab93c2f302e0ef83c8b65a4e8e82760fda3a/catfishing.json"
        ],
        [
          "On Thin Ice (Teensyville)",
          "https://gist.githubusercontent.com/bra1n/8dacd9f2abc6f428331ea1213ab153f5/raw/0cacbcaf8ed9bddae0cca25a9ada97e9958d868b/on-thin-ice.json"
        ],
        [
          "Race To The Bottom (Teensyville)",
          "https://gist.githubusercontent.com/bra1n/63e1354cb3dc9d4032bcd0623dc48888/raw/5acb0eedcc0a67a64a99c7e0e6271de0b7b2e1b2/race-to-the-bottom.json"
        ],
        [
          "Frankenstein's Mayor by Ted (Teensyville)",
          "https://gist.githubusercontent.com/bra1n/32c52b422cc01b934a4291eeb81dbcee/raw/5bf770693bbf7aff5e86601c82ca4af3222f4ba6/Frankensteins_Mayor_by_Ted.json"
        ],
        [
          "Vigormortis High School (Teensyville)",
          "https://gist.githubusercontent.com/bra1n/1f65bd4a999524719d5dabe98c3c2d27/raw/22bbec6bf56a51a7459e5ae41ed47e41971c5445/VigormortisHighSchool.json"
        ]
      ]
    };
  },
  computed: mapState(["modals", "account"]),
  methods: {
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
    async loadScript({ id }) {
      this.isLoading = true;
      this.searchError = "";
      try {
        const { script } = await this.request("/api/script?id=" + id);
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
        throw new Error("The server can't be reached.");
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
            alert("Error reading custom script: " + e.message);
          }
          this.$refs.upload.value = "";
        });
        reader.readAsText(file);
      }
    },
    promptURL() {
      const url = prompt("Enter URL to a custom-script.json file");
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
          alert("Error loading custom script: " + e.message);
        }
      }
    },
    async readFromClipboard() {
      const text = await navigator.clipboard.readText();
      try {
        const roles = JSON.parse(text);
        this.parseRoles(roles);
      } catch (e) {
        alert("Error reading custom script: " + e.message);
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
    list-style-type: disc;
    font-size: 120%;
    cursor: pointer;
    display: block;
    width: 50%;
    text-align: left;
    margin: 10px auto;
    li:hover {
      color: var(--accent);
    }
  }
}
</style>
