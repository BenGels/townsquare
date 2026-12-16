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
        :title="voice.video ? 'Turn camera off' : 'Turn camera on'"
      >
        <font-awesome-icon :icon="voice.video ? 'video' : 'video-slash'" />
      </button>
      <button @click="send('leave')" title="Leave voice">
        <font-awesome-icon icon="phone-slash" />
      </button>
    </div>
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
          :key="user.peer"
          :class="{ 'no-video': !user.video }"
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
          <button
            v-if="
              me &&
              me.room !== room.id &&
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
import { mapState } from "vuex";
import VoiceStream from "./VoiceStream";

export default {
  components: { VoiceStream },
  computed: {
    ...mapState(["session", "voice"]),
    ...mapState("players", ["players"]),
    me() {
      return this.voice.users.find(({ user }) => user === this.voice.self);
    },
    roomMates() {
      return this.voice.users.filter(({ room }) => room === this.me.room);
    },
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
      isOpen: window.innerWidth > window.innerHeight,
      secondsLeft: 0,
    };
  },
  watch: {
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
    nameOf({ playerId }) {
      if (playerId === "host") return "Storyteller";
      const player = this.players.find(({ id }) => id === playerId);
      return player ? player.name : "Guest";
    },
    nameOfUser(id) {
      const user = this.voice.users.find(({ user }) => user === id);
      return user ? this.nameOf(user) : "Somebody";
    },
    canInvite(user) {
      if (!this.me || user === this.me) return false;
      const isPublic = this.voice.rooms.some(({ id }) => id === this.me.room);
      return isPublic || user.room !== this.me.room;
    },
  },
};
</script>

<style scoped lang="scss">
@import "../vars.scss";

#voice {
  position: absolute;
  right: 10px;
  top: 60px;
  width: 280px;
  max-width: calc(100% - 20px);
  max-height: calc(100% - 100px);
  overflow-y: auto;
  padding: 8px;
  font-size: 75%;
  background: rgba(0, 0, 0, 0.7);
  border: 3px solid black;
  border-radius: 10px;
  z-index: 60;
  &.closed {
    width: 190px;
  }
}

h3,
h4 {
  display: flex;
  align-items: center;
  gap: 6px;
  span {
    flex-grow: 1;
    text-align: left;
  }
}
h3 {
  cursor: pointer;
  &:hover {
    color: red;
  }
  em {
    font-style: normal;
  }
}

button {
  font: inherit;
  color: white;
  background: #333;
  border: 1px solid #777;
  border-radius: 6px;
  padding: 2px 8px;
  cursor: pointer;
  &:hover:not(:disabled) {
    border-color: white;
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
  &.off {
    background: #6b1111;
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
  .recall {
    background: $townsfolk;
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
  border: 2px solid $townsfolk;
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
  background: #222;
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
    background: rgba(0, 0, 0, 0.6);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.room {
  padding: 5px;
  border-top: 1px solid #555;
  &.active {
    background: rgba(255, 255, 255, 0.12);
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
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  padding: 15px 35px;
  text-align: center;
  font-size: 1.5rem;
  background: rgba(0, 0, 0, 0.85);
  border: 3px solid $townsfolk;
  border-radius: 15px;
  pointer-events: none;
  strong {
    display: block;
    font-size: 5rem;
    line-height: 1.1;
  }
}
</style>
