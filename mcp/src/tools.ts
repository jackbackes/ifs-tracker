// MCP tool registry. Each handler is a thin forwarder to the browser bridge —
// the browser app is the source of truth (Dexie/IndexedDB) and runs the actual
// logic via src/sync/rpcHandlers.ts.
//
// All schemas, descriptions, and annotations stay here so MCP's tools/list
// reflects them; only the handler bodies are one-liners.

import { bridge } from './bridge/server.js'
import {
  PART_ROLES,
  RELATIONSHIP_TYPES,
  SELF_8CS,
} from './types.js'

export interface Tool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  outputSchema?: Record<string, unknown>
  annotations?: Record<string, unknown>
  handler: (args: Record<string, unknown>) => Promise<unknown>
}

// ---------------------------------------------------------------------------
// Forwarder helper — every cross-bridge tool body uses this.
// ---------------------------------------------------------------------------

function forward(method: string) {
  return async (args: Record<string, unknown>) => bridge.call(method, args)
}

// ---------------------------------------------------------------------------
// Shared input-schema fragments
// ---------------------------------------------------------------------------

const PART_SHAPE = {
  type: 'object' as const,
  properties: {
    name: { type: 'string' },
    role: { type: 'string', enum: PART_ROLES },
    feltAge: { type: 'number', description: 'Subjective age this part feels, in years.' },
    description: { type: 'string' },
    emotions: { type: 'array', items: { type: 'string' } },
    beliefs: { type: 'array', items: { type: 'string' } },
    bodyLocations: { type: 'array', items: { type: 'string' } },
    burdens: { type: 'array', items: { type: 'string' } },
    gifts: { type: 'array', items: { type: 'string' } },
    triggers: { type: 'array', items: { type: 'string' } },
    color: { type: 'string', description: 'Hex color (e.g. #6366f1).' },
    streamIds: { type: 'array', items: { type: 'string' } },
    firstNoticedAt: { type: 'number', description: 'Epoch ms.' },
    unburdenedAt: { type: 'number', description: 'Epoch ms when patient reports unburdening.' },
    notes: { type: 'string' },
  },
}

const SIX_F_KEYS = ['find', 'focus', 'flesh-out', 'feel-toward', 'befriend', 'fears'] as const

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

const partsTools: Tool[] = [
  {
    name: 'parts_list',
    description:
      'List parts in the IFS catalog. Optional filters: role, streamId, free-text search (matches name/description/emotions/beliefs/burdens/triggers, case-insensitive), limit. Returns parts sorted by updatedAt desc.',
    inputSchema: {
      type: 'object',
      properties: {
        role: { type: 'string', enum: PART_ROLES },
        streamId: { type: 'string' },
        search: { type: 'string' },
        limit: { type: 'number' },
      },
    },
    handler: forward('parts.list'),
  },
  {
    name: 'parts_get',
    description: 'Fetch a single part by id, with the relationships it participates in.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    handler: forward('parts.get'),
  },
  {
    name: 'parts_create',
    description:
      'Create a new part. Required: name. Role defaults to "unknown" — stay curious until you know. Returns the created part.',
    inputSchema: { ...PART_SHAPE, required: ['name'] },
    handler: forward('parts.create'),
  },
  {
    name: 'parts_update',
    description:
      'Patch an existing part. Provide only the fields you want to change. updatedAt is set automatically.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        ...PART_SHAPE.properties,
      },
      required: ['id'],
    },
    handler: forward('parts.update'),
  },
  {
    name: 'parts_delete',
    description:
      'Delete a part by id. Cascades: removes relationships involving the part, and strips its activations from existing check-ins (check-ins are kept, mirroring the app behavior).',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    handler: forward('parts.delete'),
  },
]

// ---------------------------------------------------------------------------
// Relationships
// ---------------------------------------------------------------------------

const relationshipsTools: Tool[] = [
  {
    name: 'relationships_list',
    description: 'List relationships. If partId is given, only those involving that part.',
    inputSchema: {
      type: 'object',
      properties: { partId: { type: 'string' } },
    },
    handler: forward('relationships.list'),
  },
  {
    name: 'relationships_add',
    description:
      'Add a relationship between two parts. Types: protects (directed, protector→exile), polarized (undirected), allied (undirected), blended (directed, A blends with B), related (undirected, generic).',
    inputSchema: {
      type: 'object',
      properties: {
        fromPartId: { type: 'string' },
        toPartId: { type: 'string' },
        type: { type: 'string', enum: RELATIONSHIP_TYPES },
        note: { type: 'string' },
      },
      required: ['fromPartId', 'toPartId', 'type'],
    },
    handler: forward('relationships.add'),
  },
  {
    name: 'relationships_delete',
    description: 'Delete a relationship by id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    handler: forward('relationships.delete'),
  },
]

// ---------------------------------------------------------------------------
// Check-ins
// ---------------------------------------------------------------------------

