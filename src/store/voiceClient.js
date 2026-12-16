// Every picture is sent to each person separately, so only small groups outside
// of the Town Square, where cameras are shown large, get the full resolution.
const VIDEO_QUALITY = {
  low: { maxBitrate: 150 * 1000, scaleResolutionDownBy: 2 },
  high: { maxBitrate: 600 * 1000, scaleResolutionDownBy: 1 },
};
const MAX_HIGH_QUALITY_PEERS = 4;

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
 * opens a direct WebRTC connection to everybody in the same room as ourselves.
 */
export default class VoiceClient {
  constructor(store, send) {
    this._store = store;
    this._send = (params) => send("voice", params);
    this._peers = new Map(); // map of peer ID to connection
    this._ownPeer = "";
    this._wantsVoice = false;
    this._audioTrack = null;
    this._videoTrack = null;
    this._iceServers = [];
  }

  get _state() {
    return this._store.state.voice;
  }

  _update(changes) {
    this._store.commit("voice/update", changes);
  }

  command({ action, ...params }) {
    if (action === "join") this._join();
    else if (action === "leave") this.leave();
    else if (action === "toggleAudio") this._toggleAudio();
    else if (action === "toggleVideo") this._toggleVideo();
    else if (action === "setDevice") this._setDevice(params);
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
    this._update({
      self: "",
      isJoining: false,
      audio: false,
      video: false,
      localStream: null,
      error: "",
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
      await this._toggleVideo();
    } else if (kind === "audio" && this._audioTrack) {
      const isEnabled = this._audioTrack.enabled;
      this._audioTrack.stop();
      this._audioTrack = null;
      this._update({ audio: false });
      await this._startAudio(isEnabled);
      this._sendMedia();
    }
  }

  async _join() {
    if (this._wantsVoice) return;
    this._wantsVoice = true;
    this._update({ isJoining: true, error: "" });
    await this._startAudio();
    // without a microphone it is still possible to listen
    if (!this._wantsVoice) return;
    this._update({ isJoining: false });
    this._sendJoin();
  }

  async _startAudio(isEnabled = true) {
    const track = await this._getTrack("audio");
    if (!track) return;
    this._audioTrack = track;
    track.enabled = isEnabled; // never unmute by switching devices
    track.onended = () => {
      this._audioTrack = null;
      this._update({
        audio: false,
        error: "Your microphone was disconnected.",
      });
      this._sendMedia();
    };
    this._update({ audio: isEnabled });
    this._replaceTrack("audio", track);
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
    if (this._videoTrack) {
      this._stopVideo();
    } else {
      this._isVideoPending = true;
      const track = await this._getTrack("video");
      this._isVideoPending = false;
      if (!track) return;
      this._videoTrack = track;
      track.onended = () => this._stopVideo();
      this._update({ video: true, localStream: new MediaStream([track]) });
      this._replaceTrack("video", track);
    }
    this._sendMedia();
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
    this._peers.forEach(({ pc }) => {
      pc.getTransceivers()
        .filter(({ receiver }) => receiver.track.kind === kind)
        .forEach(({ sender }) => sender.replaceTrack(track).catch(() => {}));
    });
  }

  /** Apply a new state from the server and connect to everybody in our room. */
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
    const ownPeer = me ? me.peer : "";
    if (ownPeer !== this._ownPeer) this._closePeers();
    this._ownPeer = ownPeer;
    this._room = me ? me.room : "";
    const others = me
      ? users.filter(({ room, user }) => room === me.room && user !== self)
      : [];
    this._peers.forEach((connection, peer) => {
      if (!others.some((other) => other.peer === peer)) this._closePeer(peer);
    });
    others.forEach(({ peer }) => {
      if (!this._peers.has(peer)) this._openPeer(peer);
    });
    // the size of the group may have changed
    this._peers.forEach(({ pc }) => {
      if (pc.connectionState === "connected") this._setQuality(pc);
    });
  }

  _openPeer(peer) {
    const pc = new RTCPeerConnection({ iceServers: this._iceServers });
    // exactly one side of each pair creates offers, so they never collide
    const isOfferer = this._ownPeer < peer;
    const connection = { pc, queue: Promise.resolve() };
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
      if (pc.connectionState === "connected") this._setQuality(pc);
      if (pc.connectionState !== "failed") return;
      if (isOfferer) this._offer(peer, connection, true);
      else this._signal(peer, connection, { restart: true });
    };
    if (isOfferer) {
      // Both tracks are negotiated once. Muting or switching the camera later
      // only replaces the track and needs no further negotiation.
      [
        ["audio", this._audioTrack],
        ["video", this._videoTrack],
      ].forEach(([kind, track]) =>
        pc.addTransceiver(track || kind, { direction: "sendrecv" }),
      );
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
        const isAudio = transceiver.receiver.track.kind === "audio";
        transceiver.direction = "sendrecv";
        await transceiver.sender.replaceTrack(
          isAudio ? this._audioTrack : this._videoTrack,
        );
      }
      await pc.setLocalDescription(await pc.createAnswer());
      this._signal(from, connection, { description: pc.localDescription });
    });
  }

  _setQuality(pc) {
    const isHigh =
      this._room !== "square" && this._peers.size <= MAX_HIGH_QUALITY_PEERS;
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
