// WebSocket bridge: the MCP server's link to the browser app.
// The browser is the source of truth (IndexedDB); this server forwards
// RPC requests to whichever browser tab most recently claimed the bridge.

import http from 'node:http'
import { randomUUID } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import {
  ERROR,
  NOTIFY,
  isError as isErrorMsg,
  isNotification,
  isRequest,
  isResult,
  type RpcId,
  type RpcMessage,
  type RpcNotification,
  type RpcRequest,
} from './protocol.js'

export class BridgeUnavailableError extends Error {
  code = ERROR.BROWSER_NOT_CONNECTED
  constructor() {
    super(
      'IFS Tracker browser app is not connected to the MCP bridge. ' +
        'Open the app (e.g. http://localhost:5173), go to Settings → Claude bridge, ' +
        'and enable the toggle. The bridge listens on ws://127.0.0.1:8765/bridge.',
    )
    this.name = 'BridgeUnavailableError'
  }
}

export class BridgeNotStartedError extends Error {
  code = ERROR.BROWSER_NOT_CONNECTED
  constructor(reason: string) {
    super(
      `IFS Tracker bridge is not running on the server: ${reason}. ` +
        'Restart the MCP server. If the problem persists, another process may be holding the bridge port.',
    )
    this.name = 'BridgeNotStartedError'
  }
}

export class BridgeTimeoutError extends Error {
  code = ERROR.CALL_TIMEOUT
  constructor(method: string, ms: number) {
    super(`Bridge call '${method}' timed out after ${ms}ms — the browser tab may be frozen or unresponsive.`)
    this.name = 'BridgeTimeoutError'
  }
}

interface Pending {
  resolve: (v: unknown) => void
  reject: (e: Error) => void
  timer: NodeJS.Timeout
}

interface ConnectionMeta {
  id: string
  tabId?: string
  userAgent?: string
  connectedAt: number
  lastClaimAt?: number
}

const HEARTBEAT_MS = 25_000
const HEARTBEAT_TIMEOUT_MS = 10_000
const DEFAULT_CALL_TIMEOUT_MS = 10_000

class Bridge {
  private connections = new Set<WebSocket>()
  private meta = new WeakMap<WebSocket, ConnectionMeta>()
  /** Most-recently-claimed ws goes to index 0. */
  private claimOrder: WebSocket[] = []
  private activeSocket: WebSocket | null = null
  private pending = new Map<RpcId, Pending>()
  private heartbeatTimers = new WeakMap<WebSocket, NodeJS.Timeout>()
  private pingDeadline = new WeakMap<WebSocket, number>()
  private port = 0
  private startedOk = false
  private startError: string | null = null

  /**
   * Start the WS server. Resolves regardless of whether the listen succeeded —
   * a failed bind (EADDRINUSE etc.) is recorded in startError, but MCP
   * initialization must not depend on the bridge being up. Tool calls will
   * surface the failure with a clear message via BridgeNotStartedError.
   */
  start(port: number): Promise<void> {
    this.port = port
    const httpServer = http.createServer()
    const wss = new WebSocketServer({ noServer: true })

    httpServer.on('upgrade', (req, sock, head) => {
      const remote = req.socket.remoteAddress ?? ''
      // No auth; just refuse anything that isn't loopback.
      const isLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1'
      if (!isLoopback) {
        sock.write('HTTP/1.1 403 Forbidden\r\n\r\n')
        sock.destroy()
        return
      }
      const url = new URL(req.url ?? '/', 'http://x')
      if (url.pathname !== '/bridge') {
        sock.write('HTTP/1.1 404 Not Found\r\n\r\n')
        sock.destroy()
        return
      }
      wss.handleUpgrade(req, sock, head, (ws) => this.adopt(ws))
    })

    return new Promise<void>((resolve) => {
      const onError = (err: Error) => {
        this.startedOk = false
        this.startError = err.message
        process.stderr.write(
          `[ifs-tracker-mcp] bridge failed to start on port ${port}: ${err.message}\n` +
            `[ifs-tracker-mcp] MCP server will continue; tool calls will fail until the bridge is restartable.\n`,
        )
        resolve()
      }
      httpServer.once('error', onError)
      httpServer.listen(port, '127.0.0.1', () => {
        httpServer.off('error', onError)
        this.startedOk = true
        this.startError = null
        process.stderr.write(`[ifs-tracker-mcp] bridge listening on ws://127.0.0.1:${port}/bridge\n`)
        resolve()
      })
    })
  }

  private adopt(ws: WebSocket): void {
    const id = randomUUID()
    this.connections.add(ws)
    this.meta.set(ws, { id, connectedAt: Date.now() })
    this.startHeartbeat(ws)

    ws.on('message', (raw) => this.onMessage(ws, raw.toString()))
    ws.on('close', () => this.onClose(ws))
    ws.on('error', () => {
      // ws will fire 'close' too; nothing more to do here.
    })
  }

