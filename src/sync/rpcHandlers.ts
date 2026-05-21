// RPC handlers — the app-side execution layer for bridge calls from the MCP server.
// Mirrors the semantics of the old mcp/src/tools.ts file-based handlers,
// but executes against Dexie/IndexedDB so the browser stays the source of truth.
//
// All inputs are typed as `unknown` because they cross the WS wire as JSON.
// Validation happens inline; throw with a clear message on bad input.

import { v4 as uuid } from 'uuid'
import { db } from '@/db/schema'
import { newPart, savePart, deletePart, addRelationship, deleteRelationship } from '@/store/parts'
import { newCheckIn, saveCheckIn, deleteCheckIn } from '@/store/checkins'
import { setStreamEnabled } from '@/store/streams'
import { dispatch as logDispatch } from '@/store/messageLog'
import { PART_ROLES, RELATIONSHIP_TYPES, SELF_8CS } from '@/domain/types'
import type {
  CheckIn,
  Part,
  PartRole,
  Relationship,
  RelationshipType,
  SelfQualityC,
  Session,
  SixF,
} from '@/domain/types'

// Inline CheckIn['activations'] item type — domain/types.ts doesn't name it.
type CheckInActivation = CheckIn['activations'][number]

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

function asObj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  return v as Record<string, unknown>
}

function requireString(o: Record<string, unknown>, key: string): string {
  const v = o[key]
  if (typeof v !== 'string' || v.length === 0) throw new Error(`Argument '${key}' must be a non-empty string`)
  return v
}
function optString(o: Record<string, unknown>, key: string): string | undefined {
  const v = o[key]
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'string') throw new Error(`Argument '${key}' must be a string`)
  return v
}
function optStringArray(o: Record<string, unknown>, key: string): string[] | undefined {
  const v = o[key]
  if (v === undefined || v === null) return undefined
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) {
    throw new Error(`Argument '${key}' must be an array of strings`)
  }
  return v
}
function optNumber(o: Record<string, unknown>, key: string): number | undefined {
  const v = o[key]
  if (v === undefined || v === null) return undefined
  if (typeof v !== 'number' || Number.isNaN(v)) throw new Error(`Argument '${key}' must be a number`)
  return v
}
function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}
function compact(value: unknown): string {
  if (value === undefined || value === null) return ''
  if (Array.isArray(value)) return value.filter(Boolean).join(', ')
  return String(value)
}
function documentUrl(kind: string, id: string): string {
  return `ifs-tracker://${kind}/${encodeURIComponent(id)}`
}

const SIX_F_KEYS: SixF[] = ['find', 'focus', 'flesh-out', 'feel-toward', 'befriend', 'fears']

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

async function partsList(raw: unknown) {
  const a = asObj(raw)
  const role = optString(a, 'role') as PartRole | undefined
  const streamId = optString(a, 'streamId')
  const search = optString(a, 'search')?.toLowerCase()
  const limit = optNumber(a, 'limit')
  let parts = await db.parts.toArray()
  if (role) {
    if (!PART_ROLES.some((r) => r.id === role)) {
      throw new Error(`role must be one of: ${PART_ROLES.map((r) => r.id).join(', ')}`)
    }
    parts = parts.filter((p) => p.role === role)
  }
  if (streamId) parts = parts.filter((p) => p.streamIds.includes(streamId))
  if (search) {
    parts = parts.filter((p) => {
      const hay = [
        p.name,
        p.description ?? '',
        ...p.emotions,
        ...p.beliefs,
        ...p.burdens,
        ...p.triggers,
        ...p.gifts,
        ...p.bodyLocations,
        p.notes ?? '',
      ]
        .join(' \n ')
        .toLowerCase()
      return hay.includes(search)
    })
  }
  parts.sort((a, b) => b.updatedAt - a.updatedAt)
  if (limit && limit > 0) parts = parts.slice(0, limit)
  return { count: parts.length, parts }
}

