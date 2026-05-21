// Zero-render component. Owns the singleton BridgeClient, ties it to the
// Zustand store, and reacts to user toggling enable/url in Settings.

import { useEffect, useRef } from 'react'
import { BridgeClient } from './bridge'
import { dispatch } from './rpcHandlers'
import { useBridgeStore } from './bridgeStore'

export default function BridgeBoot() {
  const clientRef = useRef<BridgeClient | null>(null)
  const enabled = useBridgeStore((s) => s.enabled)
  const url = useBridgeStore((s) => s.url)

  // Instantiate once
  if (!clientRef.current) {
    clientRef.current = new BridgeClient((method, params) => dispatch(method, params))
  }

  // React to enable changes
  useEffect(() => {
    const client = clientRef.current!
    if (enabled) client.enable()
    else client.disable()
  }, [enabled])

  // React to URL changes (only when enabled — otherwise no-op)
  useEffect(() => {
    const client = clientRef.current!
    if (enabled) client.reset()
  }, [url, enabled])

  return null
}
