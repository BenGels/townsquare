import VoiceClient from "./voiceClient.js";
import { EVERYBODY, keyOf, ownChatId } from "./modules/chat.js";
import playChime from "../chime.js";
import { alignmentOf, isOrganGrinderActive, votesTwice } from "../votes.js";
import { t, tMessage } from "../i18n/index.js";

const LINE_DURATION = 3000; // how long others see that two players write
// a seat is freed when its player hasn't been seen for this long; browsers
// slow down or stop pages in the background, so this has to be generous
const SEAT_TIMEOUT = 5 * 60 * 1000;
// names like "Seat 2" belong to the seat, not to the person on it
const SEAT_NAME = /^\s*(seat|platz|sitz|player|spieler)?\s*\d+\s*$/i;
const MAX_NAME = 40;
const SEAT_KEY = "seat"; // the seat this browser had, to take it back
/**
 * The secret key of this browser. The server makes the public player ID from
 * it, so nobody else can connect as this player.
 */
function playerKey() {
  let key = localStorage.getItem("playerKey");
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.setItem("playerKey", key);
  }
  return key;
}
// a player who took over as Storyteller connects with this token
const hostTokenKey = (channel) => "hostToken:" + channel;

/** the seat remembered for a session: { channel, name } or null */
function rememberedSeat(channel) {
  try {
    const seat = JSON.parse(localStorage.getItem(SEAT_KEY));
    return seat && seat.channel === channel ? seat : null;
  } catch (e) {
    return null;
  }
}

class LiveSession {
  constructor(store) {
    // by default, the live session server also serves this page
    this._wss =
      import.meta.env.VITE_LIVE_URL ||
      window.location.origin.replace(/^http/, "ws") + "/";
    this._socket = null;
    this._isSpectator = true;
    this._gamestate = [];
    this._store = store;
    this._pingInterval = 30 * 1000; // 30 seconds between pings
    this._pingTimer = null;
    this._reconnectTimer = null;
    this._players = {}; // map of players connected to a session
    this._pings = {}; // map of player IDs to ping
    this.voice = new VoiceClient(store, this._send.bind(this));
    this._reclaimPending = false; // take the seat back with the next gamestate
    this._channel = "";
    document.addEventListener("visibilitychange", () => this._onVisible());
    // reconnect to previous session
    if (this._store.state.session.sessionId) {
      this.connect(this._store.state.session.sessionId);
    }
  }

  /**
   * Open a new session for the passed channel.
   * @param channel
   * @private
   */
  _open(channel) {
    this.disconnect();
    this._channel = channel;
    const token = localStorage.getItem(hostTokenKey(channel));
    this._socket = new WebSocket(
      this._wss +
        channel +
        "/" +
        (this._isSpectator ? "player" : "host") +
        "?key=" +
        playerKey() +
        (!this._isSpectator && token ? "&token=" + token : ""),
    );
    this._socket.addEventListener("message", this._handleMessage.bind(this));
    this._socket.onclose = (err) => {
      this._socket = null;
      clearInterval(this._pingTimer);
      this._pingTimer = null;
      if (err.code === 4401) {
        // only approved accounts can host
        this._store.commit("session/setSessionId", "");
        this._store.dispatch("account/load");
        this._store.commit("account/update", { error: err.reason });
        this._store.commit("openModal", "account");
      } else if (err.code !== 1000) {
        this._store.commit("session/setWaiting", err.code === 4404);
        this.voice.onInterrupted();
        // connection interrupted, reconnect after 3 seconds
        this._store.commit("session/setReconnecting", true);
        this._reconnectTimer = setTimeout(
          () => this.connect(channel),
          3 * 1000,
        );
      } else {
        this.voice.reset();
        this._store.commit("session/setSessionId", "");
        if (err.reason) alert(tMessage(err.reason));
      }
    };
  }

  /**
   * Send a message through the socket.
   * @param command
   * @param params
   * @private
   */
  _send(command, params) {
    if (this._socket && this._socket.readyState === 1) {
      this._socket.send(JSON.stringify([command, params]));
    }
  }

  /**
   * Send a message directly to a single playerId, if provided.
   * Otherwise broadcast it.
   * @param playerId player ID or "host", optional
   * @param command
   * @param params
   * @private
   */
  _sendDirect(playerId, command, params) {
    if (playerId) {
      this._send("direct", { [playerId]: [command, params] });
    } else {
      this._send(command, params);
    }
  }

  /**
   * The server accepted the connection and told us our player ID.
   * @private
   */
  _onWelcome({ playerId }) {
    this._store.commit("session/setPlayerId", playerId);
    if (this._isSpectator) {
      this._reclaimPending = true;
      this._sendDirect(
        "host",
        "getGamestate",
        this._store.state.session.playerId,
      );
    } else {
      // players on a seat count as there until they are silent for too long,
      // so a Storyteller who reloads or takes over doesn't free every seat
      const now = new Date().getTime();
      this._store.state.players.players.forEach(({ id }) => {
        if (id && !this._players[id]) this._players[id] = now;
      });
      this.sendGamestate();
      this.setIsNight();
    }
    this._ping();
    this.voice.onOpen();
    this.autoJoinVoice();
  }

  /**
   * The Storyteller and every player on a seat are in voice, at first with
   * microphone and camera turned off.
   */
  autoJoinVoice() {
    const { session, players } = this._store.state;
    const isIn =
      !!session.sessionId &&
      (!session.isSpectator ||
        players.players.some(({ id }) => id && id === session.playerId));
    if (isIn) this.voice.command({ action: "join", silent: true });
  }

  /**
   * Send a ping message with player ID and ST flag.
   * @private
   */
  _ping() {
    this._handlePing();
    this._send("ping", [
      this._isSpectator
        ? this._store.state.session.playerId
        : Object.keys(this._players).length,
      "latency",
    ]);
    clearTimeout(this._pingTimer);
    this._pingTimer = setTimeout(this._ping.bind(this), this._pingInterval);
  }

