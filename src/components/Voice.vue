<template>
  <div id="voice" :class="{ closed: !isOpen }">
    <div class="top">
      <h3 @click="isOpen = !isOpen">
        <font-awesome-icon icon="comments" />
        <span>{{ $t("Voice") }}</span>
        <em v-if="voice.users.length">{{ voice.users.length }}</em>
        <font-awesome-icon :icon="isOpen ? 'times-circle' : 'plus-circle'" />
      </h3>

      <!-- always visible, even if the panel is closed -->
      <div class="invite" v-for="invite in voice.invites" :key="invite.id">
        {{
          $t("{name} wants to talk in private", {
            name: nameOfUser(invite.from),
          })
        }}
        <div class="buttons">
          <button @click="send('accept', { invite: invite.id })">{{ $t("Join") }}</button>
          <button @click="send('decline', { invite: invite.id })">
            {{ $t("Not now") }}
          </button>
        </div>
      </div>

      <p v-if="!session.sessionId">{{ $t("Host or join a session to talk.") }}</p>
      <p v-else-if="!voice.self && session.isSpectator && !isSeated">
        {{ $t("Claim a seat to join the voice chat.") }}
      </p>
      <p v-else-if="voice.isJoining">{{ $t("Connecting…") }}</p>
      <p v-if="voice.isVideoPaused">
        {{ $t("Your camera turns on again in the morning.") }}
      </p>
      <p v-if="voice.self && voice.isNight" v-show="isOpen">
        {{ $t("Night: cameras in the Town Square are off, the corners are closed. Private talks are only possible with the Storyteller and others can't see them.") }}
      </p>
      <p class="error" v-if="voice.error">{{ $tMessage(voice.error) }}</p>

      <div class="buttons" v-if="session.sessionId && !session.isSpectator">
        <button v-if="!voice.recallEnd" class="recall" @click="send('recall')">
          <font-awesome-icon icon="bell" /> {{ $t("Call everyone back") }}
        </button>
        <button v-else @click="send('cancelRecall')">{{ $t("Cancel countdown") }}</button>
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
              :stream="
                user === me ? voice.localStream : voice.streams[user.peer]
              "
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
            <span>{{ $t(room.name) }}</span>
            <small v-if="isClosed(room)">{{ $t("Closed at night") }}</small>
            <button
              v-if="
                me &&
                me.room !== room.id &&
                !isClosed(room) &&
                (!room.isPrivate || !session.isSpectator)
              "
              @click="send('move', { room: room.id })"
            >
              {{ $t("Enter") }}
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
                {{ $t(voice.invited.includes(user.user) ? "Asked" : "Whisper") }}
              </button>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- written messages, for everybody by default -->
    <Chat v-if="session.sessionId" v-show="isOpen" ref="chat" />

    <transition name="blur">
      <div class="countdown" v-if="voice.recallEnd" role="status">
        <strong>{{ secondsLeft }}</strong>
        {{ $t("Return to the Town Square") }}
      </div>
    </transition>
  </div>
</template>

<script>
import { mapGetters, mapState } from "vuex";
import VoiceStream from "./VoiceStream.vue";
import Chat from "./Chat.vue";
import playChime from "../chime.js";

export default {
  components: { VoiceStream, Chat },
  computed: {
    // in the Town Square, pictures are only shown next to the seats
    isSoundOnly() {
      return !!this.me && this.me.room === "square";
    },
    ...mapState(["grimoire", "session", "voice"]),
    ...mapState("players", ["players"]),
    isSeated() {
      const { playerId } = this.session;
      return this.players.some(({ id }) => id && id === playerId);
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
  created() {
    // writing to somebody needs the panel, which is closed on phones, also if
    // that conversation was the last one
    this.unsubscribe = this.$store.subscribeAction(({ type }) => {
      if (type !== "chat/openWith") return;
      this.isOpen = true;
      this.$nextTick(() => this.$refs.chat?.focus());
    });
  },
  beforeUnmount() {
    this.unsubscribe();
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
      return user ? this.nameOf(user) : this.$t("Somebody");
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
  display: flex;
  flex-direction: column;
  font-size: 0.95rem;
  background: var(--surface);
  border-left: 1px solid var(--line);
  z-index: 60;
}
.top {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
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
    border-left: 0;
    border-top: 1px solid var(--line);
    border-radius: 14px 14px 0 0;
  }
  .top {
    padding: 10px 14px;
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
