<template>
  <section id="chat">
    <header>
      <font-awesome-icon icon="comment" />
      <select
        :value="chat.conversation"
        @change="$store.commit('chat/open', $event.target.value)"
        :title="$t('Conversation')"
      >
        <option v-for="key in options" :key="key" :value="key">
          {{ titleOf(key)
          }}{{ chat.unread[key] ? ` (${chat.unread[key]})` : "" }}
        </option>
      </select>
      <em
        v-if="unreadElsewhere"
        class="unread"
        :title="
          $t('{count} new in other conversations', { count: unreadElsewhere })
        "
        >{{ unreadElsewhere }}</em
      >
      <button
        v-if="chat.conversation !== everybody"
        type="button"
        :title="$t('Back to the messages for everybody')"
        @click="close"
      >
        <font-awesome-icon icon="times" />
      </button>
    </header>
    <ol ref="list">
      <li v-if="!messages.length" class="empty">
        {{
          $t(
            isPublic
              ? "Everybody can read this."
              : isOwn
              ? "Only you two can read this, and the Storyteller."
              : "No messages yet.",
          )
        }}
      </li>
      <li
        v-for="(message, index) in messages"
        :key="index"
        :class="{ own: message.from === own }"
      >
        <small v-if="message.from !== own">
          {{ nameOf(message.from) }}
        </small>
        <span>{{ message.text }}</span>
      </li>
    </ol>
    <form v-if="isOwn" @submit.prevent="send">
      <input
        ref="input"
        v-model="text"
        maxlength="500"
        :placeholder="$t('Write a message')"
        autocomplete="off"
      />
      <button type="submit" :disabled="!text.trim()" :title="$t('Send')">
        <font-awesome-icon icon="paper-plane" />
      </button>
    </form>
    <p v-else class="hint">{{ $t("You are reading along.") }}</p>
  </section>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import { EVERYBODY, keyOfMessage, ownChatId } from "../store/modules/chat.js";

/** Written messages between two people, or for everybody. */
export default {
  data() {
    return { text: "" };
  },
  computed: {
    ...mapState(["chat", "session"]),
    everybody: () => EVERYBODY,
    // new messages in the conversations that are not open
    unreadElsewhere() {
      return Object.values(this.chat.unread).reduce((a, b) => a + b, 0);
    },
    ...mapState("players", ["players"]),
    ...mapGetters("chat", ["conversations"]),
    own() {
      return ownChatId(this.$store.state);
    },
    isPublic() {
      return this.chat.conversation === EVERYBODY;
    },
    isOwn() {
      const key = this.chat.conversation;
      return key === EVERYBODY || key.split("|").includes(this.own);
    },
    messages() {
      const key = this.chat.conversation;
      return this.chat.messages.filter(
        (message) => keyOfMessage(message) === key,
      );
    },
    // everybody first, then the conversations so far and the one that is open
    options() {
      const keys = this.conversations.filter((key) => key !== EVERYBODY);
      if (![EVERYBODY, ...keys].includes(this.chat.conversation)) {
        keys.unshift(this.chat.conversation);
      }
      return [EVERYBODY, ...keys];
    },
  },
  created() {
    if (!this.chat.conversation) this.$store.commit("chat/open", EVERYBODY);
  },
  watch: {
    // the messages for everybody are open unless another conversation is
    "chat.conversation"(key) {
      if (!key) this.$store.commit("chat/open", EVERYBODY);
      else if (key !== EVERYBODY) this.focus();
    },
    messages() {
      this.$nextTick(() => {
        const { list } = this.$refs;
        if (list) list.scrollTop = list.scrollHeight;
      });
    },
  },
  methods: {
    nameOf(id) {
      if (id === "host") return this.$t("Storyteller");
      if (id === this.own) return this.$t("You");
      const player = this.players.find((player) => player.id === id);
      return player ? player.name : this.$t("Somebody who left");
    },
    titleOf(key) {
      if (key === EVERYBODY) return this.$t("Everybody");
      const ids = key.split("|");
      const others = ids.filter((id) => id !== this.own);
      return others.length === 1
        ? this.nameOf(others[0])
        : others.map(this.nameOf).join(" & ");
    },
    focus() {
      this.$nextTick(() => this.$refs.input && this.$refs.input.focus());
    },
    send() {
      const text = this.text.trim();
      if (!text) return;
      this.$store.commit("chat/send", text);
      this.text = "";
    },
    close() {
      this.$store.commit("chat/close");
    },
  },
};
</script>

<style scoped lang="scss">
#chat {
  flex: 0 0 auto;
  height: min(340px, 42%);
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--line);
  overflow: hidden;
}
@media (max-width: 900px) {
  #chat {
    height: 220px;
  }
}
header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
  select {
    flex: 1;
    min-width: 0;
    padding: 4px 6px;
    font: inherit;
    font-weight: 600;
    color: var(--text);
    background: var(--raised);
    border: 1px solid var(--line);
    border-radius: 8px;
  }
}
.unread {
  padding: 1px 7px;
  font-style: normal;
  font-weight: 700;
  font-size: 0.8rem;
  color: var(--on-accent);
  background: var(--accent);
  border-radius: 8px;
}
button {
  display: grid;
  place-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  color: var(--text);
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 8px;
  cursor: pointer;
  &:hover:not(:disabled) {
    border-color: var(--accent);
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
}
ol {
  flex: 1;
  min-height: 80px;
  margin: 0;
  padding: 10px;
  list-style: none;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
li {
  max-width: 80%;
  align-self: flex-start;
  display: flex;
  flex-direction: column;
  small {
    color: var(--muted);
    font-size: 0.75rem;
  }
  span {
    padding: 6px 10px;
    background: var(--raised);
    border-radius: 12px 12px 12px 4px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  &.own {
    align-self: flex-end;
    align-items: flex-end;
    span {
      color: var(--on-accent);
      background: var(--accent);
      border-radius: 12px 12px 4px 12px;
    }
  }
  &.empty {
    max-width: none;
    align-self: center;
    color: var(--muted);
    font-size: 0.85rem;
    text-align: center;
  }
}
form {
  display: flex;
  gap: 8px;
  padding: 8px 10px;
  border-top: 1px solid var(--line);
  input {
    flex: 1;
    min-width: 0;
    padding: 6px 10px;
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
}
.hint {
  margin: 0;
  padding: 8px 10px;
  color: var(--muted);
  font-size: 0.85rem;
  border-top: 1px solid var(--line);
}
</style>
