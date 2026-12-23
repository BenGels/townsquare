import { openGate } from "./gate.js";

// Every picture is sent to each person separately, so only small groups outside
// of the Town Square, where cameras are shown large, get the full resolution.
const VIDEO_QUALITY = {
  low: { maxBitrate: 150 * 1000, scaleResolutionDownBy: 2 },
  high: { maxBitrate: 600 * 1000, scaleResolutionDownBy: 1 },
};
const MAX_HIGH_QUALITY_PEERS = 4;

// Somebody counts as speaking above this volume (0 to 1), and for a moment
// longer, so that the light does not flicker between words.
const SPEAKING_LEVEL = 0.03;
const SPEAKING_HOLD = 400;
const SPEAKING_INTERVAL = 100;

const SQUARE = "square";
// What we exchange with somebody, depending on the rooms. Cameras in the Town
// Square can be seen from everywhere, but nothing ever leaves another room.
const TALK = "talk"; // same room: sound and picture in both directions
const SHOW = "show"; // we are in the Town Square: only send our picture
const WATCH = "watch"; // they are in the Town Square: only receive theirs

const DIRECTIONS = {
  [TALK]: "sendrecv",
  [SHOW]: "sendonly",
  [WATCH]: "recvonly",
};

function getMode(ownRoom, room, isNight) {
  if (room === ownRoom) return TALK;
  if (isNight) return null; // there are no cameras in the Town Square
  if (ownRoom === SQUARE) return SHOW;
  return room === SQUARE ? WATCH : null;
}

const CONSTRAINTS = {
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
  video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: 15 },
};

/** Open a microphone or camera, returns a stream with a single track. */
export async function openDevice(kind, deviceId) {
  const open = (constraints) =>
    navigator.mediaDevices.getUserMedia({ [kind]: constraints });
  if (deviceId) {
    try {
      return await open({
        ...CONSTRAINTS[kind],
        deviceId: { exact: deviceId },
      });
    } catch (err) {
      // use the default device if the preferred one is unplugged
      if (!["OverconstrainedError", "NotFoundError"].includes(err.name)) {
        throw err;
      }
    }
  }
  return open(CONSTRAINTS[kind]);
}

export function describeMediaError(kind, { name }) {
  const device = kind === "audio" ? "microphone" : "camera";
  if (!navigator.mediaDevices) {
    return "Microphone and camera only work on localhost or a HTTPS page.";
  }
  if (name === "NotAllowedError") {
    return `Access to your ${device} was denied. You can allow it in the address bar of your browser.`;
  }
  if (name === "NotFoundError") return `No ${device} was found.`;
  return `Your ${device} could not be started. Is another app using it?`;
}

/**
 * Voice and video chat. The server decides who is in which room, this class
 * opens direct WebRTC connections to everybody we can hear or see.
 */
export default class VoiceClient {
  constructor(store, send) {
    this._store = store;
    this._send = (params) => send("voice", params);
    this._peers = new Map(); // map of peer ID to connection
    this._ownPeer = "";
    this._wantsVoice = false;
    this._audioTrack = null; // the microphone itself
    this._gate = null; // what others hear of it, see gate.js
    this._videoTrack = null;
    this._wantsVideo = false; // the camera may be paused at night
    this._dayVideo = false; // what we wanted before the night
    this._isNight = false;
    this._isCorrected = false; // the server was told about a wrong state
    this._loudAt = new Map(); // peer ID to the last time it was loud
    this._speakingTimer = null;
    this._meter = null; // measures our own microphone
    this._room = "";
    this._iceServers = [];
  }

  get _state() {
    return this._store.state.voice;
  }

  get _isCameraBlocked() {
    return this._store.getters["voice/isCameraBlocked"];
  }

  /**
   * What we send of our microphone. A paused gate would be silent, so without
   * a running one others hear everything.
   */
  get _sentAudio() {
    const gate = this._gate;
    return this._audioTrack && gate && gate.isRunning
      ? gate.track
      : this._audioTrack;
  }

  _update(changes) {
    this._store.commit("voice/update", changes);
  }