async function partsGet(raw: unknown) {
  const id = requireString(asObj(raw), 'id')
  const part = await db.parts.get(id)
  if (!part) throw new Error(`No part with id ${id}`)
  const relationships = await db.relationships
    .filter((r) => r.fromPartId === id || r.toPartId === id)
    .toArray()
  return { part, relationships }
}

function partFromInput(raw: unknown, base?: Part): Part {
  const a = asObj(raw)
  const role = (optString(a, 'role') as PartRole | undefined) ?? base?.role ?? 'unknown'
  if (!PART_ROLES.some((r) => r.id === role)) {
    throw new Error(`role must be one of: ${PART_ROLES.map((r) => r.id).join(', ')}`)
  }
  const now = Date.now()
  if (base) {
    // Update path — preserve id/createdAt, patch the rest with whatever was provided
    return {
      ...base,
      name: optString(a, 'name') ?? base.name,
      role,
      feltAge: optNumber(a, 'feltAge') ?? base.feltAge,
      description: optString(a, 'description') ?? base.description,
      emotions: optStringArray(a, 'emotions') ?? base.emotions,
      beliefs: optStringArray(a, 'beliefs') ?? base.beliefs,
      bodyLocations: optStringArray(a, 'bodyLocations') ?? base.bodyLocations,
      burdens: optStringArray(a, 'burdens') ?? base.burdens,
      gifts: optStringArray(a, 'gifts') ?? base.gifts,
      triggers: optStringArray(a, 'triggers') ?? base.triggers,
      color: optString(a, 'color') ?? base.color,
      streamIds: optStringArray(a, 'streamIds') ?? base.streamIds,
      firstNoticedAt: optNumber(a, 'firstNoticedAt') ?? base.firstNoticedAt,
      unburdenedAt: optNumber(a, 'unburdenedAt') ?? base.unburdenedAt,
      notes: optString(a, 'notes') ?? base.notes,
      updatedAt: now,
    }
  }
  // Create path — newPart() applies sensible defaults
  return newPart({
    name: optString(a, 'name'),
    role,
    feltAge: optNumber(a, 'feltAge'),
    description: optString(a, 'description'),
    emotions: optStringArray(a, 'emotions'),
    beliefs: optStringArray(a, 'beliefs'),
    bodyLocations: optStringArray(a, 'bodyLocations'),
    burdens: optStringArray(a, 'burdens'),
    gifts: optStringArray(a, 'gifts'),
    triggers: optStringArray(a, 'triggers'),
    color: optString(a, 'color'),
    streamIds: optStringArray(a, 'streamIds'),
    firstNoticedAt: optNumber(a, 'firstNoticedAt'),
    unburdenedAt: optNumber(a, 'unburdenedAt'),
    notes: optString(a, 'notes'),
  })
}

async function partsCreate(raw: unknown) {
  const a = asObj(raw)
  requireString(a, 'name')
  const part = partFromInput(raw)
  await savePart(part)
  return part
}

async function partsUpdate(raw: unknown) {
  const a = asObj(raw)
  const id = requireString(a, 'id')
  const cur = await db.parts.get(id)
  if (!cur) throw new Error(`No part with id ${id}`)
  const next = partFromInput(raw, cur)
  await savePart(next)
  return next
}

async function partsDelete(raw: unknown) {
  const id = requireString(asObj(raw), 'id')
  const existing = await db.parts.get(id)
  if (!existing) throw new Error(`No part with id ${id}`)
  const relsBefore = await db.relationships
    .filter((r) => r.fromPartId === id || r.toPartId === id)
    .count()
  const checkinsBefore = await db.checkins
    .filter((c) => c.activations.some((a) => a.partId === id))
    .count()
  await deletePart(id) // cascades to rels + strips from check-ins
  return {
    deletedPart: id,
    relationshipsRemoved: relsBefore,
    checkinsTouched: checkinsBefore,
  }
}

// ---------------------------------------------------------------------------
// Relationships
// ---------------------------------------------------------------------------

async function relationshipsList(raw: unknown) {
  const partId = optString(asObj(raw), 'partId')
  const all = await db.relationships.toArray()
  const filtered = partId
    ? all.filter((r) => r.fromPartId === partId || r.toPartId === partId)
    : all
  return { count: filtered.length, relationships: filtered }
}