  /**
   * Handle an incoming socket message.
   * @param data
   * @private
   */
  _handleMessage({ data }) {
    let command, params;
    try {
      [command, params] = JSON.parse(data);
    } catch (err) {
      console.log("unsupported socket message", data);
    }
    this._store.commit("session/setWaiting", false);
    switch (command) {
      case "welcome":
        this._onWelcome(params);
        break;
      case "getGamestate":
        this.sendGamestate(params);
        break;
      case "edition":
        this._updateEdition(params);
        break;
      case "fabled":
        this._updateFabled(params);
        break;
      case "gs":
        this._updateGamestate(params);
        break;
      case "player":
        this._updatePlayer(params);
        break;
      case "claim":
        this._updateSeat(params);
        break;
      case "ping":
        this._handlePing(params);
        break;
      case "nomination":
        if (!this._isSpectator) return;
        if (!params) {
          // create vote history record
          this._store.commit(
            "session/addHistory",
            this._store.state.players.players,
          );
        }
        this._store.commit("session/nomination", { nomination: params });
        break;
      case "swap":
        if (!this._isSpectator) return;
        this._store.commit("players/swap", params);
        break;
      case "move":
        if (!this._isSpectator) return;
        this._store.commit("players/move", params);
        break;
      case "remove":
        if (!this._isSpectator) return;
        this._store.commit("players/remove", params);
        break;
      case "marked":
        if (!this._isSpectator) return;
        this._store.commit("session/setMarkedPlayer", params);
        break;
      case "isNight":
        if (!this._isSpectator) return;
        this._store.commit("toggleNight", params);
        break;
      case "nightCount":
        if (!this._isSpectator) return;
        this._store.commit("setNightCount", params);
        break;
      case "isVoteHistoryAllowed":
        if (!this._isSpectator) return;
        this._store.commit("session/setVoteHistoryAllowed", params);
        this._store.commit("session/clearVoteHistory");
        break;
      case "votingSpeed":
        if (!this._isSpectator) return;
        this._store.commit("session/setVotingSpeed", params);
        break;
      case "clearVoteHistory":
        if (!this._isSpectator) return;
        this._store.commit("session/clearVoteHistory");
        break;
      case "isVoteInProgress":
        if (!this._isSpectator) return;
        this._store.commit("session/setVoteInProgress", params);
        break;
      case "vote":
        this._handleVote(params);
        break;
      case "lock":
        this._handleLock(params);
        break;
      case "bye":
        this._handleBye(params);
        break;
      case "hostVacant":
        if (!this._isSpectator) return;
        this._store.commit("session/setHostVacant", !!params);
        break;
      case "hostGranted":
        this._becomeStoryteller(params);
        break;
      case "hostTaken":
        this._store.commit("session/setHostVacant", false);
        alert(t("Somebody else became the Storyteller."));
        break;
      case "giveToken":
        this._handleGiveToken(params);
        break;
      case "unseated":
        // the Storyteller emptied the seat on purpose
        if (this._isSpectator) this.forgetSeat();
        break;
      case "rename":
        this._handleRename(params);
        break;
      case "pronouns":
        this._updatePlayerPronouns(params);
        break;
      case "voiceState":
        this.voice.handleState(params);
        break;
      case "voiceSignal":
        this.voice.handleSignal(params);
        break;
      case "chat":
        this._handleChat(params);
        break;
      case "chatLine":
        this._handleChatLine(params);
        break;
      case "info":
        if (!this._isSpectator) return;
        this._handleInfo(params);
        break;
      case "infoSeen":
        if (this._isSpectator) return;
        this._store.commit("info/seen", params || {});
        break;
      case "newRound":
        // the notes about the last game are no longer of use
        if (!this._isSpectator) return;
        this._store.commit("session/setOutcome", null);
        this._store.dispatch("players/clearRoles");
        break;
      case "reveal":
        this._handleReveal(params);
        break;
      case "winner":
        if (!this._isSpectator) return;
        this._store.commit("session/setOutcome", params);
        break;
      case "infoReply":
        if (this._isSpectator) return;
        this._handleInfoReply(params);
        break;
    }
  }

  /** Our own ID as used in messages. */
  get _chatId() {
    return ownChatId(this._store.state);
  }

  /** Whether two players sit next to each other. */
  _areNeighbours(a, b) {
    const { players } = this._store.state.players;
    const seat = (id) => players.findIndex((player) => player.id === id);
    const [first, second] = [seat(a), seat(b)];
    if (first < 0 || second < 0 || first === second) return false;
    const distance = Math.abs(first - second);
    return distance === 1 || distance === players.length - 1;
  }

  sendChat(text) {
    const { conversation } = this._store.state.chat;
    if (conversation === EVERYBODY) {
      this._send("chat", { to: EVERYBODY, text });
      return;
    }
    const [a, b] = conversation.split("|");
    const own = this._chatId;
    if (a !== own && b !== own) return; // only reading along
    this._send("chat", { to: a === own ? b : a, text });
  }

  _handleChat({ from, to, text, at } = {}) {
    if (typeof text !== "string") return;
    const own = this._chatId;
    if (to === EVERYBODY) {
      // public messages only show up as unread, without a sound
      const isOwn = from === own;
      this._store.commit("chat/add", { from, to, text, at, isOwn });
      return;
    }
    const isWithHost = from === "host" || to === "host";
    // the server does not know the seats, so only neighbours are accepted here
    if (own !== "host" && !isWithHost && !this._areNeighbours(from, to)) {
      return;
    }
    const isOwn = from === own;
    this._store.commit("chat/add", { from, to, text, at, isOwn });
    if (to !== own) return; // our own copy, or reading along as storyteller
    const key = keyOf(from, to);
    const { conversation } = this._store.state.chat;
    if (!conversation) this._store.commit("chat/open", key);
    if (conversation !== key || document.hidden) playChime();
  }

  /** Information from the Storyteller, shown until the player has seen it. */
  _handleInfo({ id, items, at } = {}) {
    if (typeof id !== "string" || !Array.isArray(items)) return;
    this._store.commit("info/receive", { id, items, at });
    if (!this._store.state.grimoire.isMuted) playChime();
  }