  command({ action, ...params }) {
    if (action === "join") this._join(params);
    else if (action === "leave") this.leave();
    else if (action === "toggleAudio") this._toggleAudio();
    else if (action === "toggleVideo") this._toggleVideo();
    else if (action === "setDevice") this._setDevice(params);
    else if (action === "setGate") this._setGate(params);
    else this._send({ action, ...params });
  }

  /** The socket has been (re-)connected. */
  onOpen() {
    if (this._wantsVoice) this._sendJoin();
  }

  /** The socket was interrupted: keep our devices and wait for a reconnect. */
  onInterrupted() {
    this._closePeers();
    this._update({ self: "", users: [], invites: [], recallEnd: 0 });
  }

  /** Leave voice and turn off microphone and camera. */
  leave() {
    if (this._wantsVoice) this._send({ action: "leave" });
    this._wantsVoice = false;
    this._closePeers();
    [this._audioTrack, this._videoTrack].forEach((t) => t && t.stop());
    this._audioTrack = this._videoTrack = null;
    this._closeGate();
    this._wantsVideo = this._dayVideo = this._isNight = false;
    clearInterval(this._speakingTimer);
    this._closeMeter();
    this._loudAt.clear();
    this._update({
      self: "",
      isJoining: false,
      audio: false,
      video: false,
      isVideoPaused: false,
      localStream: null,
      error: "",
      speaking: [],
    });
  }

  /** The session has ended. */
  reset() {
    this.leave();
    this._store.commit("voice/reset");
  }

  _sendJoin() {
    const { audio, video } = this._state;
    this._send({ action: "join", audio, video });
  }

  _sendMedia() {
    const { audio, video } = this._state;
    this._send({ action: "media", audio, video });
  }

  /**
   * Others only see our camera if the server knows that it is on, so tell it
   * again if it has a different opinion. Once is enough until both agree.
   */
  _checkMedia(me) {
    const { audio, video } = this._state;
    const isWrong = !!me && (me.audio !== audio || me.video !== video);
    if (isWrong && !this._isCorrected) this._sendMedia();
    this._isCorrected = isWrong;
  }

  async _getTrack(kind) {
    try {
      const stream = await openDevice(kind, this._state[kind + "Device"]);
      // voice may have been left while the permission prompt was open
      if (!this._wantsVoice) {
        stream.getTracks().forEach((track) => track.stop());
        return null;
      }
      this._update({ error: "" });
      return stream.getTracks()[0];
    } catch (err) {
      this._update({ error: describeMediaError(kind, err) });
      return null;
    }
  }

  /** Remember a device and switch to it, if its kind is currently in use. */
  async _setDevice({ kind, id }) {
    if (kind !== "audio" && kind !== "video") return;
    localStorage.setItem(kind + "Device", id);
    this._update({ [kind + "Device"]: id });
    if (kind === "video" && this._videoTrack) {
      this._stopVideo();
      await this._applyVideo();
    } else if (kind === "audio" && this._audioTrack) {
      const isEnabled = this._audioTrack.enabled;
      this._audioTrack.stop();
      this._audioTrack = null;
      this._closeGate();
      this._update({ audio: false });
      await this._startAudio(isEnabled);
      this._sendMedia();
    }
  }

  /** Remember below which volume our microphone is silent. */
  _setGate({ position }) {
    localStorage.setItem("voiceGate", position);
    this._update({ gate: position });
    if (this._gate) this._gate.setPosition(position);
  }

  _closeGate() {
    if (this._gate) this._gate.close();
    this._gate = null;
  }

  /**
   * Join voice. Silent joins (when a player sits down) don't open the
   * microphone: it starts when it is turned on for the first time.
   */
  async _join({ silent = false } = {}) {
    if (this._wantsVoice) return;
    this._wantsVoice = true;
    this._update({ isJoining: true, error: "" });
    clearInterval(this._speakingTimer);
    this._speakingTimer = setInterval(
      () => this._checkSpeaking(),
      SPEAKING_INTERVAL,
    );
    if (!silent) await this._startAudio();
    // without a microphone it is still possible to listen
    if (!this._wantsVoice) return;
    this._update({ isJoining: false });
    this._sendJoin();
  }