async function relationshipsAdd(raw: unknown) {
  const a = asObj(raw)
  const fromPartId = requireString(a, 'fromPartId')
  const toPartId = requireString(a, 'toPartId')
  const type = requireString(a, 'type') as RelationshipType
  if (!RELATIONSHIP_TYPES.some((t) => t.id === type)) {
    throw new Error(`type must be one of: ${RELATIONSHIP_TYPES.map((t) => t.id).join(', ')}`)
  }
  const note = optString(a, 'note')
  const fromExists = await db.parts.get(fromPartId)
  if (!fromExists) throw new Error(`No part with id ${fromPartId}`)
  const toExists = await db.parts.get(toPartId)
  if (!toExists) throw new Error(`No part with id ${toPartId}`)
  return await addRelationship(fromPartId, toPartId, type, note)
}

async function relationshipsDelete(raw: unknown) {
  const id = requireString(asObj(raw), 'id')
  const existing = await db.relationships.get(id)
  if (!existing) throw new Error(`No relationship with id ${id}`)
  await deleteRelationship(id)
  return { deleted: id }
}

// ---------------------------------------------------------------------------
// Check-ins
// ---------------------------------------------------------------------------

function parseActivations(raw: unknown): CheckInActivation[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new Error('activations must be an array')
  return raw.map((a, i) => {
    if (!a || typeof a !== 'object') throw new Error(`activations[${i}] must be an object`)
    const o = a as Record<string, unknown>
    const partId = typeof o.partId === 'string' ? o.partId : null
    if (!partId) throw new Error(`activations[${i}].partId must be a string`)
    const intensity = typeof o.intensity === 'number' ? clamp(o.intensity, 0, 10) : 5
    const blended = o.blended === true
    return { partId, intensity, blended }
  })
}

function parseSelfQualities(raw: unknown): SelfQualityC[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new Error('selfQualitiesPresent must be an array')
  const ids = SELF_8CS.map((q) => q.id)
  for (const x of raw) {
    if (typeof x !== 'string' || !(ids as string[]).includes(x)) {
      throw new Error(`Invalid 8C: ${x}. Must be one of: ${ids.join(', ')}`)
    }
  }
  return raw as SelfQualityC[]
}

async function checkinsList(raw: unknown) {
  const a = asObj(raw)
  const partId = optString(a, 'partId')
  const since = optNumber(a, 'since')
  const until = optNumber(a, 'until')
  const limit = optNumber(a, 'limit')
  let all = await db.checkins.toArray()
  if (partId) all = all.filter((c) => c.activations.some((act) => act.partId === partId))
  if (since !== undefined) all = all.filter((c) => c.timestamp >= since)
  if (until !== undefined) all = all.filter((c) => c.timestamp <= until)
  all.sort((a, b) => b.timestamp - a.timestamp)
  if (limit && limit > 0) all = all.slice(0, limit)
  return { count: all.length, checkins: all }
}

async function checkinsGet(raw: unknown) {
  const id = requireString(asObj(raw), 'id')
  const c = await db.checkins.get(id)
  if (!c) throw new Error(`No check-in with id ${id}`)
  return c
}

async function checkinsCreate(raw: unknown) {
  const a = asObj(raw)
  const selfEnergy = optNumber(a, 'selfEnergy')
  if (selfEnergy === undefined) throw new Error('selfEnergy is required (0-10)')
  const activations = parseActivations(a.activations)
  for (const act of activations) {
    const p = await db.parts.get(act.partId)
    if (!p) throw new Error(`activations references unknown partId ${act.partId}`)
  }
  const selfQualitiesPresent = parseSelfQualities(a.selfQualitiesPresent)
  const streamData =
    a.streamData && typeof a.streamData === 'object'
      ? (a.streamData as Record<string, unknown>)
      : undefined
  const checkin: CheckIn = newCheckIn({
    timestamp: optNumber(a, 'timestamp') ?? Date.now(),
    activations,
    trigger: optString(a, 'trigger'),
    context: optString(a, 'context'),
    selfEnergy: clamp(selfEnergy, 0, 10),
    selfQualitiesPresent,
    bodyState: optString(a, 'bodyState'),
    notes: optString(a, 'notes'),
    streamId: optString(a, 'streamId'),
    streamData,
  })
  await saveCheckIn(checkin)
  return checkin
}