  sendInfo({ to, id, items }) {
    if (this._isSpectator) return;
    this._send("info", { to, id, items });
  }

  /** A player answered the Storyteller's information. */
  _handleInfoReply({ from, id, items, at } = {}) {
    if (typeof from !== "string" || !Array.isArray(items)) return;
    this._store.commit("info/reply", { from, id, items, at });
    if (!this._store.state.grimoire.isMuted) playChime();
  }

  sendInfoReply({ id, items }) {
    if (!this._isSpectator || !id) return;
    this._send("infoReply", { id, items });
  }

  sendInfoSeen(id) {
    if (!this._isSpectator || !id) return;
    this._send("infoSeen", { id });
  }

  _handleChatLine({ from, to } = {}) {
    if (!this._areNeighbours(from, to)) return;
    this._store.commit("chat/addLine", { from, to });
    const { id } = this._store.state.chat.lines.slice(-1)[0];
    setTimeout(() => this._store.commit("chat/removeLine", id), LINE_DURATION);
  }

  /**
   * Connect to a new live session, either as host or spectator.
   * @param channel
   */
  connect(channel) {
    this._pings = {};
    this._store.commit("session/setPlayerCount", 0);
    this._store.commit("session/setPing", 0);
    this._store.commit("session/setHostVacant", false);
    this._isSpectator = this._store.state.session.isSpectator;
    this._open(channel);
  }

  /**
   * Close the current session, if any.
   */
  disconnect() {
    this._pings = {};
    this._store.commit("session/setPlayerCount", 0);
    this._store.commit("session/setPing", 0);
    this._store.commit("session/setReconnecting", false);
    clearTimeout(this._reconnectTimer);
    if (this._socket) {
      if (this._isSpectator) {
        this._sendDirect("host", "bye", this._store.state.session.playerId);
        this.forgetSeat();
      }
      this.voice.reset();
      this._store.commit("chat/reset");
      this._store.commit("info/reset");
      // the old connection must not take the session along when it closes
      this._socket.onclose = null;
      clearTimeout(this._pingTimer);
      this._pingTimer = null;
      this._socket.close(1000);
      this._socket = null;
    }
  }

  /**
   * Publish the current gamestate.
   * Optional param to reduce traffic. (send only player data)
   * @param playerId
   * @param isLightweight
   */
  sendGamestate(playerId = "", isLightweight = false) {
    if (this._isSpectator) return;
    this._gamestate = this._store.state.players.players.map((player) => ({
      name: player.name,
      id: player.id,
      isDead: player.isDead,
      isVoteless: player.isVoteless,
      pronouns: player.pronouns,
      ...(votesTwice(player) ? { canVoteTwice: true } : {}),
      ...(player.role && player.role.team === "traveler"
        ? { roleId: player.role.id }
        : {}),
    }));
    if (isLightweight) {
      this._sendDirect(playerId, "gs", {
        gamestate: this._gamestate,
        isLightweight,
      });
      // the seats may have changed
      if (this._store.state.session.isReveal) this.sendReveal();
    } else {
      this.sendEdition(playerId);
      if (!playerId) this._secretSent = this._isSecretVote();
      this._sendDirect(playerId, "gs", this._fullGamestate());
    }
  }

  /**
   * The full gamestate everybody may see. ST only
   * @private
   */
  _fullGamestate() {
    const { session, grimoire } = this._store.state;
    const { fabled } = this._store.state.players;
    return {
      gamestate: this._gamestate,
      isNight: grimoire.isNight,
      nightCount: grimoire.nightCount,
      isVoteHistoryAllowed: session.isVoteHistoryAllowed,
      nomination: session.nomination,
      votingSpeed: session.votingSpeed,
      lockedVote: session.lockedVote,
      isVoteInProgress: session.isVoteInProgress,
      // a secret vote: nobody learns the votes of others or the mark
      isSecretVote: this._isSecretVote(),
      markedPlayer: this._isSecretVote() ? -1 : session.markedPlayer,
      fabled: fabled.map((f) => (f.isCustom ? f : { id: f.id })),
      reveal: this._revealUpdate(),
      ...(session.nomination && !this._isSecretVote()
        ? { votes: session.votes }
        : {}),
    };
  }

  /**
   * What the reveal shows by now: for every seat the character and its side,
   * or 0 while the token is turned over. ST only
   * @private
   */
  _revealUpdate() {
    if (!this._store.state.session.isReveal) return false;
    const revealOf = this._store.getters["players/revealOf"];
    return this._store.state.players.players.map((player) => {
      if (!player.isRevealed) return 0;
      const { role, side } = revealOf(player);
      return [role.id || "", side];
    });
  }

  /** Publish what is revealed. ST only */
  sendReveal() {
    if (this._isSpectator) return;
    this._send("reveal", this._revealUpdate());
  }

  /** Players only, always with everything that is revealed by now. */
  _handleReveal(seats) {
    if (!this._isSpectator) return;
    const { roles } = this._store.state;
    const { rolesJSONbyId } = this._store.getters;
    const isReveal = Array.isArray(seats);
    this._store.commit(
      "players/setRevealed",
      (isReveal ? seats : []).map(
        (seat) =>
          seat && {
            role: roles.get(seat[0]) || rolesJSONbyId.get(seat[0]) || {},
            side: seat[1],
          },
      ),
    );
    if (this._store.state.session.isReveal !== isReveal) {
      this._store.commit("session/setReveal", isReveal);
    }
  }

  /** The last game is cleared, the players do the same. ST only */
  sendNewRound() {
    if (this._isSpectator) return;
    this._send("newRound", true);
  }

  /** Tell everybody who won. ST only */
  sendWinner(team) {
    if (this._isSpectator) return;
    this._send("winner", team);
  }

  /**
   * Is the vote secret because of the Organ Grinder? ST only
   * @private
   */
  _isSecretVote() {
    return isOrganGrinderActive(this._store.state.players.players);
  }

