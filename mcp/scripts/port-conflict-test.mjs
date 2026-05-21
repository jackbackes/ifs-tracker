// Verifies: when bridge fails to bind (port in use), the MCP server still
// initializes and responds to tools/list. Tool calls then return a clean
// "bridge not started" error rather than crashing.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const mcpRoot = path.resolve(here, '..')
const proc = spawn(process.execPath, ['dist/index.js'], {
  cwd: mcpRoot,
  stdio: ['pipe', 'pipe', 'inherit'],
})

let buf = ''
const pending = new Map()
proc.stdout.on('data', (chunk) => {
  buf += chunk.toString('utf8')
  let i
  while ((i = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, i).trim()
    buf = buf.slice(i + 1)
    if (!line) continue
    let msg
    try { msg = JSON.parse(line) } catch { continue }
    if (msg.id != null && pending.has(msg.id)) {
      const { resolve } = pending.get(msg.id)
      pending.delete(msg.id)
      resolve(msg)
    }
  }
})

let nextId = 1
function call(method, params) {
  const id = nextId++
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params: params ?? {} }) + '\n')
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    setTimeout(() => {
      if (pending.has(id)) { pending.delete(id); reject(new Error(`timeout: ${method}`)) }
    }, 8000)
  })
}

try {
  const init = await call('initialize', {
    protocolVersion: '2024-11-05', capabilities: {},
    clientInfo: { name: 'port-conflict-test', version: '0.1' },
  })
  if (init.error) throw new Error(`initialize failed: ${init.error.message}`)
  console.log('✓ initialize succeeded despite port conflict')

  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')

  const list = await call('tools/list', {})
  if (list.error) throw new Error(`tools/list failed: ${list.error.message}`)
  console.log(`✓ tools/list returned ${list.result.tools.length} tools`)

  const status = await call('tools/call', { name: 'bridge_status', arguments: {} })
  const statusText = status.result?.content?.[0]?.text
  const statusObj = statusText ? JSON.parse(statusText) : null
  console.log(`✓ bridge_status: started=${statusObj?.bridgeStarted}, error=${statusObj?.bridgeStartError}`)
  if (statusObj?.bridgeStarted !== false) {
    throw new Error('expected bridgeStarted=false because port is occupied by server #1')
  }

  const callResult = await call('tools/call', { name: 'state_summary', arguments: {} })
  if (callResult.result?.isError !== true) {
    throw new Error(`expected isError:true, got: ${JSON.stringify(callResult.result)}`)
  }
  const errText = callResult.result?.content?.[0]?.text || ''
  console.log(`✓ state_summary errored cleanly: "${errText.slice(0, 80)}..."`)
  if (!errText.includes('bridge is not running')) {
    throw new Error('expected error text to mention bridge not running')
  }

  proc.stdin.end()
  await new Promise((r) => proc.on('exit', r))
  console.log('\nALL CHECKS PASSED')
  process.exit(0)
} catch (e) {
  console.error('FAILED:', e.message)
  proc.kill()
  process.exit(1)
}