  private onMessage(ws: WebSocket, text: string): void {
    let msg: RpcMessage
    try {
      msg = JSON.parse(text)
    } catch {
      return
    }
    if (isNotification(msg)) {
      this.onNotification(ws, msg)
      return
    }
    if (isResult(msg) || isErrorMsg(msg)) {
      const p = this.pending.get(msg.id)
      if (!p) return
      this.pending.delete(msg.id)
      clearTimeout(p.timer)
      if (isErrorMsg(msg)) {
        const err = new Error(msg.error.message)
        ;(err as Error & { code?: number }).code = msg.error.code
        p.reject(err)
      } else {
        p.resolve(msg.result)
      }
    }
    // The app shouldn't be sending us Requests (we drive); ignore if it does.
  }

  private onNotification(ws: WebSocket, msg: RpcNotification): void {
    switch (msg.method) {
      case NOTIFY.CLAIM:
        this.claim(ws)
        return
      case NOTIFY.PONG:
        this.pingDeadline.delete(ws)
        return
      case NOTIFY.HELLO: {
        const params = (msg.params ?? {}) as { tabId?: string; userAgent?: string }
        const m = this.meta.get(ws)
        if (m) {
          m.tabId = params.tabId
          m.userAgent = params.userAgent
        }
        return
      }
      default:
        // Unknown notification — ignore silently
        return
    }
  }

  private claim(ws: WebSocket): void {
    if (!this.connections.has(ws)) return
    const m = this.meta.get(ws)
    if (m) m.lastClaimAt = Date.now()

    // Move ws to front of LRU
    const idx = this.claimOrder.indexOf(ws)
    if (idx !== -1) this.claimOrder.splice(idx, 1)
    this.claimOrder.unshift(ws)

    const prevActive = this.activeSocket
    if (prevActive === ws) return // no-op
    this.activeSocket = ws

    // Tell the new active "you're active" and previous "you're not"
    this.notify(ws, NOTIFY.CLAIM_CHANGED, { active: true })
    if (prevActive && this.connections.has(prevActive)) {
      this.notify(prevActive, NOTIFY.CLAIM_CHANGED, { active: false })
    }
  }

  private onClose(ws: WebSocket): void {
    this.connections.delete(ws)
    this.stopHeartbeat(ws)
    const idx = this.claimOrder.indexOf(ws)
    if (idx !== -1) this.claimOrder.splice(idx, 1)

    if (this.activeSocket === ws) {
      // Promote the next-most-recently-claimed surviving socket
      const next = this.claimOrder.find((s) => this.connections.has(s)) ?? null
      this.activeSocket = next
      if (next) {
        this.notify(next, NOTIFY.CLAIM_CHANGED, { active: true })
      }
    }
  }

  private startHeartbeat(ws: WebSocket): void {
    const timer = setInterval(() => {
      if (ws.readyState !== WebSocket.OPEN) return
      // If we already sent a ping and haven't heard back in time, close
      const deadline = this.pingDeadline.get(ws)
      if (deadline && Date.now() > deadline) {
        try {
          ws.close(4002, 'heartbeat-timeout')
        } catch {
          /* ignore */
        }
        return
      }
      this.notify(ws, NOTIFY.PING)
      this.pingDeadline.set(ws, Date.now() + HEARTBEAT_TIMEOUT_MS)
    }, HEARTBEAT_MS)
    this.heartbeatTimers.set(ws, timer)
  }

  private stopHeartbeat(ws: WebSocket): void {
    const t = this.heartbeatTimers.get(ws)
    if (t) {
      clearInterval(t)
      this.heartbeatTimers.delete(ws)
    }
    this.pingDeadline.delete(ws)
  }

  private notify(ws: WebSocket, method: string, params?: unknown): void {
    if (ws.readyState !== WebSocket.OPEN) return
    const note: RpcNotification = { jsonrpc: '2.0', method, params }
    ws.send(JSON.stringify(note))
  }

  // -------- Public API for the MCP tool handlers --------

  async call(method: string, params: unknown, timeoutMs = DEFAULT_CALL_TIMEOUT_MS): Promise<unknown> {
    if (!this.startedOk) {
      throw new BridgeNotStartedError(this.startError ?? 'unknown reason')
    }
    const ws = this.activeSocket
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      throw new BridgeUnavailableError()
    }
    const id = randomUUID()
    const req: RpcRequest = { jsonrpc: '2.0', id, method, params }
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new BridgeTimeoutError(method, timeoutMs))
        }
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      ws.send(JSON.stringify(req))
    })
  }

  isConnected(): boolean {
    return !!this.activeSocket && this.activeSocket.readyState === WebSocket.OPEN
  }

  status(): {
    bridgeStarted: boolean
    bridgeStartError: string | null
    connected: boolean
    port: number
    connectionCount: number
    activeTab: { tabId?: string; userAgent?: string; lastClaimAt?: number } | null
  } {
    const meta = this.activeSocket ? this.meta.get(this.activeSocket) : undefined
    return {
      bridgeStarted: this.startedOk,
      bridgeStartError: this.startError,
      connected: this.isConnected(),
      port: this.port,
      connectionCount: this.connections.size,
      activeTab: meta
        ? { tabId: meta.tabId, userAgent: meta.userAgent, lastClaimAt: meta.lastClaimAt }
        : null,
    }
  }
}

export const bridge = new Bridge()
