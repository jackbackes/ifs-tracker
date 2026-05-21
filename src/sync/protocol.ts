// Mirror of mcp/src/bridge/protocol.ts. Keep in sync.

export type RpcId = string

export interface RpcRequest {
  jsonrpc: '2.0'
  id: RpcId
  method: string
  params?: unknown
}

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

export interface RpcNotification {
  jsonrpc: '2.0'
  method: string
  params?: unknown
}

export type RpcMessage = RpcRequest | RpcResult | RpcError | RpcNotification

export const ERROR = {
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  HANDLER_THREW: -32000,
} as const

export const NOTIFY = {
  CLAIM: 'claim',
  CLAIM_CHANGED: 'claim-changed',
  PING: 'ping',
  PONG: 'pong',
  HELLO: 'hello',
} as const