  async _startAudio(isEnabled = true) {
    const track = await this._getTrack("audio");
    if (!track) return;
    track.enabled = isEnabled; // never unmute by switching devices
    const gate = await openGate(track, this._state.gate, () => {
      if (!gate || gate !== this._gate) return;
      this._replaceTrack("audio", this._sentAudio);
      if (!gate.isRunning) gate.resume();
    });
    // voice was left or another microphone started in the meantime
    if (!this._wantsVoice || this._audioTrack) {
      track.stop();
      if (gate) gate.close();
      return;
    }
    this._audioTrack = track;
    this._gate = gate;
    if (gate) gate.setPosition(this._state.gate);
    track.onended = () => {
      this._audioTrack = null;
      this._closeGate();
      this._update({
        audio: false,
        error: "Your microphone was disconnected.",
      });
      this._sendMedia();
    };
    this._update({ audio: isEnabled });
    this._replaceTrack("audio", this._sentAudio);
  }

  async _toggleAudio() {
    if (!this._wantsVoice) return;
    if (this._audioTrack) {
      this._audioTrack.enabled = !this._audioTrack.enabled;
      this._update({ audio: this._audioTrack.enabled });
    } else {
      await this._startAudio();
    }
    this._sendMedia();
  }

  async _toggleVideo() {
    if (!this._wantsVoice || this._isVideoPending) return;
    if (this._isCameraBlocked) return;
    this._wantsVideo = !this._videoTrack;
    await this._applyVideo();
  }

  /** Turn the camera on or off, depending on our wish and the time of day. */
  async _applyVideo() {
    const isOn = () =>
      this._wantsVoice && this._wantsVideo && !this._isCameraBlocked;
    this._update({ isVideoPaused: this._wantsVideo && this._isCameraBlocked });
    if (!isOn()) return this._stopVideo();
    if (this._videoTrack || this._isVideoPending) return;
    this._isVideoPending = true;
    const track = await this._getTrack("video");
    this._isVideoPending = false;
    if (!track) {
      this._wantsVideo = false;
      return;
    }
    // night may have fallen while the camera was starting
    if (!isOn()) return track.stop();
    this._videoTrack = track;
    track.onended = () => {
      this._wantsVideo = false;
      this._stopVideo();
    };
    this._update({ video: true, localStream: new MediaStream([track]) });
    this._replaceTrack("video", track);
    this._sendMedia();
  }

  /**
   * Everybody's camera returns to its state of the day with every move at night
   * and in the morning. A camera that was switched during a night talk would
   * otherwise reveal that this talk has happened.
   */
  _followNight(me, isNight) {
    if (isNight && !this._isNight) this._dayVideo = this._wantsVideo;
    if (this._isNight && (!isNight || me.room !== this._room)) {
      this._wantsVideo = this._dayVideo;
    }
    this._isNight = isNight;
    this._applyVideo();
  }

  _stopVideo() {
    if (!this._videoTrack) return;
    this._videoTrack.stop(); // also turns off the camera light
    this._videoTrack = null;
    this._update({ video: false, localStream: null });
    this._replaceTrack("video", null);
    this._sendMedia();
  }

  _replaceTrack(kind, track) {
    this._peers.forEach(({ pc, mode }) => {
      if (!this._canSend(mode, kind)) return;
      pc.getTransceivers()
        .filter(({ receiver }) => receiver.track.kind === kind)
        .forEach(({ sender }) => sender.replaceTrack(track).catch(() => {}));
    });
  }

  _canSend(mode, kind) {
    return mode === TALK || (mode === SHOW && kind === "video");
  }