  /**
   * The edition update everybody may see. ST only
   * @private
   */
  _editionUpdate() {
    const { edition } = this._store.state;
    return {
      edition: edition.isOfficial ? { id: edition.id } : edition,
      ...(edition.isOfficial
        ? {}
        : { roles: this._store.getters.customRolesStripped }),
    };
  }

  /**
   * The Storyteller sits down on an empty seat and becomes a player. The
   * grimoire waits on the server for the player who takes the Storyteller's
   * seat. ST only
   * @param index the seat
   */
  giveUpStoryteller(index) {
    if (this._isSpectator || !this._socket) return;
    const store = this._store;
    const { players, bluffs, fabled } = store.state.players;
    const seat = players[index];
    if (!seat || seat.id) return;
    const { playerId } = store.state.session;
    if (store.state.session.nomination) store.commit("session/nomination");
    store.commit("players/update", {
      player: seat,
      property: "id",
      value: playerId,
    });
    this.sendGamestate("", true);
    const { edition, session, grimoire } = store.state;
    const state = {
      bluffs: bluffs.map(({ id }) => id || ""),
      edition: edition.isOfficial ? { id: edition.id } : edition,
      roles: edition.isOfficial ? "" : store.getters.customRolesStripped,
      fabled: fabled.map((f) => (f.isCustom ? f : { id: f.id })),
      players: players.map((player) => ({
        ...player,
        role: player.role.id || {},
      })),
      isNight: grimoire.isNight,
      nightCount: grimoire.nightCount,
      isVoteHistoryAllowed: session.isVoteHistoryAllowed,
      votingSpeed: session.votingSpeed,
      markedPlayer: session.markedPlayer,
      isReveal: session.isReveal,
      nightTurns: store.state.players.nightTurns,
    };
    this._send("handover", {
      state,
      public: { edition: this._editionUpdate(), gs: this._fullGamestate() },
    });
    // from now on this is a player, who only knows their own character
    const ownRole = seat.role;
    localStorage.removeItem(hostTokenKey(this._channel));
    store.commit("session/setSpectator", true);
    store.dispatch("players/clearRoles");
    if (ownRole && ownRole.id) {
      store.commit("players/update", {
        player: store.state.players.players[index],
        property: "role",
        value: ownRole,
      });
    }
    store.commit("toggleGrimoire", false);
    this.connect(this._channel);
    this.rememberSeat(seat.name);
  }

  /** A player asks for the free seat of the Storyteller. */
  takeStoryteller() {
    if (!this._isSpectator) return;
    this._send("takeHost", true);
  }

  /**
   * The server gave this player the Storyteller's seat: load the grimoire
   * and connect again as Storyteller.
   * @private
   */
  _becomeStoryteller(data) {
    if (!this._isSpectator || !data || !data.token || !data.state) return;
    const store = this._store;
    const { playerId } = store.state.session;
    const { state } = data;
    localStorage.setItem(hostTokenKey(this._channel), data.token);
    this.forgetSeat();
    store.commit("session/setSpectator", false);
    store.commit("session/setHostVacant", false);
    if (state.roles) store.commit("setCustomRoles", state.roles);
    if (state.edition) store.commit("setEdition", state.edition);
    (state.bluffs || []).forEach((role, index) => {
      store.commit("players/setBluff", {
        index,
        role: store.state.roles.get(role) || {},
      });
    });
    store.commit("players/setFabled", {
      fabled: (state.fabled || []).map(
        (f) => store.state.fabled.get(f.id) || f,
      ),
    });
    store.commit(
      "players/set",
      (state.players || []).map((player) => ({
        ...player,
        // the new Storyteller leaves their seat
        id: player.id === playerId ? "" : player.id,
        role:
          store.state.roles.get(player.role) ||
          store.getters.rolesJSONbyId.get(player.role) ||
          {},
      })),
    );
    store.commit("session/setReveal", !!state.isReveal);
    store.commit("players/setNightTurns", state.nightTurns || {});
    store.commit("toggleNight", !!state.isNight);
    store.commit("setNightCount", state.nightCount);
    store.commit("session/setVoteHistoryAllowed", !!state.isVoteHistoryAllowed);
    if (state.votingSpeed) {
      store.commit("session/setVotingSpeed", state.votingSpeed);
    }
    store.commit(
      "session/setMarkedPlayer",
      typeof state.markedPlayer === "number" ? state.markedPlayer : -1,
    );
    this._isSpectator = false;
    this.connect(this._channel);
  }

  /**
   * Tell a player that the Storyteller emptied their seat, so they don't
   * take it back. ST only
   * @param playerId
   */
  unseat(playerId) {
    if (this._isSpectator || !playerId) return;
    this._sendDirect(playerId, "unseated", true);
  }

