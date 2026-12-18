<template>
  <div id="voice" :class="{ closed: !isOpen }">
    <h3 @click="isOpen = !isOpen">
      <font-awesome-icon icon="comments" />
      <span>Voice</span>
      <em v-if="voice.users.length">{{ voice.users.length }}</em>
      <font-awesome-icon :icon="isOpen ? 'times-circle' : 'plus-circle'" />
    </h3>

    <!-- always visible, even if the panel is closed -->
    <div class="invite" v-for="invite in voice.invites" :key="invite.id">
      {{ nameOfUser(invite.from) }} wants to talk in private
      <div class="buttons">
        <button @click="send('accept', { invite: invite.id })">Join</button>
        <button @click="send('decline', { invite: invite.id })">Not now</button>
      </div>
    </div>

    <div class="buttons">
      <button @click="$store.commit('openModal', 'devices')">
        <font-awesome-icon icon="cog" /> Camera &amp; microphone
      </button>
      <button
        v-if="session.sessionId"
        :class="{ unread: unreadCount }"
        @click="
          $store.commit('chat/open', firstUnread || conversations[0] || 'all')
        "
      >
        <font-awesome-icon icon="comment" /> Messages
        <em v-if="unreadCount">{{ unreadCount }}</em>
      </button>
    </div>
    <p v-if="!session.sessionId">Host or join a session to talk.</p>
    <div class="buttons" v-else-if="!voice.self">
      <button @click="send('join')" :disabled="voice.isJoining">
        {{ voice.isJoining ? "Connecting…" : "Join voice" }}
      </button>
    </div>
    <div class="buttons" v-else>
      <button
        @click="send('toggleAudio')"
        :class="{ off: !voice.audio }"
        :title="voice.audio ? 'Mute microphone' : 'Unmute microphone'"
      >
        <font-awesome-icon
          :icon="voice.audio ? 'microphone' : 'microphone-slash'"
        />
      </button>
      <button
        @click="send('toggleVideo')"
        :class="{ off: !voice.video }"
        :disabled="isCameraBlocked"
        :title="
          isCameraBlocked
            ? 'Cameras in the Town Square are off at night'
            : voice.video
            ? 'Turn camera off'
            : 'Turn camera on'
        "
      >
        <font-awesome-icon :icon="voice.video ? 'video' : 'video-slash'" />
      </button>
      <button @click="send('leave')" title="Leave voice">
        <font-awesome-icon icon="phone-slash" />
      </button>
    </div>
    <p v-if="voice.isVideoPaused">Your camera turns on again in the morning.</p>
    <p v-if="voice.self && voice.isNight" v-show="isOpen">
      Night: cameras in the Town Square are off, the corners are closed. Private
      talks are only possible with the Storyteller and others can't see them.
    </p>
    <p class="error" v-if="voice.error">{{ voice.error }}</p>

    <div class="buttons" v-if="session.sessionId && !session.isSpectator">
      <button v-if="!voice.recallEnd" class="recall" @click="send('recall')">
        <font-awesome-icon icon="bell" /> Call everyone back
      </button>
      <button v-else @click="send('cancelRecall')">Cancel countdown</button>
    </div>

    <!-- hidden instead of removed, otherwise closing the panel would mute -->
    <div class="content" v-show="isOpen">
      <div class="streams" v-if="me">
        <div
          class="stream"
          v-for="user in roomMates"
          :key="user.user"
          :class="{ 'no-video': !user.video, 'sound-only': isSoundOnly }"
        >
          <VoiceStream
            v-if="user === me ? voice.localStream : voice.streams[user.peer]"
            :stream="user === me ? voice.localStream : voice.streams[user.peer]"
            :muted="user === me"
          />
          <span>
            <font-awesome-icon v-if="!user.audio" icon="microphone-slash" />
            {{ nameOf(user) }}
          </span>
        </div>
      </div>

      <div
        class="room"
        v-for="room in rooms"
        :key="room.id"
        :class="{ active: me && me.room === room.id }"
      >
        <h4>
          <font-awesome-icon :icon="room.isPrivate ? 'lock' : 'volume-up'" />
          <span>{{ room.name }}</span>
          <small v-if="isClosed(room)">Closed at night</small>
          <button
            v-if="
              me &&
              me.room !== room.id &&
              !isClosed(room) &&
              (!room.isPrivate || !session.isSpectator)
            "
            @click="send('move', { room: room.id })"
          >
            Enter
          </button>
        </h4>
        <ul>
          <li v-for="user in room.users" :key="user.user">
            <span>{{ nameOf(user) }}</span>
            <font-awesome-icon v-if="!user.audio" icon="microphone-slash" />
            <button
              v-if="canInvite(user)"
              :disabled="voice.invited.includes(user.user)"
              @click="send('invite', { user: user.user })"
            >
              {{ voice.invited.includes(user.user) ? "Asked" : "Whisper" }}
            </button>
          </li>
        </ul>
      </div>
    </div>

    <transition name="blur">
      <div class="countdown" v-if="voice.recallEnd" role="status">
        <strong>{{ secondsLeft }}</strong>
        Return to the Town Square
      </div>
    </transition>
  </div>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import VoiceStream from "./VoiceStream";
import playChime from "../chime";

