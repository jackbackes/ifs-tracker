// One-off smoke test: connect to the bridge as if we were the browser app.
// Exercises hello + claim + ping/pong + claim-changed notification.
// Exits 0 on success, non-zero on failure.
import WebSocket from 'ws'

const URL = process.env.BRIDGE_URL || 'ws://127.0.0.1:8765/bridge'
const ws = new WebSocket(URL)
let claimAcknowledged = false
let exitCode = 1

const timeout = setTimeout(() => {
  console.error('smoketest: timed out waiting for claim-changed')
  ws.close()
  process.exit(2)
}, 5000)

ws.on('open', () => {
  ws.send(JSON.stringify({
    jsonrpc: '2.0',
    method: 'hello',
    params: { tabId: 'smoketest', userAgent: 'bridge-smoketest', ts: Date.now() },
  }))
  ws.send(JSON.stringify({ jsonrpc: '2.0', method: 'claim' }))
})

ws.on('message', (raw) => {
  const text = raw.toString()
  let msg
  try { msg = JSON.parse(text) } catch { return }
  if (msg.method === 'ping') {
    ws.send(JSON.stringify({ jsonrpc: '2.0', method: 'pong' }))
    return
  }
  if (msg.method === 'claim-changed' && msg.params?.active === true) {
    claimAcknowledged = true
    exitCode = 0
    console.log('smoketest: claim acknowledged — bridge works')
    clearTimeout(timeout)
    ws.close()
  }
})

ws.on('close', () => {
  if (!claimAcknowledged) console.error('smoketest: closed before claim-changed')
  process.exit(exitCode)
})

ws.on('error', (e) => {
  console.error('smoketest: ws error:', e.message)
  clearTimeout(timeout)
  process.exit(3)
})