async function checkinsDeleteHandler(raw: unknown) {
  const id = requireString(asObj(raw), 'id')
  const c = await db.checkins.get(id)
  if (!c) throw new Error(`No check-in with id ${id}`)
  await deleteCheckIn(id)
  return { deleted: id }
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

function parseSteps6F(raw: unknown): Partial<Record<SixF, string>> | undefined {
  if (raw === undefined || raw === null) return undefined
  if (typeof raw !== 'object') throw new Error('steps6F must be an object')
  const obj = raw as Record<string, unknown>
  const out: Partial<Record<SixF, string>> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (!SIX_F_KEYS.includes(k as SixF)) {
      throw new Error(`steps6F key '${k}' is not one of: ${SIX_F_KEYS.join(', ')}`)
    }
    if (typeof v !== 'string') throw new Error(`steps6F.${k} must be a string`)
    out[k as SixF] = v
  }
  return out
}

async function sessionsList(raw: unknown) {
  const limit = optNumber(asObj(raw), 'limit')
  let sessions = await db.sessions.toArray()
  sessions.sort((a, b) => b.timestamp - a.timestamp)
  if (limit && limit > 0) sessions = sessions.slice(0, limit)
  return { count: sessions.length, sessions }
}

async function sessionsCreate(raw: unknown) {
  const a = asObj(raw)
  const partsInvolved = optStringArray(a, 'partsInvolved') ?? []
  for (const pid of partsInvolved) {
    const p = await db.parts.get(pid)
    if (!p) throw new Error(`partsInvolved references unknown partId ${pid}`)
  }
  const steps6F = parseSteps6F(a.steps6F)
  const session: Session = {
    id: uuid(),
    timestamp: optNumber(a, 'timestamp') ?? Date.now(),
    durationMinutes: optNumber(a, 'durationMinutes'),
    title: optString(a, 'title'),
    partsInvolved,
    steps6F,
    unburdeningProgress: optString(a, 'unburdeningProgress'),
    insights: optString(a, 'insights'),
    streamId: optString(a, 'streamId'),
    notes: optString(a, 'notes'),
  }
  await logDispatch({ type: 'session.create', session })
  return session
}

async function sessionsDelete(raw: unknown) {
  const id = requireString(asObj(raw), 'id')
  const existing = await db.sessions.get(id)
  if (!existing) throw new Error(`No session with id ${id}`)
  await logDispatch({ type: 'session.delete', session: existing })
  return { deleted: id }
}

// ---------------------------------------------------------------------------
// Streams
// ---------------------------------------------------------------------------

async function streamsListSettings() {
  const all = await db.streamSettings.toArray()
  return { count: all.length, streamSettings: all }
}

async function streamsSetEnabled(raw: unknown) {
  const a = asObj(raw)
  const id = requireString(a, 'id')
  if (typeof a.enabled !== 'boolean') throw new Error('enabled must be boolean')
  await setStreamEnabled(id, a.enabled)
  const result = await db.streamSettings.get(id)
  return result ?? { id, enabled: a.enabled }
}

// ---------------------------------------------------------------------------
// State summary
// ---------------------------------------------------------------------------

