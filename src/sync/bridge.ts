// WebSocket bridge client. Opens a connection to the MCP server's bridge port,
// handles inbound RPC requests by dispatching to rpcHandlers, and claims active
// status on visibility/focus so this tab handles Claude's calls when foregrounded.

import { NOTIFY, type RpcMessage, type RpcNotification } from './protocol'
import { useBridgeStore, type BridgeStatus } from './bridgeStore'

type Dispatcher = (method: string, params: unknown) => Promise<unknown>

const RETRY_DELAYS_MS = [500, 1_000, 2_000, 4_000, 8_000, 16_000, 30_000]
const TAB_ID = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
  ? crypto.randomUUID()
  : `tab-${Math.random().toString(36).slice(2)}`

function isResultMsg(m: any): m is { jsonrpc: '2.0'; id: string; result: unknown } {
  return m && typeof m.id === 'string' && 'result' in m
}
function isErrorMsg(m: any): m is { jsonrpc: '2.0'; id: string; error: { code: number; message: string } } {
  return m && typeof m.id === 'string' && 'error' in m
}
function isRequestMsg(m: any): m is { jsonrpc: '2.0'; id: string; method: string; params?: unknown } {
  return m && typeof m.id === 'string' && typeof m.method === 'string'
}
function isNotificationMsg(m: any): m is RpcNotification {
  return m && !('id' in m) && typeof m.method === 'string'
}

export class BridgeClient {
  private ws: WebSocket | null = null
  private retryAttempt = 0
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private closedByUser = true
  private dispatcher: Dispatcher
  private listenersAttached = false

  constructor(dispatcher: Dispatcher) {
    this.dispatcher = dispatcher
  }

  // ---------- Lifecycle ----------

  enable(): void {
    this.closedByUser = false
    this.attachListeners()
    this.connect()
  }

  disable(): void {
    this.closedByUser = true
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = null
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'user-disable')
      } catch {
        /* ignore */
      }
      this.ws = null
    }
    this.setStatus('disabled')
    useBridgeStore.getState().setActive(false)
  }

  /** Reconnect after URL change or external reset. */
  reset(): void {
    if (this.closedByUser) return
    if (this.ws) {
      try {
        this.ws.close(1000, 'reset')
      } catch {
        /* ignore */
      }
      this.ws = null
    }
    this.retryAttempt = 0
    this.connect()
  }

  // ---------- Connection ----------

  private connect(): void {
    const { url, enabled } = useBridgeStore.getState()
    if (!enabled) {
      this.setStatus('disabled')
      return
    }
    this.setStatus('connecting')
    let ws: WebSocket
    try {
      ws = new WebSocket(url)
    } catch (e) {
      this.setStatus('error', `Failed to open WebSocket: ${(e as Error).message}`)
      this.scheduleRetry()
      return
    }
    this.ws = ws

    ws.onopen = () => {
      this.retryAttempt = 0
      this.setStatus('connected')
      this.send({
        jsonrpc: '2.0',
        method: NOTIFY.HELLO,
        params: { tabId: TAB_ID, userAgent: navigator.userAgent, ts: Date.now() },
      })
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        this.send({ jsonrpc: '2.0', method: NOTIFY.CLAIM })
      }
    }

    ws.onmessage = (ev) => this.handle(ev.data)

    ws.onerror = () => {
      // Don't set status here — onclose will fire next with details
    }

    ws.onclose = (ev) => {
      this.ws = null
      useBridgeStore.getState().setActive(false)
      if (this.closedByUser) return
      const reason = ev.reason || `close ${ev.code}`
      this.setStatus('error', reason)
      this.scheduleRetry()
    }
  }

  private scheduleRetry(): void {
    if (this.closedByUser) return
    if (this.retryTimer) clearTimeout(this.retryTimer)
    const delay = RETRY_DELAYS_MS[Math.min(this.retryAttempt, RETRY_DELAYS_MS.length - 1)]
    this.retryAttempt++
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.connect()
    }, delay)
  }

  // ---------- Inbound RPC handling ----------

  private async handle(raw: unknown): Promise<void> {
    if (typeof raw !== 'string') return
    let msg: RpcMessage
    try {
      msg = JSON.parse(raw)
    } catch {
      return
    }
    if (isNotificationMsg(msg)) {
      this.onNotification(msg)
      return
    }
    if (isRequestMsg(msg)) {
      try {
        const result = await this.dispatcher(msg.method, msg.params ?? {})
        this.send({ jsonrpc: '2.0', id: msg.id, result })
      } catch (e) {
        const err = e as Error & { code?: number }
        this.send({
          jsonrpc: '2.0',
          id: msg.id,
          error: {
            code: typeof err.code === 'number' ? err.code : -32000,
            message: err.message || String(e),
          },
        })
      }
      return
    }
    // The server doesn't initiate Results/Errors against the app; ignore.
    void (isResultMsg(msg) || isErrorMsg(msg))
  }

  private onNotification(msg: RpcNotification): void {
    switch (msg.method) {
      case NOTIFY.PING:
        this.send({ jsonrpc: '2.0', method: NOTIFY.PONG })
        return
      case NOTIFY.CLAIM_CHANGED: {
        const params = (msg.params ?? {}) as { active?: boolean }
        useBridgeStore.getState().setActive(params.active === true)
        return
      }
      default:
        return
    }
  }

  // ---------- Claim-on-focus ----------

  private attachListeners(): void {
    if (this.listenersAttached) return
    this.listenersAttached = true
    const claim = () => this.tryClaim()
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') claim()
    })
    window.addEventListener('focus', claim)
  }

  private tryClaim(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    this.send({ jsonrpc: '2.0', method: NOTIFY.CLAIM })
  }

  // ---------- Helpers ----------

  private send(msg: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return
    this.ws.send(JSON.stringify(msg))
  }

  private setStatus(status: BridgeStatus, lastError: string | null = null): void {
    useBridgeStore.getState().setStatus(status, lastError)
  }
}