  /** Apply a new state from the server and connect to everybody around us. */
  handleState({ self, users, recallIn, iceServers, ...state }) {
    // a state from before our own "leave" arrived at the server
    if (!this._wantsVoice) self = "";
    this._iceServers = iceServers;
    this._update({
      ...state,
      self,
      users,
      recallEnd: recallIn === null ? 0 : Date.now() + recallIn,
    });
    const me = users.find(({ user }) => user === self);
    if (me) this._followNight(me, state.isNight);
    const ownPeer = me ? me.peer : "";
    if (ownPeer !== this._ownPeer) this._closePeers();
    this._ownPeer = ownPeer;
    this._room = me ? me.room : "";
    this._checkMedia(me);
    const others = me
      ? users
          // there is no peer ID if somebody is actually in a secret talk
          .filter(({ user, peer }) => user !== self && peer)
          .map(({ peer, room }) => ({
            peer,
            mode: getMode(me.room, room, state.isNight),
          }))
          .filter(({ mode }) => mode)
      : [];
    this._peers.forEach((connection, peer) => {
      if (!others.some((other) => other.peer === peer)) this._closePeer(peer);
    });
    // a move always changes the peer ID, so the mode of a connection is fixed
    others.forEach(({ peer, mode }) => {
      if (!this._peers.has(peer)) this._openPeer(peer, mode);
    });
    // the size of the group may have changed
    this._peers.forEach((connection) => {
      if (connection.pc.connectionState === "connected") {
        this._setQuality(connection);
      }
    });
  }