const checkinsTools: Tool[] = [
  {
    name: 'checkins_list',
    description:
      'List check-ins (most-recent first). Optional filters: partId (must appear in activations), since/until (epoch ms), limit.',
    inputSchema: {
      type: 'object',
      properties: {
        partId: { type: 'string' },
        since: { type: 'number' },
        until: { type: 'number' },
        limit: { type: 'number' },
      },
    },
    handler: forward('checkins.list'),
  },
  {
    name: 'checkins_get',
    description: 'Fetch a single check-in by id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    handler: forward('checkins.get'),
  },
  {
    name: 'checkins_create',
    description:
      'Log a check-in: which parts are activated now, Self-energy (0-10), 8Cs present, optional trigger/context/bodyState/notes. timestamp defaults to now.',
    inputSchema: {
      type: 'object',
      properties: {
        timestamp: { type: 'number', description: 'Epoch ms; defaults to now.' },
        activations: {
          type: 'array',
          description: 'Parts activated right now.',
          items: {
            type: 'object',
            properties: {
              partId: { type: 'string' },
              intensity: { type: 'number', minimum: 0, maximum: 10 },
              blended: { type: 'boolean' },
            },
            required: ['partId'],
          },
        },
        trigger: { type: 'string' },
        context: { type: 'string' },
        selfEnergy: { type: 'number', minimum: 0, maximum: 10 },
        selfQualitiesPresent: { type: 'array', items: { type: 'string', enum: SELF_8CS } },
        bodyState: { type: 'string' },
        notes: { type: 'string' },
        streamId: { type: 'string' },
        streamData: { type: 'object', additionalProperties: true },
      },
      required: ['selfEnergy'],
    },
    handler: forward('checkins.create'),
  },
  {
    name: 'checkins_delete',
    description: 'Delete a check-in by id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    handler: forward('checkins.delete'),
  },
]

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

const sessionsTools: Tool[] = [
  {
    name: 'sessions_list',
    description: 'List therapy-style sessions (long-form entries with optional 6F notes), most recent first.',
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'number' } },
    },
    handler: forward('sessions.list'),
  },
  {
    name: 'sessions_create',
    description:
      "Record a longer session entry. partsInvolved must reference existing part ids. steps6F is an object keyed by Schwartz's 6F protocol steps: find, focus, flesh-out, feel-toward, befriend, fears.",
    inputSchema: {
      type: 'object',
      properties: {
        timestamp: { type: 'number' },
        durationMinutes: { type: 'number' },
        title: { type: 'string' },
        partsInvolved: { type: 'array', items: { type: 'string' } },
        steps6F: {
          type: 'object',
          properties: Object.fromEntries(SIX_F_KEYS.map((k) => [k, { type: 'string' }])),
          additionalProperties: false,
        },
        unburdeningProgress: { type: 'string' },
        insights: { type: 'string' },
        streamId: { type: 'string' },
        notes: { type: 'string' },
      },
    },
    handler: forward('sessions.create'),
  },
  {
    name: 'sessions_delete',
    description: 'Delete a session by id.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    handler: forward('sessions.delete'),
  },
]

// ---------------------------------------------------------------------------
// Stream settings
// ---------------------------------------------------------------------------

const streamsTools: Tool[] = [
  {
    name: 'streams_list_settings',
    description:
      'List enabled/disabled state for each research stream the app knows about (core, ptsd, chronic-pain, ifio, somatic). Streams not present have not been toggled by the user yet.',
    inputSchema: { type: 'object', properties: {} },
    handler: forward('streams.listSettings'),
  },
  {
    name: 'streams_set_enabled',
    description: 'Enable or disable a research stream by id.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        enabled: { type: 'boolean' },
      },
      required: ['id', 'enabled'],
    },
    handler: forward('streams.setEnabled'),
  },
]

// ---------------------------------------------------------------------------
// System / orientation — bridge_status is local; state_summary forwards.
// ---------------------------------------------------------------------------

const systemTools: Tool[] = [
  {
    name: 'bridge_status',
    description:
      'Reports whether the IFS Tracker browser app is currently connected to the bridge. Returns connected, port, connection count, and (if connected) active tab metadata.',
    inputSchema: { type: 'object', properties: {} },
    handler: async () => bridge.status(),
  },
  {
    name: 'state_summary',
    description:
      'High-level orientation: entity counts, role distribution of parts, recent check-ins, Self-energy trend (last 10 check-ins), most-recently-updated parts. Call this first to understand what the user already has.',
    inputSchema: { type: 'object', properties: {} },
    handler: forward('state.summary'),
  },
]

// ---------------------------------------------------------------------------
// ChatGPT data-only app compatibility (search/fetch)
// Forwarded to the bridge; app implements the document builders.
// ---------------------------------------------------------------------------

const SEARCH_OUTPUT_SCHEMA = {
  type: 'object' as const,
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          url: { type: 'string' },
        },
        required: ['id', 'title', 'url'],
      },
    },
  },
  required: ['results'],
}

const FETCH_OUTPUT_SCHEMA = {
  type: 'object' as const,
  properties: {
    id: { type: 'string' },
    title: { type: 'string' },
    text: { type: 'string' },
    url: { type: 'string' },
    metadata: { type: 'object', additionalProperties: true },
  },
  required: ['id', 'title', 'text', 'url'],
}

const chatgptCompatibilityTools: Tool[] = [
  {
    name: 'search',
    description:
      'Search the IFS Tracker. Returns citation-friendly result ids, titles, and URLs. Use fetch with a returned id to read the full item.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    outputSchema: SEARCH_OUTPUT_SCHEMA,
    annotations: {
      title: 'Search IFS Tracker',
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    handler: forward('state.search'),
  },
  {
    name: 'fetch',
    description:
      'Fetch the full text and metadata for a result returned by search. Read-only; for ChatGPT Apps, company knowledge, and deep research compatibility.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    outputSchema: FETCH_OUTPUT_SCHEMA,
    annotations: {
      title: 'Fetch IFS Tracker Item',
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    },
    handler: forward('state.fetch'),
  },
]

// ---------------------------------------------------------------------------
// Export the full tool list
// ---------------------------------------------------------------------------

export const TOOLS: Tool[] = [
  ...chatgptCompatibilityTools,
  ...systemTools,
  ...partsTools,
  ...relationshipsTools,
  ...checkinsTools,
  ...sessionsTools,
  ...streamsTools,
]