async function stateSummary() {
  const [parts, relationships, checkins, sessions, streamSettings] = await Promise.all([
    db.parts.toArray(),
    db.relationships.count(),
    db.checkins.toArray(),
    db.sessions.count(),
    db.streamSettings.toArray(),
  ])
  const byRole = Object.fromEntries(
    PART_ROLES.map((r) => [r.id, parts.filter((p) => p.role === r.id).length]),
  )
  const recentCheckins = [...checkins]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 10)
    .map((c) => ({
      id: c.id,
      timestamp: c.timestamp,
      selfEnergy: c.selfEnergy,
      activations: c.activations.length,
      trigger: c.trigger,
    }))
  const recentParts = [...parts]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 10)
    .map((p) => ({ id: p.id, name: p.name, role: p.role, updatedAt: p.updatedAt }))
  const enabledStreams = streamSettings.filter((s) => s.enabled).map((s) => s.id)
  return {
    source: 'browser-indexeddb',
    counts: {
      parts: parts.length,
      relationships,
      checkins: checkins.length,
      sessions,
    },
    partsByRole: byRole,
    enabledStreams,
    recentPartsUpdated: recentParts,
    recentCheckins,
  }
}

// ---------------------------------------------------------------------------
// Search / fetch (ChatGPT compatibility surface)
// ---------------------------------------------------------------------------

interface SearchDocument {
  id: string
  title: string
  url: string
  text: string
  metadata: Record<string, unknown>
}

function partDocument(part: Part): SearchDocument {
  const lines = [
    `Part: ${part.name}`,
    `Role: ${part.role}`,
    `Felt age: ${compact(part.feltAge)}`,
    `Description: ${compact(part.description)}`,
    `Emotions: ${compact(part.emotions)}`,
    `Beliefs: ${compact(part.beliefs)}`,
    `Body locations: ${compact(part.bodyLocations)}`,
    `Burdens: ${compact(part.burdens)}`,
    `Gifts: ${compact(part.gifts)}`,
    `Triggers: ${compact(part.triggers)}`,
    `Notes: ${compact(part.notes)}`,
  ].filter((line) => !line.endsWith(': '))
  return {
    id: `part:${part.id}`,
    title: `Part: ${part.name}`,
    url: documentUrl('parts', part.id),
    text: lines.join('\n'),
    metadata: {
      source: 'ifs-tracker',
      kind: 'part',
      role: part.role,
      updatedAt: new Date(part.updatedAt).toISOString(),
    },
  }
}

function checkinDocument(c: CheckIn, partNames: Map<string, string>): SearchDocument {
  const activationText = c.activations
    .map((a) => `${partNames.get(a.partId) ?? a.partId} intensity ${a.intensity}${a.blended ? ' blended' : ''}`)
    .join(', ')
  const titleDate = new Date(c.timestamp).toISOString()
  const lines = [
    `Check-in: ${titleDate}`,
    `Self energy: ${c.selfEnergy}`,
    `Self qualities present: ${compact(c.selfQualitiesPresent)}`,
    `Activations: ${activationText}`,
    `Trigger: ${compact(c.trigger)}`,
    `Context: ${compact(c.context)}`,
    `Body state: ${compact(c.bodyState)}`,
    `Notes: ${compact(c.notes)}`,
    `Stream: ${compact(c.streamId)}`,
    c.streamData ? `Stream data: ${JSON.stringify(c.streamData)}` : '',
  ].filter((line) => line && !line.endsWith(': '))
  return {
    id: `checkin:${c.id}`,
    title: `Check-in: ${titleDate}`,
    url: documentUrl('checkins', c.id),
    text: lines.join('\n'),
    metadata: { source: 'ifs-tracker', kind: 'checkin', timestamp: titleDate, selfEnergy: c.selfEnergy },
  }
}

function sessionDocument(s: Session, partNames: Map<string, string>): SearchDocument {
  const parts = s.partsInvolved.map((id) => partNames.get(id) ?? id).join(', ')
  const steps = s.steps6F
    ? Object.entries(s.steps6F).map(([k, v]) => `${k}: ${v}`).join('\n')
    : ''
  const titleDate = new Date(s.timestamp).toISOString()
  const title = s.title ? `Session: ${s.title}` : `Session: ${titleDate}`
  const lines = [
    title,
    `Timestamp: ${titleDate}`,
    `Duration minutes: ${compact(s.durationMinutes)}`,
    `Parts involved: ${parts}`,
    steps ? `6F steps:\n${steps}` : '',
    `Unburdening progress: ${compact(s.unburdeningProgress)}`,
    `Insights: ${compact(s.insights)}`,
    `Notes: ${compact(s.notes)}`,
    `Stream: ${compact(s.streamId)}`,
  ].filter((line) => line && !line.endsWith(': '))
  return {
    id: `session:${s.id}`,
    title,
    url: documentUrl('sessions', s.id),
    text: lines.join('\n'),
    metadata: { source: 'ifs-tracker', kind: 'session', timestamp: titleDate },
  }
}