  /**
   * Update the gamestate based on incoming data.
   * @param data
   * @private
   */
  _updateGamestate(data) {
    if (!this._isSpectator) return;
    const {
      gamestate,
      isLightweight,
      isNight,
      nightCount,
      isVoteHistoryAllowed,
      nomination,
      votingSpeed,
      votes,
      lockedVote,
      isVoteInProgress,
      markedPlayer,
      fabled,
      isSecretVote,
      reveal,
    } = data;
    const players = this._store.state.players.players;
    // adjust number of players
    if (players.length < gamestate.length) {
      for (let x = players.length; x < gamestate.length; x++) {
        this._store.commit("players/add", gamestate[x].name);
      }
    } else if (players.length > gamestate.length) {
      for (let x = players.length; x > gamestate.length; x--) {
        this._store.commit("players/remove", x - 1);
      }
    }
    // update status for each player
    gamestate.forEach((state, x) => {
      const player = players[x];
      const { roleId } = state;
      // update relevant properties
      ["name", "id", "isDead", "isVoteless", "pronouns"].forEach((property) => {
        const value = state[property];
        if (player[property] !== value) {
          this._store.commit("players/update", { player, property, value });
        }
      });
      // a Banshee killed by the Demon, everybody learns it
      if (!!player.canVoteTwice !== !!state.canVoteTwice) {
        this._store.commit("players/update", {
          player,
          property: "canVoteTwice",
          value: !!state.canVoteTwice,
        });
      }
      // roles are special, because of travelers
      if (roleId && player.role.id !== roleId) {
        const role =
          this._store.state.roles.get(roleId) ||
          this._store.getters.rolesJSONbyId.get(roleId);
        if (role) {
          this._store.commit("players/update", {
            player,
            property: "role",
            value: role,
          });
        }
      } else if (!roleId && player.role.team === "traveler") {
        this._store.commit("players/update", {
          player,
          property: "role",
          value: {},
        });
      }
    });
    if (!isLightweight) {
      this._store.commit("toggleNight", !!isNight);
      this._store.commit("setNightCount", nightCount);
      this._store.commit("session/setVoteHistoryAllowed", isVoteHistoryAllowed);
      // in a secret vote only the own vote is known, keep it
      const { session } = this._store.state;
      const own = players.findIndex(({ id }) => id && id === session.playerId);
      const ownVote =
        isSecretVote &&
        own >= 0 &&
        String(session.nomination) === String(nomination)
          ? session.votes[own]
          : undefined;
      this._store.commit("session/setSecretVote", !!isSecretVote);
      this._store.commit("session/nomination", {
        nomination,
        votes: isSecretVote ? [] : votes,
        votingSpeed,
        lockedVote,
        isVoteInProgress,
      });
      if (ownVote !== undefined)
        this._store.commit("session/vote", [own, ownVote]);
      this._store.commit("session/setMarkedPlayer", markedPlayer);
      this._store.commit("players/setFabled", {
        fabled: fabled.map((f) => this._store.state.fabled.get(f.id) || f),
      });
    }
    if (!isLightweight) this._handleReveal(reveal);
    if (this._reclaimPending) {
      this._reclaimPending = false;
      this._reclaimSeat();
    }
  }

