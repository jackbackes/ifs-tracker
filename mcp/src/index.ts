#!/usr/bin/env node
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js'
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { Request, Response } from 'express'
import {
  CallToolRequestSchema,
  isInitializeRequest,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js'
import { TOOLS } from './tools.js'
import { bridge } from './bridge/server.js'

const BRIDGE_PORT = Number.parseInt(process.env.MCP_BRIDGE_PORT || '8765', 10)

const AUTH_TOKEN = process.env.MCP_AUTH_TOKEN || process.env.IFS_MCP_AUTH_TOKEN

function createServer(): Server {
  const server = new Server(
    {
      name: 'ifs-tracker',
      version: '0.1.0',
    },
    {
      capabilities: { tools: {} },
    },
  )

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
      outputSchema: t.outputSchema,
      annotations: t.annotations,
    })),
  }))

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const tool = TOOLS.find((t) => t.name === req.params.name)
    if (!tool) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Unknown tool: ${req.params.name}` }],
      }
    }

    try {
      const result = await tool.handler((req.params.arguments ?? {}) as Record<string, unknown>)
      if (result && typeof result === 'object' && 'content' in result) {
        return result as {
          content: Array<{ type: 'text'; text: string }>
          structuredContent?: Record<string, unknown>
        }
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent:
          result && typeof result === 'object' && !Array.isArray(result)
            ? (result as Record<string, unknown>)
            : undefined,
      }
    } catch (e) {
      return {
        isError: true,
        content: [{ type: 'text', text: (e as Error).message }],
      }
    }
  })

  return server
}

async function startStdioServer() {
  // Log to stderr only; stdout is the MCP transport channel.
  const transport = new StdioServerTransport()
  await createServer().connect(transport)
}

async function startHttpServer() {
  const host = process.env.MCP_HOST || '127.0.0.1'
  const port = Number.parseInt(process.env.MCP_PORT || '8000', 10)
  const app = createMcpExpressApp({ host })

  const streamableSessions: Record<
    string,
    { server: Server; transport: StreamableHTTPServerTransport }
  > = {}
  const sseSessions: Record<string, { server: Server; transport: SSEServerTransport }> = {}

  function isAuthorized(req: Request): boolean {
    if (!AUTH_TOKEN) return true
    return req.headers.authorization === `Bearer ${AUTH_TOKEN}`
  }

  function rejectUnauthorized(res: Response): void {
    res
      .status(401)
      .set('WWW-Authenticate', 'Bearer realm="ifs-tracker-mcp"')
      .json({
        jsonrpc: '2.0',
        error: { code: -32001, message: 'Unauthorized' },
        id: null,
      })
  }

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ ok: true, name: 'ifs-tracker', auth: AUTH_TOKEN ? 'bearer' : 'none' })
  })

  app.post('/mcp', async (req: Request, res: Response) => {
    if (!isAuthorized(req)) {
      rejectUnauthorized(res)
      return
    }
    const sessionId = Array.isArray(req.headers['mcp-session-id'])
      ? req.headers['mcp-session-id'][0]
      : req.headers['mcp-session-id']
    try {
      let session = sessionId ? streamableSessions[sessionId] : undefined
      if (!session && !sessionId && isInitializeRequest(req.body)) {
        const server = createServer()
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: () => randomUUID(),
          enableJsonResponse: true,
          onsessioninitialized: (newSessionId) => {
            streamableSessions[newSessionId] = { server, transport }
          },
        })
        session = { server, transport }
        transport.onclose = () => {
          const closedSessionId = transport.sessionId
          if (closedSessionId) delete streamableSessions[closedSessionId]
          void server.close()
        }
        await server.connect(transport)
      }

      if (!session) {
        res.status(400).json({
          jsonrpc: '2.0',
          error: { code: -32000, message: 'Bad Request: no valid MCP session' },
          id: null,
        })
        return
      }

      await session.transport.handleRequest(req, res, req.body)
    } catch (e) {
      process.stderr.write(`[ifs-tracker-mcp] HTTP /mcp error: ${(e as Error).stack ?? e}\n`)
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: { code: -32603, message: 'Internal server error' },
          id: null,
        })
      }
    }
  })

  app.get('/mcp', async (req: Request, res: Response) => {
    if (!isAuthorized(req)) {
      rejectUnauthorized(res)
      return
    }
    const sessionId = Array.isArray(req.headers['mcp-session-id'])
      ? req.headers['mcp-session-id'][0]
      : req.headers['mcp-session-id']
    const session = sessionId ? streamableSessions[sessionId] : undefined
    if (!session) {
      res.status(400).send('Invalid or missing MCP session id')
      return
    }
    await session.transport.handleRequest(req, res)
  })

  app.delete('/mcp', async (req: Request, res: Response) => {
    if (!isAuthorized(req)) {
      rejectUnauthorized(res)
      return
    }
    const sessionId = Array.isArray(req.headers['mcp-session-id'])
      ? req.headers['mcp-session-id'][0]
      : req.headers['mcp-session-id']
    const session = sessionId ? streamableSessions[sessionId] : undefined
    if (!session) {
      res.status(400).send('Invalid or missing MCP session id')
      return
    }
    await session.transport.handleRequest(req, res)
  })

  app.get('/sse', async (req: Request, res: Response) => {
    if (!isAuthorized(req)) {
      rejectUnauthorized(res)
      return
    }
    const transport = new SSEServerTransport('/messages', res)
    const server = createServer()
    sseSessions[transport.sessionId] = { server, transport }
    transport.onclose = () => {
      delete sseSessions[transport.sessionId]
      void server.close()
    }
    await server.connect(transport)
  })

  app.post('/messages', async (req: Request, res: Response) => {
    if (!isAuthorized(req)) {
      rejectUnauthorized(res)
      return
    }
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : undefined
    const session = sessionId ? sseSessions[sessionId] : undefined
    if (!session) {
      res.status(400).send('Invalid or missing SSE session id')
      return
    }
    await session.transport.handlePostMessage(req, res, req.body)
  })

  const certPath = process.env.MCP_TLS_CERT
  const keyPath = process.env.MCP_TLS_KEY
  let server: http.Server | https.Server
  let proto: 'http' | 'https'
  if (certPath && keyPath) {
    server = https.createServer(
      {
        cert: readFileSync(certPath),
        key: readFileSync(keyPath),
      },
      app,
    )
    proto = 'https'
  } else {
    server = http.createServer(app)
    proto = 'http'
  }

  server.on('error', (error: Error) => {
    process.stderr.write(`[ifs-tracker-mcp] listen failed: ${error.stack ?? error}\n`)
    process.exit(1)
  })

  server.listen(port, host, () => {
    process.stderr.write(`[ifs-tracker-mcp] MCP listening at ${proto}://${host}:${port}/mcp\n`)
    process.stderr.write(`[ifs-tracker-mcp] legacy SSE endpoint at ${proto}://${host}:${port}/sse\n`)
    if (AUTH_TOKEN) process.stderr.write('[ifs-tracker-mcp] bearer auth enabled\n')
  })
}

async function main() {
  // Bridge to the browser app runs alongside whichever MCP transport(s) we pick.
  // Bridge failure (port in use, etc.) must NOT prevent MCP initialization —
  // tool calls will surface the failure with a clear message instead.
  try {
    await bridge.start(BRIDGE_PORT)
  } catch (e) {
    process.stderr.write(
      `[ifs-tracker-mcp] bridge.start threw unexpectedly: ${(e as Error).message}\n` +
        '[ifs-tracker-mcp] continuing MCP startup; tool calls will fail until restart.\n',
    )
  }

  if (process.argv.includes('--http') || process.env.MCP_TRANSPORT === 'http') {
    await startHttpServer()
    return
  }
  await startStdioServer()
}

main().catch((e) => {
  process.stderr.write(`[ifs-tracker-mcp] fatal: ${(e as Error).stack ?? String(e)}\n`)
  process.exit(1)
})