  _openPeer(peer, mode) {
    const pc = new RTCPeerConnection({ iceServers: this._iceServers });
    // exactly one side of each pair creates offers, so they never collide
    const isOfferer = this._ownPeer < peer;
    const connection = { pc, mode, queue: Promise.resolve() };
    this._peers.set(peer, connection);
    const stream = new MediaStream();
    pc.ontrack = ({ track }) => {
      stream.addTrack(track);
      if (this._peers.get(peer) !== connection) return;
      this._update({ streams: { ...this._state.streams, [peer]: stream } });
    };
    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this._signal(peer, connection, { candidate });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") this._setQuality(connection);
      if (pc.connectionState !== "failed") return;
      if (isOfferer) this._offer(peer, connection, true);
      else this._signal(peer, connection, { restart: true });
    };
    if (isOfferer) {
      // Both tracks are negotiated once. Muting or switching the camera later
      // only replaces the track and needs no further negotiation.
      if (mode === TALK) {
        pc.addTransceiver(this._sentAudio || "audio", {
          direction: "sendrecv",
        });
      }
      const video = this._canSend(mode, "video") && this._videoTrack;
      pc.addTransceiver(video || "video", { direction: DIRECTIONS[mode] });
      this._offer(peer, connection);
    }
  }

  _enqueue(connection, task) {
    connection.queue = connection.queue.then(task).catch((err) => {
      if (connection.pc.signalingState !== "closed") {
        console.log("voice connection error", err);
      }
    });
  }

  _offer(peer, connection, iceRestart = false) {
    const { pc } = connection;
    this._enqueue(connection, async () => {
      await pc.setLocalDescription(await pc.createOffer({ iceRestart }));
      this._signal(peer, connection, { description: pc.localDescription });
    });
  }

  _signal(peer, connection, data) {
    if (this._peers.get(peer) !== connection) return;
    this._send({ action: "signal", to: peer, from: this._ownPeer, data });
  }

  handleSignal({ from, data }) {
    const connection = this._peers.get(from);
    if (!connection || !data) return;
    const { pc } = connection;
    if (data.restart) return this._offer(from, connection, true);
    this._enqueue(connection, async () => {
      if (data.candidate) return pc.addIceCandidate(data.candidate);
      if (!data.description) return;
      await pc.setRemoteDescription(data.description);
      if (data.description.type !== "offer") return;
      for (const transceiver of pc.getTransceivers()) {
        const { kind } = transceiver.receiver.track;
        // never exchange sound between rooms, whatever the other side offers
        const isAllowed = connection.mode === TALK || kind === "video";
        transceiver.direction = isAllowed
          ? DIRECTIONS[connection.mode]
          : "inactive";
        if (!this._canSend(connection.mode, kind)) continue;
        await transceiver.sender.replaceTrack(
          kind === "audio" ? this._sentAudio : this._videoTrack,
        );
      }
      await pc.setLocalDescription(await pc.createAnswer());
      this._signal(from, connection, { description: pc.localDescription });
    });
  }

  _setQuality({ pc, mode }) {
    const modes = [...this._peers.values()].map((peer) => peer.mode);
    const talking = modes.filter((m) => m === TALK).length;
    const isHigh =
      mode === TALK &&
      this._room !== SQUARE &&
      talking <= MAX_HIGH_QUALITY_PEERS;
    const quality = VIDEO_QUALITY[isHigh ? "high" : "low"];
    pc.getTransceivers()
      .filter(({ receiver }) => receiver.track.kind === "video")
      .forEach(({ sender }) => {
        const parameters = sender.getParameters();
        if (!parameters.encodings || !parameters.encodings.length) return;
        if (parameters.encodings[0].maxBitrate === quality.maxBitrate) return;
        Object.assign(parameters.encodings[0], quality);
        sender.setParameters(parameters).catch(() => {});
      });
  }

  /** Our own volume, as others hear it. */
  _ownLevel() {
    const microphone = this._audioTrack;
    if (!microphone || !microphone.enabled) return 0;
    const track = this._sentAudio;
    if (track.readyState !== "live") return 0;
    if (!this._meter || this._meter.track !== track) {
      this._closeMeter();
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return 0;
      const context = new Context();
      const analyser = context.createAnalyser();
      analyser.fftSize = 2048; // about the last 40 ms
      context
        .createMediaStreamSource(new MediaStream([track]))
        .connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      this._meter = { track, context, analyser, samples };
    }
    const { context, analyser, samples } = this._meter;
    if (context.state === "suspended") context.resume().catch(() => {});
    analyser.getFloatTimeDomainData(samples);
    const sum = samples.reduce((total, value) => total + value * value, 0);
    return Math.sqrt(sum / samples.length);
  }

  _closeMeter() {
    if (this._meter) this._meter.context.close().catch(() => {});
    this._meter = null;
  }

  /**
   * The volume of somebody else since the last check. The energy adds up all
   * sound so far, so short sounds between two checks count too.
   */
  async _peerLevel(connection) {
    const receiver = connection.pc
      .getReceivers()
      .find(({ track }) => track.kind === "audio");
    if (!receiver) return 0;
    let energy = 0;
    let duration = 0;
    (await receiver.getStats()).forEach((stats) => {
      if (stats.type !== "inbound-rtp" || !stats.totalSamplesDuration) return;
      energy = stats.totalAudioEnergy || 0;
      duration = stats.totalSamplesDuration;
    });
    const last = connection.audio || { energy, duration };
    connection.audio = { energy, duration };
    const passed = duration - last.duration;
    const average =
      passed > 0 ? Math.sqrt(Math.max(0, energy - last.energy) / passed) : 0;
    // the energy is only counted while the sound is played, the current
    // volume of the last packet always
    const [source] = receiver.getSynchronizationSources
      ? receiver.getSynchronizationSources()
      : [];
    return Math.max(average, source ? source.audioLevel || 0 : 0);
  }

  /** Find out who is speaking among everybody we can hear. */
  async _checkSpeaking() {
    if (this._isCheckingSpeaking) return; // the last check is still running
    this._isCheckingSpeaking = true;
    const loud = [];
    if (this._ownPeer && this._ownLevel() > SPEAKING_LEVEL) {
      loud.push(this._ownPeer);
    }
    const talking = [...this._peers].filter(([, { mode }]) => mode === TALK);
    await Promise.all(
      talking.map(async ([peer, connection]) => {
        const level = await this._peerLevel(connection).catch(() => 0);
        if (level > SPEAKING_LEVEL) loud.push(peer);
      }),
    );
    this._isCheckingSpeaking = false;
    if (!this._wantsVoice) return;
    const now = Date.now();
    loud.forEach((peer) => this._loudAt.set(peer, now));
    this._loudAt.forEach((time, peer) => {
      if (now - time > SPEAKING_HOLD) this._loudAt.delete(peer);
    });
    const speaking = [...this._loudAt.keys()].sort();
    if (speaking.join() !== this._state.speaking.join()) {
      this._update({ speaking });
    }
  }

  _closePeer(peer) {
    const { pc } = this._peers.get(peer);
    this._peers.delete(peer);
    pc.close();
    const streams = { ...this._state.streams };
    delete streams[peer];
    this._update({ streams });
  }

  _closePeers() {
    [...this._peers.keys()].forEach((peer) => this._closePeer(peer));
    this._ownPeer = "";
  }
}