export default {
  components: { VoiceStream },
  computed: {
    // in the Town Square, pictures are only shown next to the seats
    isSoundOnly() {
      return !!this.me && this.me.room === "square";
    },
    ...mapState(["grimoire", "session", "voice"]),
    ...mapState("players", ["players"]),
    ...mapGetters("chat", ["conversations", "unreadCount"]),
    firstUnread() {
      return this.conversations.find(
        (key) => this.$store.state.chat.unread[key],
      );
    },
    ...mapGetters("voice", [
      "me",
      "roomMates",
      "nameOf",
      "canInvite",
      "isCameraBlocked",
    ]),
    rooms() {
      const { rooms, users } = this.voice;
      const usersIn = (id) => users.filter(({ room }) => room === id);
      const privateRooms = [...new Set(users.map(({ room }) => room))]
        .filter((id) => !rooms.some((room) => room.id === id))
        .map((id) => ({ id, name: "Private talk", isPrivate: true }));
      return [...rooms, ...privateRooms].map((room) => ({
        ...room,
        users: usersIn(room.id),
      }));
    },
  },
  data() {
    return {
      isOpen: window.innerWidth > 900, // always open on large screens
      secondsLeft: 0,
    };
  },
  watch: {
    // the list is sent again with every change, so look for new invitations
    "voice.invites"(invites, previous) {
      const isNew = ({ id }) => !previous.some((invite) => invite.id === id);
      if (!this.grimoire.isMuted && invites.some(isNew)) playChime();
    },
    "voice.recallEnd"(end) {
      clearInterval(this.timer);
      if (!end) return;
      const tick = () => {
        this.secondsLeft = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      };
      tick();
      this.timer = setInterval(tick, 200);
    },
  },
  beforeDestroy() {
    clearInterval(this.timer);
  },
  methods: {
    send(action, params) {
      this.$store.commit("voice/command", { action, ...params });
    },
    // players see each other at their seats, so only the sound is needed here
    // the corners can't be entered at night
    isClosed({ id, isPrivate }) {
      return this.voice.isNight && !isPrivate && id !== "square";
    },
    nameOfUser(id) {
      const user = this.voice.users.find(({ user }) => user === id);
      return user ? this.nameOf(user) : "Somebody";
    },
  },
};
</script>

<style scoped lang="scss">
@import "../vars.scss";

#voice {
  position: absolute;
  right: 0;
  top: var(--bar);
  bottom: 0;
  width: var(--side);
  overflow-y: auto;
  padding: 16px;
  font-size: 0.95rem;
  background: var(--surface);
  border-left: 1px solid var(--line);
  z-index: 60;
}

h3,
h4 {
  display: flex;
  align-items: center;
  gap: 8px;
  span {
    flex-grow: 1;
    text-align: left;
  }
}
h3 {
  margin-bottom: 10px;
  font-size: 1.25rem;
  em {
    font-style: normal;
    color: var(--muted);
  }
  > svg:last-child {
    display: none;
  }
}

button {
  font: inherit;
  color: var(--text);
  background: var(--raised);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 2px 8px;
  cursor: pointer;
  &:hover:not(:disabled) {
    border-color: var(--accent);
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
  &.off {
    background: #7a2d31;
    border-color: var(--danger);
  }
}
.buttons {
  display: flex;
  gap: 5px;
  margin: 6px 0;
  button {
    flex-grow: 1;
    padding: 5px 8px;
  }
  .unread {
    border-color: var(--accent);
  }
  em {
    margin-left: 4px;
    padding: 0 6px;
    font-style: normal;
    font-weight: 700;
    color: var(--on-accent);
    background: var(--accent);
    border-radius: 8px;
  }
  .recall {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
}
p {
  margin: 5px 0;
}
.error {
  color: #ff9c9c;
}
.invite {
  margin: 6px 0;
  padding: 6px;
  border: 2px solid var(--accent);
  border-radius: 6px;
}

.streams {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
  margin: 8px 0;
}
.stream {
  aspect-ratio: 4 / 3;
  overflow: hidden;
  background: var(--ground);
  border-radius: 6px;
  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  &.no-video video {
    opacity: 0;
  }
  span {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 1px 5px;
    background: rgba(20, 33, 43, 0.75);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.room {
  padding: 8px;
  border-top: 1px solid var(--line);
  &.active {
    background: var(--raised);
    border-radius: 8px;
  }
  h4 {
    font-family: inherit;
    letter-spacing: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 0 2px 20px;
    span {
      flex-grow: 1;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
}

.countdown {
  position: fixed;
  left: calc(50% - var(--side) / 2); // middle of the square
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 15px 35px;
  text-align: center;
  font-size: 1.5rem;
  background: var(--surface);
  border: 3px solid var(--accent);
  border-radius: 15px;
  pointer-events: none;
  strong {
    display: block;
    font-size: 5rem;
    line-height: 1.1;
  }
}

// hidden without "display: none", which could stop the sound
.stream.sound-only {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

@media (min-width: 901px) {
  .content {
    display: block !important;
  }
}

// small screens: a drawer at the bottom
@media (max-width: 900px) {
  #voice {
    left: 0;
    top: auto;
    width: auto;
    max-height: 65%;
    padding: 10px 14px;
    border-left: 0;
    border-top: 1px solid var(--line);
    border-radius: 14px 14px 0 0;
  }
  h3 {
    cursor: pointer;
    margin-bottom: 4px;
    > svg:last-child {
      display: block;
    }
  }
}
</style>
