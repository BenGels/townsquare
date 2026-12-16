## Live session server
This is the home of the NodeJS live session backend.
It allows a Storyteller and their player to communicate through
a Websocket interface with each other.

It also manages the voice rooms and serves the built page from `dist/`.

See [Voice and video](../README.md#voice-and-video-this-fork) for setup and
configuration. Put `cert.pem` and `key.pem` into this folder to serve HTTPS
directly, for example with a [Let's Encrypt](https://letsencrypt.org/)
certificate. Statistics are available
under `/metrics` if `METRICS=1` is set.

To recover automatically from a crash or server restart, you can use
[pm2](https://pm2.keymetrics.io/) with the provided `ecosystem.config.js`.
