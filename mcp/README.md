# ifs-tracker-mcp

An MCP server that exposes IFS Tracker commands to Claude. The server is a thin
RPC forwarder; the browser app is the source of truth. When you have the app
open and the bridge enabled, Claude can read and write your IFS catalog
(parts, relationships, check-ins, sessions, streams) directly against your
IndexedDB store.

## How the pieces fit

```
Browser (source of truth)              MCP server (forwarder)              Claude
────────────────────────               ──────────────────────              ──────
React + Dexie/IndexedDB                stdio   ──────────────────────►    Claude Code
        │                                  │                                 (or HTTP/SSE
        │   opens WS  ────────────►     ws://127.0.0.1:8765/bridge           clients)
   BridgeClient                            │
   (src/sync/bridge.ts)                    │   tool call → bridge.call(method, args)
        │                                  ▼   ◄── awaits JSON-RPC response
   dispatch(method, params)            
        ↓
   rpcHandlers (src/sync/rpcHandlers.ts)
        ↓
   Dexie writes → useLiveQuery re-renders UI live
```

No file on disk holds your data. No drift to manage. When the app tab is not
open or the bridge toggle is off, MCP tool calls fail with an instructive
message telling the user to open the app.

## Build

```bash
cd mcp
npm install
npm run build
```

This produces `mcp/dist/index.js`.

## Run modes

### Stdio (for Claude Code / Claude Desktop)

```bash
npm start
# or
node dist/index.js
```

Logs `bridge listening on ws://127.0.0.1:8765/bridge` to stderr.

### HTTP/SSE (for ChatGPT Apps and other remote MCP clients)

```bash
MCP_PORT=8000 node dist/index.js --http
```

On Windows PowerShell:

```powershell
$env:MCP_PORT = "8000"
node dist/index.js --http
```

Both modes start the WebSocket bridge automatically — stdio and HTTP are about
how MCP itself reaches the server, not how the server reaches the app.

## Enable the bridge in the app

1. Build the server (above) and run it via your MCP client of choice.
2. `npm run dev` in the project root to start the IFS Tracker app.
3. In the app: **Settings → Claude bridge** → toggle on.
4. Status dot turns green and shows "Active in this tab" once the WS handshake
   completes.

Multiple tabs may keep connections open; whichever tab you most recently
focused is the active one for Claude's calls. Switch tabs and the active
status follows your focus.

## Configuration

| Env var            | Default                           | Purpose |
| ------------------ | --------------------------------- | --- |
| `MCP_BRIDGE_PORT`  | `8765`                            | WebSocket bridge port (loopback only) |
| `MCP_HOST`         | `127.0.0.1`                       | Host for HTTP MCP mode |
| `MCP_PORT`         | `8000`                            | Port for HTTP MCP mode |
| `MCP_AUTH_TOKEN`   | unset                             | Optional bearer token for the HTTP/SSE MCP endpoints (does NOT apply to the bridge) |
| `MCP_TLS_CERT`     | unset                             | Optional TLS certificate path for direct HTTPS serving (HTTP mode) |
| `MCP_TLS_KEY`      | unset                             | Optional TLS private key path |

The bridge has no auth — it accepts any WebSocket from `127.0.0.1`. This is
correct for a single-user, single-machine setup. If you ever expose the bridge
outside loopback, add an auth layer first.

## Tools

System / orientation:

- `bridge_status` — connected?, port, connection count, active tab metadata.
  Always responds even if no browser is connected.
- `state_summary` — entity counts, role distribution of parts, recent
  check-ins and parts, enabled streams. Call this first when starting work.

Parts:

- `parts_list` — filter by `role`, `streamId`, free-text `search`, `limit`
- `parts_get` — by `id`, plus the relationships that touch the part
- `parts_create` — new part. `name` required; `role` defaults to `unknown`
- `parts_update` — patch by `id`; only fields you pass are changed
- `parts_delete` — by `id`. Cascades to relationships; strips the part from
  existing check-ins but keeps the check-ins themselves

Relationships:

- `relationships_list` — optional `partId` filter
- `relationships_add` — `fromPartId`, `toPartId`, `type` (protects | polarized |
  allied | blended | related), optional `note`
- `relationships_delete` — by `id`

Check-ins:

- `checkins_list` — filter by `partId`, `since`, `until`, `limit`
- `checkins_get` — by `id`
- `checkins_create` — `selfEnergy` required (0-10); `activations` are
  validated against existing parts
- `checkins_delete` — by `id`

Sessions:

- `sessions_list` — most recent first; `limit` optional
- `sessions_create` — long-form entry with optional 6F notes (`find`, `focus`,
  `flesh-out`, `feel-toward`, `befriend`, `fears`)
- `sessions_delete` — by `id`

Streams:

- `streams_list_settings` — current enabled state
- `streams_set_enabled` — flip a stream by `id`

ChatGPT compatibility (read-only):

- `search` — search across parts/relationships/check-ins/sessions
- `fetch` — retrieve a single document by id from a `search` result

## What happens when the app isn't connected

Every tool call (except `bridge_status`) fails fast with:

> IFS Tracker browser app is not connected to the MCP bridge. Open the app
> (e.g. http://localhost:5173), go to Settings → Claude bridge, and enable
> the toggle. The bridge listens on ws://127.0.0.1:8765/bridge.

This is the intended kill switch — close the tab or flip the toggle to revoke
Claude's access to your data.

## Safety notes

- The bridge listens on `127.0.0.1` only. It does not accept connections from
  the network. The plain HTTP MCP mode does the same unless you change
  `MCP_HOST`.
- The bridge has no application-level auth. Trust boundary is the local
  machine.
- The HTTP MCP mode can require a bearer token via `MCP_AUTH_TOKEN`, but this
  is independent of the bridge.
- This is a reflection tool, not clinical software.
