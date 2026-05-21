// JSON-RPC 2.0 message shapes for the browser ↔ MCP-server bridge.
// Same types are mirrored on the app side; if they ever drift, we have a bug.

export type RpcId = string

// Server → App (expects a Response back)
export interface RpcRequest {
  jsonrpc: '2.0'
  id: RpcId
  method: string
  params?: unknown
}

// App → Server (one of these in response to a Request)
export interface RpcResult {
  jsonrpc: '2.0'
  id: RpcId
  result: unknown
}

export interface RpcError {
  jsonrpc: '2.0'
  id: RpcId
  error: { code: number; message: string; data?: unknown }
}

// Either side → either side (no id, no response expected)
export interface RpcNotification {
  jsonrpc: '2.0'
  method: string
  params?: unknown
}

export type RpcMessage = RpcRequest | RpcResult | RpcError | RpcNotification

// ------- Error codes -------

export const ERROR = {
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  HANDLER_THREW: -32000,
  BROWSER_NOT_CONNECTED: -32010,
  CALL_TIMEOUT: -32011,
} as const

// ------- Built-in notification methods -------

export const NOTIFY = {
  /** App → Server: "I am the active tab now; route subsequent calls to me." */
  CLAIM: 'claim',
  /** Server → App: "You are/aren't the active tab now." Params: { active: boolean } */
  CLAIM_CHANGED: 'claim-changed',
  /** Server → App: heartbeat. App replies with PONG. */
  PING: 'ping',
  /** App → Server: heartbeat response. */
  PONG: 'pong',
  /** App → Server: informational handshake right after open. Params: { tabId, userAgent, ts } */
  HELLO: 'hello',
} as const

// ------- Discriminators -------

export function isRequest(m: RpcMessage): m is RpcRequest {
  return typeof (m as RpcRequest).id === 'string' && typeof (m as RpcRequest).method === 'string'
}

export function isResult(m: RpcMessage): m is RpcResult {
  return typeof (m as RpcResult).id === 'string' && 'result' in m
}

export function isError(m: RpcMessage): m is RpcError {
  return typeof (m as RpcError).id === 'string' && 'error' in m
}

export function isNotification(m: RpcMessage): m is RpcNotification {
  return !('id' in m) && typeof (m as RpcNotification).method === 'string'
}