  /**
   * The page is visible again: browsers slow down or stop pages in the
   * background, so say hello right away, reconnect at once if the connection
   * broke, and take the seat back if it was freed in the meantime.
   * @private
   */
  _onVisible() {
    if (document.visibilityState !== "visible") return;
    if (!this._store.state.session.sessionId) return;
    if (this._socket && this._socket.readyState === 1) {
      this._ping();
      this._reclaimSeat();
    } else if (this._reconnectTimer && !this._socket) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
      this.connect(this._channel);
    }
  }

  /**
   * Remember the seat this player sits on, to take it back after a
   * connection problem. Players only.
   * @param name name of the seat
   */
  rememberSeat(name) {
    if (!this._isSpectator || !this._channel || !name) return;
    localStorage.setItem(
      SEAT_KEY,
      JSON.stringify({ channel: this._channel, name }),
    );
  }

  /** Forget the remembered seat, when the player leaves it on purpose. */
  forgetSeat() {
    localStorage.removeItem(SEAT_KEY);
  }

  /**
   * Take the remembered seat back, if the player lost it and it is free.
   * @private
   */
  _reclaimSeat() {
    if (!this._isSpectator) return;
    const seat = rememberedSeat(this._channel);
    if (!seat) return;
    const { playerId } = this._store.state.session;
    const players = this._store.state.players.players;
    if (players.some(({ id }) => id === playerId)) return;
    const index = players.findIndex(({ name }) => name === seat.name);
    if (index < 0) return;
    if (players[index].id) {
      // somebody else sits there now
      this.forgetSeat();
      return;
    }
    this._send("claim", [index, playerId]);
  }

  /**
   * Publish an edition update. ST only
   * @param playerId
   */
  sendEdition(playerId = "") {
    if (this._isSpectator) return;
    this._sendDirect(playerId, "edition", this._editionUpdate());
  }

  /**
   * Update edition and roles for custom editions.
   * @param edition
   * @param roles
   * @private
   */
  _updateEdition({ edition, roles }) {
    if (!this._isSpectator) return;
    this._store.commit("setEdition", edition);
    if (roles) {
      this._store.commit("setCustomRoles", roles);
      if (this._store.state.roles.size !== roles.length) {
        const missing = [];
        roles.forEach(({ id }) => {
          if (!this._store.state.roles.get(id)) {
            missing.push(id);
          }
        });
        alert(
          t(
            "This session contains custom characters that can't be found. Please load them before joining! Missing roles: {roles}",
            { roles: missing.join(", ") },
          ),
        );
        this.disconnect();
        this._store.commit("toggleModal", "edition");
      }
    }
  }

  /**
   * Publish a fabled update. ST only
   */
  sendFabled() {
    if (this._isSpectator) return;
    const { fabled } = this._store.state.players;
    this._send(
      "fabled",
      fabled.map((f) => (f.isCustom ? f : { id: f.id })),
    );
  }

  /**
   * Update fabled roles.
   * @param fabled
   * @private
   */
  _updateFabled(fabled) {
    if (!this._isSpectator) return;
    this._store.commit("players/setFabled", {
      fabled: fabled.map((f) => this._store.state.fabled.get(f.id) || f),
    });
  }

  /**
   * Publish a player update.
   * @param player
   * @param property
   * @param value
   */
  sendPlayer({ player, property, value }) {
    if (this._isSpectator) return;
    if (property === "diedIn") return; // only for the own night order
    const index = this._store.state.players.players.indexOf(player);
    // the Banshee's reminder says if everybody may see two hands
    if (
      (property === "reminders" || property === "role") &&
      this._gamestate[index] &&
      !!this._gamestate[index].canVoteTwice !== votesTwice(player)
    ) {
      this.sendGamestate("", true);
    }
    // the Organ Grinder came into play, died or got drunk
    if (
      ["reminders", "role", "isDead"].includes(property) &&
      this._secretSent !== this._isSecretVote()
    ) {
      this._secretSent = this._isSecretVote();
      this.sendGamestate("");
    }
    // the Storyteller corrects a player who is already revealed
    if (
      (property === "reminders" || property === "role") &&
      this._store.state.session.isReveal &&
      player.isRevealed
    ) {
      this.sendReveal();
    }
    if (property === "reminders") return;
    if (property === "role") {
      if (value.team && value.team === "traveler") {
        // update local gamestate to remember this player as a traveler
        this._gamestate[index].roleId = value.id;
        this._send("player", {
          index,
          property,
          value: value.id,
        });
      } else if (this._gamestate[index].roleId) {
        // player was previously a traveler
        delete this._gamestate[index].roleId;
        this._send("player", { index, property, value: "" });
      }
    } else {
      this._send("player", { index, property, value });
    }
  }

  /**
   * Update a player based on incoming data. Player only.
   * @param index
   * @param property
   * @param value
   * @private
   */
  _updatePlayer({ index, property, value }) {
    if (!this._isSpectator) return;
    const player = this._store.state.players.players[index];
    if (!player) return;
    // special case where a player stops being a traveler
    if (property === "role") {
      if (!value && player.role.team === "traveler") {
        // reset to an unknown role
        this._store.commit("players/update", {
          player,
          property: "role",
          value: {},
        });
      } else {
        // load role, first from session, the global, then fail gracefully
        const role =
          this._store.state.roles.get(value) ||
          this._store.getters.rolesJSONbyId.get(value) ||
          {};
        this._store.commit("players/update", {
          player,
          property: "role",
          value: role,
        });
      }
    } else {
      // just update the player otherwise
      this._store.commit("players/update", { player, property, value });
    }
  }

  /**
   * Publish a player pronouns update
   * @param player
   * @param value
   * @param isFromSockets
   */
  sendPlayerPronouns({ player, value, isFromSockets }) {
    //send pronoun only for the seated player or storyteller
    //Do not re-send pronoun data for an update that was recieved from the sockets layer
    if (
      isFromSockets ||
      (this._isSpectator && this._store.state.session.playerId !== player.id)
    )
      return;
    const index = this._store.state.players.players.indexOf(player);
    this._send("pronouns", [index, value]);
  }

  /**
   * Update a pronouns based on incoming data.
   * @param index
   * @param value
   * @param from ID of the player who sent it, none if it was the ST
   * @private
   */
  _updatePlayerPronouns([index, value, from]) {
    const player = this._store.state.players.players[index];
    if (!player || (from && player.id !== from)) return;
    this._store.commit("players/update", {
      player,
      property: "pronouns",
      value,
      isFromSockets: true,
    });
  }

  /**
   * A player asks the Storyteller for another name. Player only
   * @param name
   */
  rename(name) {
    if (!this._isSpectator) return;
    const { playerId } = this._store.state.session;
    this._sendDirect("host", "rename", { id: playerId, name });
  }

  /**
   * Rename the seat of a player, everybody else learns it from there. ST only
   * @private
   */
  _handleRename({ id, name } = {}) {
    if (this._isSpectator || !id || typeof name !== "string") return;
    const value = name.trim().slice(0, MAX_NAME);
    const player = this._store.state.players.players.find((p) => p.id === id);
    if (!player || !value) return;
    this._store.commit("players/update", { player, property: "name", value });
  }

  /**
   * Handle a ping message by another player / storyteller
   * @param playerIdOrCount
   * @param latency
   * @private
   */
  _handlePing([playerIdOrCount = 0, latency] = []) {
    const now = new Date().getTime();
    if (!this._isSpectator) {
      // remove players that haven't been seen for a while
      for (let player in this._players) {
        if (now - this._players[player] > SEAT_TIMEOUT) {
          delete this._players[player];
          delete this._pings[player];
        }
      }
      // store new player data
      if (playerIdOrCount) {
        this._players[playerIdOrCount] = now;
        const ping = parseInt(latency, 10);
        if (ping && ping > 0 && ping < 30 * 1000) {
          // ping to Players
          this._pings[playerIdOrCount] = ping;
          const pings = Object.values(this._pings);
          this._store.commit(
            "session/setPing",
            Math.round(pings.reduce((a, b) => a + b, 0) / pings.length),
          );
        }
      }
      // remove claimed seats from players that are no longer connected
      this._store.state.players.players.forEach((player) => {
        if (player.id && !this._players[player.id]) {
          this._store.commit("players/update", {
            player,
            property: "id",
            value: "",
          });
        }
      });
    } else if (latency) {
      // ping to ST
      this._store.commit("session/setPing", parseInt(latency, 10));
    }
    // update player count
    if (!this._isSpectator || playerIdOrCount) {
      this._store.commit(
        "session/setPlayerCount",
        this._isSpectator ? playerIdOrCount : Object.keys(this._players).length,
      );
    }
  }

  /**
   * Handle a player leaving the sessions. ST only
   * @param playerId
   * @private
   */
  _handleBye(playerId) {
    if (this._isSpectator) return;
    delete this._players[playerId];
    this._store.commit(
      "session/setPlayerCount",
      Object.keys(this._players).length,
    );
  }

  /**
   * Claim a seat, needs to be confirmed by the Storyteller.
   * Seats already occupied can't be claimed.
   * @param seat either -1 to vacate or the index of the seat claimed
   */
  claimSeat(seat) {
    if (!this._isSpectator) return;
    const players = this._store.state.players.players;
    if (players.length > seat && (seat < 0 || !players[seat].id)) {
      if (seat < 0) {
        // standing up on purpose also leaves voice
        this.forgetSeat();
        this.voice.leave();
      }
      this._send("claim", [seat, this._store.state.session.playerId]);
    }
  }

  /**
   * Update a player id associated with that seat.
   * @param index seat index or -1
   * @param value playerId to add / remove
   * @private
   */
  _updateSeat([index, value]) {
    if (this._isSpectator) return;
    const players = this._store.state.players.players;
    const update = (player, property, value) =>
      this._store.commit("players/update", { player, property, value });
    // a seat somebody else sits on can't be claimed
    if (index >= 0 && players[index] && players[index].id) {
      if (players[index].id !== value) return;
    }
    // remove previous seat
    const oldIndex = players.findIndex(({ id }) => id === value);
    if (oldIndex >= 0 && oldIndex !== index) {
      const old = players[oldIndex];
      const { name, pronouns } = old;
      update(old, "id", "");
      // moving to another seat: name and pronouns come along
      if (players[index]) {
        update(old, "name", t("Seat {number}", { number: oldIndex + 1 }));
        update(old, "pronouns", "");
        if (name && !SEAT_NAME.test(name)) {
          update(players[index], "name", name);
        }
        update(players[index], "pronouns", pronouns || "");
      }
    }
    // add playerId to new seat
    if (index >= 0) {
      const player = players[index];
      if (!player) return;
      update(player, "id", value);
    }
    // update player session list as if this was a ping
    this._handlePing([value]);
  }

  /**
   * Distribute player roles to all seated players in a direct message.
   * This will be split server side so that each player only receives their own (sub)message.
   */
  distributeRoles() {
    if (this._isSpectator) return;
    const message = {};
    this._store.state.players.players.forEach((player, index) => {
      if (player.id && player.role) {
        message[player.id] = [
          "player",
          { index, property: "role", value: player.role.id },
        ];
      }
    });
    if (Object.keys(message).length) {
      this._send("direct", message);
    }
  }

  /**
   * A player nomination. ST only
   * This also syncs the voting speed to the players.
   * Payload can be an object with {nomination} property or just the nomination itself, or undefined.
   * @param payload [nominator, nominee]|{nomination}
   */
  nomination(payload) {
    if (this._isSpectator) return;
    const nomination = payload ? payload.nomination || payload : payload;
    const players = this._store.state.players.players;
    if (
      !nomination ||
      (players.length > nomination[0] && players.length > nomination[1])
    ) {
      this.setVotingSpeed(this._store.state.session.votingSpeed);
      this._send("nomination", nomination);
    }
  }

  /**
   * Set the isVoteInProgress status. ST only
   */
  setVoteInProgress() {
    if (this._isSpectator) return;
    this._send("isVoteInProgress", this._store.state.session.isVoteInProgress);
  }

  /**
   * Send the isNight status. ST only
   */
  setIsNight() {
    if (this._isSpectator) return;
    const { isNight } = this._store.state.grimoire;
    this._send("isNight", isNight);
    this.sendNightCount();
    this.voice.command({ action: "night", isNight });
  }

  /** Tell everybody which night or day it is. ST only */
  sendNightCount() {
    if (this._isSpectator) return;
    this._send("nightCount", this._store.state.grimoire.nightCount);
  }

  /**
   * Send the isVoteHistoryAllowed state. ST only
   */
  setVoteHistoryAllowed() {
    if (this._isSpectator) return;
    this._send(
      "isVoteHistoryAllowed",
      this._store.state.session.isVoteHistoryAllowed,
    );
  }

  /**
   * Send the voting speed. ST only
   * @param votingSpeed voting speed in seconds, minimum 1
   */
  setVotingSpeed(votingSpeed) {
    if (this._isSpectator) return;
    if (votingSpeed) {
      this._send("votingSpeed", votingSpeed);
    }
  }

  /**
   * Set which player is on the block. ST only
   * @param playerIndex, player id or -1 for empty
   */
  setMarked(playerIndex) {
    if (this._isSpectator) return;
    this._send("marked", this._isSecretVote() ? -1 : playerIndex);
  }

  /**
   * Clear the vote history for everyone. ST only
   */
  clearVoteHistory() {
    if (this._isSpectator) return;
    this._send("clearVoteHistory");
  }

  /**
   * Send a vote. Player or ST
   * @param index Seat of the player
   * @param sync Flag whether to sync this vote with others or not
   */
  vote([index]) {
    const player = this._store.state.players.players[index];
    if (
      this._store.state.session.playerId === player.id ||
      !this._isSpectator
    ) {
      // send vote only if it is your own vote or you are the storyteller
      const message = [
        index,
        this._store.state.session.votes[index],
        !this._isSpectator,
      ];
      if (this._isSpectator && this._store.state.session.isSecretVote) {
        // a secret vote goes only to the Storyteller
        this._sendDirect("host", "vote", message);
      } else if (!this._isSpectator && this._isSecretVote()) {
        // the Storyteller changes a vote: only that player learns it
        if (player.id) this._sendDirect(player.id, "vote", message);
      } else {
        this._send("vote", message);
      }
    }
  }

  /**
   * Handle an incoming vote, but only if it is from ST or unlocked.
   * @param index
   * @param vote
   * @param fromST
   * @param from ID of the player who sent it, none if it was the ST
   */
  _handleVote([index, vote, fromST, from]) {
    const { session, players } = this._store.state;
    const player = players.players[index];
    if (!player || (from && player.id !== from)) return;
    const playerCount = players.players.length;
    const indexAdjusted =
      (index - 1 + playerCount - session.nomination[1]) % playerCount;
    if (fromST || indexAdjusted >= session.lockedVote - 1) {
      this._store.commit("session/vote", [index, vote]);
    }
  }

  /**
   * Lock a vote. ST only
   */
  lockVote() {
    if (this._isSpectator) return;
    const { lockedVote, votes, nomination } = this._store.state.session;
    const { players } = this._store.state.players;
    const index = (nomination[1] + lockedVote - 1) % players.length;
    if (this._isSecretVote()) {
      // the hand moves on, but nobody learns how the player voted
      this._send("lock", [lockedVote]);
      return;
    }
    this._send("lock", [this._store.state.session.lockedVote, votes[index]]);
  }

  /**
   * Update vote lock and the locked vote, if it differs. Player only
   * @param lock
   * @param vote
   * @private
   */
  _handleLock([lock, vote]) {
    if (!this._isSpectator) return;
    this._store.commit("session/lockVote", lock);
    if (lock > 1 && vote !== undefined) {
      const { lockedVote, nomination } = this._store.state.session;
      const { players } = this._store.state.players;
      const index = (nomination[1] + lockedVote - 1) % players.length;
      if (this._store.state.session.votes[index] !== vote) {
        this._store.commit("session/vote", [index, vote]);
      }
    }
  }

  /**
   * A dead player gives the vote token to the Beggar. Player only
   * @param to seat of the Beggar
   */
  giveVoteToken(to) {
    if (!this._isSpectator) return;
    const { players } = this._store.state.players;
    const from = players.findIndex(
      ({ id }) => id && id === this._store.state.session.playerId,
    );
    if (from < 0 || !players[to]) return;
    this._send("giveToken", { from, to, id: players[from].id });
  }

  /**
   * The Storyteller moves the vote token and writes to the Beggar what they
   * learn. ST only
   * @private
   */
  _handleGiveToken({ from, to, id } = {}) {
    if (this._isSpectator) return;
    const { players } = this._store.state.players;
    const giver = players[from];
    const beggar = players[to];
    if (!giver || !beggar || giver.id !== id) return;
    if (!giver.isDead || giver.isVoteless || beggar.role.id !== "beggar")
      return;
    const update = (player, value) =>
      this._store.commit("players/update", {
        player,
        property: "isVoteless",
        value,
      });
    update(giver, true);
    update(beggar, false);
    // the Beggar learns the alignment, the Storyteller only has to send it
    if (beggar.id) {
      this._store.commit("info/setDraft", {
        playerId: beggar.id,
        items: [
          { type: "card", id: "playeris" },
          { type: "player", id: giver.id, name: giver.name },
          { type: "word", id: alignmentOf(giver) },
        ],
      });
      this._store.commit("info/open", beggar.id);
    }
  }

  /**
   * Swap two player seats. ST only
   * @param payload
   */
  swapPlayer(payload) {
    if (this._isSpectator) return;
    this._send("swap", payload);
  }

  /**
   * Move a player to another seat. ST only
   * @param payload
   */
  movePlayer(payload) {
    if (this._isSpectator) return;
    this._send("move", payload);
  }

  /**
   * Remove a player. ST only
   * @param payload
   */
  removePlayer(payload) {
    if (this._isSpectator) return;
    this._send("remove", payload);
  }
}

