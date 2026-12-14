# Electrum-over-WebSocket proxy (`electrum-ws`)

The app reaches the chain **directly** over an Electrum WebSocket
(`@electrum-cash/web-socket`). Browsers cannot open raw TCP, so our own Fulcrum's
Electrum TCP port is fronted by `websockify` (the `electrum-ws` service in
`docker-compose.yml`):

    browser ──wss──► websockify (our proxy) ──tcp──► Fulcrum (our server)

- **Our server only.** The app's `NEXT_PUBLIC_ELECTRUM_WSS_URL` must point at this
  proxy (dev: `ws://localhost:50003`; production: a TLS-terminated
  `wss://electrum.<domain>` in front of it). There is no public Electrum-WS
  fallback — a third-party endpoint would add an untrusted data source.
- **TLS.** Terminate TLS at your reverse proxy (or run websockify with
  `--cert/--key`) and expose `wss://`. The compose file's plain `ws://` mapping is
  for local development only.
- **Verification.** `electrum-ws` must answer the same protocol as Fulcrum:
  `blockchain.headers.tip`, `blockchain.scripthash.listunspent`, and
  `blockchain.transaction.broadcast` over one connection.