function relationshipDocument(r: Relationship, partNames: Map<string, string>): SearchDocument {
  const from = partNames.get(r.fromPartId) ?? r.fromPartId
  const to = partNames.get(r.toPartId) ?? r.toPartId
  const title = `Relationship: ${from} ${r.type} ${to}`
  return {
    id: `relationship:${r.id}`,
    title,
    url: documentUrl('relationships', r.id),
    text: [
      title,
      `From part: ${from}`,
      `To part: ${to}`,
      `Type: ${r.type}`,
      `Note: ${compact(r.note)}`,
      `Created at: ${new Date(r.createdAt).toISOString()}`,
    ]
      .filter((line) => !line.endsWith(': '))
      .join('\n'),
    metadata: { source: 'ifs-tracker', kind: 'relationship', type: r.type },
  }
}

async function collectDocuments(): Promise<SearchDocument[]> {
  const [parts, relationships, checkins, sessions] = await Promise.all([
    db.parts.toArray(),
    db.relationships.toArray(),
    db.checkins.toArray(),
    db.sessions.toArray(),
  ])
  const partNames = new Map(parts.map((p) => [p.id, p.name]))
  return [
    ...parts.map(partDocument),
    ...relationships.map((r) => relationshipDocument(r, partNames)),
    ...checkins.map((c) => checkinDocument(c, partNames)),
    ...sessions.map((s) => sessionDocument(s, partNames)),
  ]
}

function scoreDocument(doc: SearchDocument, terms: string[]): number {
  const haystack = `${doc.title}\n${doc.text}\n${JSON.stringify(doc.metadata)}`.toLowerCase()
  return terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0)
}

async function stateSearch(raw: unknown) {
  const query = requireString(asObj(raw), 'query').trim().toLowerCase()
  if (!query) return { results: [] }
  const terms = query.split(/\s+/).filter(Boolean)
  const docs = await collectDocuments()
  const results = docs
    .map((doc) => ({ doc, score: scoreDocument(doc, terms) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title))
    .slice(0, 20)
    .map(({ doc }) => ({ id: doc.id, title: doc.title, url: doc.url }))
  return { results }
}

async function stateFetch(raw: unknown) {
  const id = requireString(asObj(raw), 'id')
  const doc = (await collectDocuments()).find((candidate) => candidate.id === id)
  if (!doc) throw new Error(`No search result with id ${id}`)
  return doc
}

// ---------------------------------------------------------------------------
// Registry + dispatcher
// ---------------------------------------------------------------------------

type Handler = (params: unknown) => Promise<unknown>

const handlers: Record<string, Handler> = {
  'parts.list': partsList,
  'parts.get': partsGet,
  'parts.create': partsCreate,
  'parts.update': partsUpdate,
  'parts.delete': partsDelete,

  'relationships.list': relationshipsList,
  'relationships.add': relationshipsAdd,
  'relationships.delete': relationshipsDelete,

  'checkins.list': checkinsList,
  'checkins.get': checkinsGet,
  'checkins.create': checkinsCreate,
  'checkins.delete': checkinsDeleteHandler,

  'sessions.list': sessionsList,
  'sessions.create': sessionsCreate,
  'sessions.delete': sessionsDelete,

  'streams.listSettings': streamsListSettings,
  'streams.setEnabled': streamsSetEnabled,

  'state.summary': stateSummary,
  'state.search': stateSearch,
  'state.fetch': stateFetch,
}

export async function dispatch(method: string, params: unknown): Promise<unknown> {
  const h = handlers[method]
  if (!h) {
    const err = new Error(`Unknown bridge method: ${method}`) as Error & { code?: number }
    err.code = -32601
    throw err
  }
  return h(params ?? {})
}