export default (store) => {
  // setup
  const session = new LiveSession(store);

  // join voice when sitting down, or when hosting
  store.watch(
    ({ session, players }) =>
      !!session.sessionId &&
      (!session.isSpectator ||
        players.players.some(({ id }) => id && id === session.playerId)),
    (isIn) => isIn && session.autoJoinVoice(),
    { immediate: true },
  );

  // remember the own seat, to take it back after a connection problem
  store.watch(
    ({ session, players }) => {
      if (!session.isSpectator || !session.playerId) return "";
      const seat = players.players.find(({ id }) => id === session.playerId);
      return seat ? seat.name : "";
    },
    (name) => name && session.rememberSeat(name),
  );

  // listen to mutations
  store.subscribe(({ type, payload }, state) => {
    switch (type) {
      case "session/setSessionId":
        if (state.session.sessionId) {
          session.connect(state.session.sessionId);
        } else {
          window.location.hash = "";
          store.commit("session/setWaiting", false);
          if (session._isSpectator) store.commit("session/setReveal", false);
          session.disconnect();
        }
        break;
      case "voice/command":
        session.voice.command(payload);
        break;
      case "chat/send":
        session.sendChat(payload);
        break;
      case "info/send":
        session.sendInfo(payload);
        break;
      case "info/dismiss":
        session.sendInfoSeen(payload);
        break;
      case "info/answer":
        session.sendInfoReply(payload);
        break;
      case "session/claimSeat":
        session.claimSeat(payload);
        break;
      case "session/giveUpStoryteller":
        session.giveUpStoryteller(payload);
        break;
      case "session/takeStoryteller":
        session.takeStoryteller();
        break;
      case "session/unseat":
        session.unseat(payload);
        break;
      case "session/rename":
        session.rename(payload);
        break;
      case "session/giveVoteToken":
        session.giveVoteToken(payload);
        break;
      case "session/setReveal":
      case "players/reveal":
        session.sendReveal();
        break;
      case "session/startNewRound":
        session.sendNewRound();
        break;
      case "session/announceWinner":
        session.sendWinner(payload);
        break;
      case "session/distributeRoles":
        if (payload) {
          session.distributeRoles();
        }
        break;
      case "session/nomination":
      case "session/setNomination":
        session.nomination(payload);
        break;
      case "session/setVoteInProgress":
        session.setVoteInProgress(payload);
        break;
      case "session/voteSync":
        session.vote(payload);
        break;
      case "session/lockVote":
        session.lockVote();
        break;
      case "session/setVotingSpeed":
        session.setVotingSpeed(payload);
        break;
      case "session/clearVoteHistory":
        session.clearVoteHistory();
        break;
      case "session/setVoteHistoryAllowed":
        session.setVoteHistoryAllowed();
        break;
      case "toggleNight":
        session.setIsNight();
        break;
      case "setNightCount":
      case "startNightCount":
        session.sendNightCount();
        break;
      case "setEdition":
        session.sendEdition();
        break;
      case "players/setFabled":
        session.sendFabled();
        break;
      case "session/setMarkedPlayer":
        session.setMarked(payload);
        break;
      case "players/swap":
        session.swapPlayer(payload);
        break;
      case "players/move":
        session.movePlayer(payload);
        break;
      case "players/remove":
        session.removePlayer(payload);
        break;
      case "players/set":
      case "players/clear":
      case "players/add":
        session.sendGamestate("", true);
        break;
      case "players/update":
        if (payload.property === "pronouns") {
          session.sendPlayerPronouns(payload);
        } else {
          session.sendPlayer(payload);
        }
        break;
    }
  });

  // check for session Id in hash
  const sessionId = window.location.hash.substr(1);
  if (sessionId) {
    // a player who took over as Storyteller stays Storyteller after a reload
    let isHost;
    try {
      const [spectator, saved] = JSON.parse(localStorage.getItem("session"));
      isHost =
        spectator === false &&
        saved === sessionId.toLocaleLowerCase() &&
        !!localStorage.getItem(hostTokenKey(saved));
    } catch (e) {
      isHost = false;
    }
    store.commit("session/setSpectator", !isHost);
    store.commit("session/setSessionId", sessionId);
    if (!isHost) store.commit("toggleGrimoire", false);
  }
};
