// Event-sourced message log. The single write path: dispatch(message) appends
// a typed entry and updates the materialized projection (parts, relationships,
// check-ins, sessions, stream settings) in one transaction. Time-warp reads
// replay the log up to a target seq, using checkpoints to bound replay cost.

import { useMemo, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import type {
  Part,
  Relationship,
  CheckIn,
  Session,
  StreamSettings,
  LogMessage,
  LogEntry,
  Checkpoint,
  ProjectionState,
  ProjectionSnapshot,
} from '@/domain/types'

// Checkpoint policy: snapshot at every check-in (natural punctuation point in
// IFS practice — a reflective pause). Fall back to a bounded interval so
// replay distance stays sane even if the user never checks in.
const CHECKPOINT_MAX_INTERVAL = 256

// ---------------------------------------------------------------------------
// State <-> snapshot
// ---------------------------------------------------------------------------

export function emptyState(): ProjectionState {
  return {
    parts: new Map(),
    relationships: new Map(),
    checkins: new Map(),
    sessions: new Map(),
    streamSettings: new Map(),
  }
}

export function snapshotToState(snap: ProjectionSnapshot): ProjectionState {
  return {
    parts: new Map(snap.parts.map((p) => [p.id, p])),
    relationships: new Map(snap.relationships.map((r) => [r.id, r])),
    checkins: new Map(snap.checkins.map((c) => [c.id, c])),
    sessions: new Map(snap.sessions.map((s) => [s.id, s])),
    streamSettings: new Map(snap.streamSettings.map((s) => [s.id, s])),
  }
}

export function stateToSnapshot(state: ProjectionState): ProjectionSnapshot {
  return {
    parts: Array.from(state.parts.values()),
    relationships: Array.from(state.relationships.values()),
    checkins: Array.from(state.checkins.values()),
    sessions: Array.from(state.sessions.values()),
    streamSettings: Array.from(state.streamSettings.values()),
  }
}

// ---------------------------------------------------------------------------
// Reducer — pure, in-place mutation of the passed state. Callers that need
// immutability are responsible for cloning beforehand (via snapshotToState).
// ---------------------------------------------------------------------------

export function applyEntry(state: ProjectionState, entry: LogEntry): void {
  const m = entry.message
  switch (m.type) {
    case 'seed': {
      const next = snapshotToState(m.state)
      state.parts = next.parts
      state.relationships = next.relationships
      state.checkins = next.checkins
      state.sessions = next.sessions
      state.streamSettings = next.streamSettings
      return
    }
    case 'part.create': {
      state.parts.set(m.part.id, m.part)
      return
    }
    case 'part.update': {
      const cur = state.parts.get(m.id)
      if (!cur) return
      state.parts.set(m.id, { ...cur, ...m.patch, updatedAt: entry.timestamp })
      return
    }
    case 'part.delete': {
      const id = m.part.id
      state.parts.delete(id)
      for (const [rid, r] of state.relationships) {
        if (r.fromPartId === id || r.toPartId === id) state.relationships.delete(rid)
      }
      for (const [cid, c] of state.checkins) {
        if (c.activations.some((a) => a.partId === id)) {
          state.checkins.set(cid, {
            ...c,
            activations: c.activations.filter((a) => a.partId !== id),
          })
        }
      }
      return
    }
    case 'relationship.add': {
      state.relationships.set(m.rel.id, m.rel)
      return
    }
    case 'relationship.delete': {
      state.relationships.delete(m.rel.id)
      return
    }
    case 'checkin.create': {
      state.checkins.set(m.checkin.id, m.checkin)
      return
    }
    case 'checkin.delete': {
      state.checkins.delete(m.checkin.id)
      return
    }
    case 'session.create': {
      state.sessions.set(m.session.id, m.session)
      return
    }
    case 'session.delete': {
      state.sessions.delete(m.session.id)
      return
    }
    case 'stream.set-enabled': {
      state.streamSettings.set(m.id, {
        id: m.id,
        enabled: m.enabled,
        enabledAt: entry.timestamp,
      })
      return
    }
  }
}

// ---------------------------------------------------------------------------
// Summaries — human-readable description of a message in context.
// ---------------------------------------------------------------------------

const FIELD_LABELS: Partial<Record<keyof Part, string>> = {
  name: 'name',
  role: 'role',
  feltAge: 'felt age',
  description: 'description',
  emotions: 'emotions',
  beliefs: 'beliefs',
  bodyLocations: 'body locations',
  burdens: 'burdens',
  gifts: 'gifts',
  triggers: 'triggers',
  color: 'color',
  streamIds: 'streams',
  firstNoticedAt: 'first-noticed date',
  unburdenedAt: 'unburdened date',
  notes: 'notes',
}

function diffArray(prev: string[] | undefined, next: string[] | undefined): { added: string[]; removed: string[] } {
  const p = new Set(prev ?? [])
  const n = new Set(next ?? [])
  const added: string[] = []
  const removed: string[] = []
  for (const x of n) if (!p.has(x)) added.push(x)
  for (const x of p) if (!n.has(x)) removed.push(x)
  return { added, removed }
}

function describePartUpdate(prev: Part, patch: Partial<Part>): string {
  const bits: string[] = []
  for (const k of Object.keys(patch) as (keyof Part)[]) {
    if (k === 'updatedAt') continue
    const before = prev[k]
    const after = patch[k]
    if (Array.isArray(before) || Array.isArray(after)) {
      const { added, removed } = diffArray(before as string[], after as string[])
      const label = FIELD_LABELS[k] ?? k
      if (added.length) bits.push(`added ${label} ${added.map((x) => `'${x}'`).join(', ')}`)
      if (removed.length) bits.push(`removed ${label} ${removed.map((x) => `'${x}'`).join(', ')}`)
    } else if (before !== after) {
      const label = FIELD_LABELS[k] ?? k
      if (before === undefined || before === null || before === '') {
        bits.push(`set ${label} '${after}'`)
      } else if (after === undefined || after === null || after === '') {
        bits.push(`cleared ${label}`)
      } else {
        bits.push(`${label} ${String(before)} → ${String(after)}`)
      }
    }
  }
  return bits.length ? bits.join('; ') : 'no visible change'
}

export function summarize(message: LogMessage, before: ProjectionState): string {
  switch (message.type) {
    case 'seed': {
      const s = message.state
      return `Seeded — ${s.parts.length} part${s.parts.length === 1 ? '' : 's'}, ${s.relationships.length} relationship${s.relationships.length === 1 ? '' : 's'}, ${s.checkins.length} check-in${s.checkins.length === 1 ? '' : 's'}`
    }
    case 'part.create':
      return `Created part '${message.part.name}'`
    case 'part.update': {
      const prev = before.parts.get(message.id)
      const name = prev?.name ?? '(unknown part)'
      return prev ? `${name}: ${describePartUpdate(prev, message.patch)}` : `Updated ${name}`
    }
    case 'part.delete':
      return `Deleted part '${message.part.name}'`
    case 'relationship.add': {
      const from = before.parts.get(message.rel.fromPartId)?.name ?? 'unknown'
      const to = before.parts.get(message.rel.toPartId)?.name ?? 'unknown'
      return `Linked ${from} ${message.rel.type} ${to}`
    }
    case 'relationship.delete': {
      const from = before.parts.get(message.rel.fromPartId)?.name ?? 'unknown'
      const to = before.parts.get(message.rel.toPartId)?.name ?? 'unknown'
      return `Removed link: ${from} ${message.rel.type} ${to}`
    }
    case 'checkin.create':
      return `Check-in: ${message.checkin.activations.length} part${message.checkin.activations.length === 1 ? '' : 's'} active, Self ${message.checkin.selfEnergy}/10`
    case 'checkin.delete':
      return `Deleted check-in`
    case 'session.create':
      return `Session${message.session.title ? `: ${message.session.title}` : ''}`
    case 'session.delete':
      return `Deleted session`
    case 'stream.set-enabled':
      return `Stream '${message.id}': ${message.enabled ? 'enabled' : 'disabled'}`
  }
}

// ---------------------------------------------------------------------------
// Dispatch — the only write path.
// ---------------------------------------------------------------------------

async function loadCurrentState(): Promise<ProjectionState> {
  const [parts, relationships, checkins, sessions, streamSettings] = await Promise.all([
    db.parts.toArray(),
    db.relationships.toArray(),
    db.checkins.toArray(),
    db.sessions.toArray(),
    db.streamSettings.toArray(),
  ])
  return snapshotToState({ parts, relationships, checkins, sessions, streamSettings })
}

// Apply a message's effect to the materialized projection tables. Mirrors the
// reducer's semantics but operates on Dexie. Runs inside the dispatch tx.
async function applyEntryToTables(entry: LogEntry): Promise<void> {
  const m = entry.message
  switch (m.type) {
    case 'seed': {
      await db.parts.clear()
      await db.relationships.clear()
      await db.checkins.clear()
      await db.sessions.clear()
      await db.streamSettings.clear()
      if (m.state.parts.length) await db.parts.bulkPut(m.state.parts)
      if (m.state.relationships.length) await db.relationships.bulkPut(m.state.relationships)
      if (m.state.checkins.length) await db.checkins.bulkPut(m.state.checkins)
      if (m.state.sessions.length) await db.sessions.bulkPut(m.state.sessions)
      if (m.state.streamSettings.length) await db.streamSettings.bulkPut(m.state.streamSettings)
      return
    }
    case 'part.create': {
      await db.parts.put(m.part)
      return
    }
    case 'part.update': {
      const cur = await db.parts.get(m.id)
      if (!cur) return
      await db.parts.put({ ...cur, ...m.patch, updatedAt: entry.timestamp })
      return
    }
    case 'part.delete': {
      const id = m.part.id
      await db.parts.delete(id)
      const rels = await db.relationships
        .filter((r) => r.fromPartId === id || r.toPartId === id)
        .toArray()
      if (rels.length) await db.relationships.bulkDelete(rels.map((r) => r.id))
      const cks = await db.checkins.toArray()
      for (const c of cks) {
        if (c.activations.some((a) => a.partId === id)) {
          await db.checkins.put({
            ...c,
            activations: c.activations.filter((a) => a.partId !== id),
          })
        }
      }
      return
    }
    case 'relationship.add': {
      await db.relationships.put(m.rel)
      return
    }
    case 'relationship.delete': {
      await db.relationships.delete(m.rel.id)
      return
    }
    case 'checkin.create': {
      await db.checkins.put(m.checkin)
      return
    }
    case 'checkin.delete': {
      await db.checkins.delete(m.checkin.id)
      return
    }
    case 'session.create': {
      await db.sessions.put(m.session)
      return
    }
    case 'session.delete': {
      await db.sessions.delete(m.session.id)
      return
    }
    case 'stream.set-enabled': {
      await db.streamSettings.put({
        id: m.id,
        enabled: m.enabled,
        enabledAt: entry.timestamp,
      })
      return
    }
  }
}

async function maybeCheckpoint(entry: LogEntry): Promise<void> {
  const lastCheckpoint = await db.checkpoints.orderBy('seq').reverse().limit(1).first()
  const lastCpSeq = lastCheckpoint?.seq ?? 0
  const sinceCheckpoint = entry.seq - lastCpSeq
  if (sinceCheckpoint <= 0) return

  const isCheckin = entry.message.type === 'checkin.create'
  const interpolatedTooFar = sinceCheckpoint >= CHECKPOINT_MAX_INTERVAL
  if (!isCheckin && !interpolatedTooFar) return

  const state = await loadCurrentState()
  await db.checkpoints.put({ seq: entry.seq, state: stateToSnapshot(state) })
}

export async function dispatch(message: LogMessage): Promise<LogEntry> {
  return db.transaction(
    'rw',
    [
      db.messageLog,
      db.checkpoints,
      db.parts,
      db.relationships,
      db.checkins,
      db.sessions,
      db.streamSettings,
    ],
    async () => {
      const prev = await db.messageLog.orderBy('seq').reverse().limit(1).first()
      const seq = (prev?.seq ?? 0) + 1
      const timestamp = Date.now()
      const stateBefore = await loadCurrentState()
      const summary = summarize(message, stateBefore)
      const entry: LogEntry = { seq, timestamp, message, summary }
      await db.messageLog.add(entry)
      await applyEntryToTables(entry)
      await maybeCheckpoint(entry)
      return entry
    },
  )
}

// ---------------------------------------------------------------------------
// Time-warp queries
// ---------------------------------------------------------------------------

export async function materializeAt(targetSeq: number): Promise<ProjectionState> {
  if (targetSeq <= 0) return emptyState()
  const cp = await db.checkpoints
    .where('seq')
    .belowOrEqual(targetSeq)
    .reverse()
    .limit(1)
    .first()
  const baseSeq = cp?.seq ?? 0
  const baseState = cp ? snapshotToState(cp.state) : emptyState()
  if (baseSeq === targetSeq) return baseState
  const entries = await db.messageLog
    .where('seq')
    .between(baseSeq + 1, targetSeq, true, true)
    .sortBy('seq')
  for (const e of entries) applyEntry(baseState, e)
  return baseState
}

// Debug helper — rebuild every projection table from scratch by replaying the
// full log. Surfaces any reducer drift. Returns the projection it built.
export async function replayAll(): Promise<ProjectionState> {
  const log = await db.messageLog.orderBy('seq').toArray()
  const state = emptyState()
  for (const e of log) applyEntry(state, e)
  const snap = stateToSnapshot(state)
  await db.transaction(
    'rw',
    [db.parts, db.relationships, db.checkins, db.sessions, db.streamSettings],
    async () => {
      await db.parts.clear()
      await db.relationships.clear()
      await db.checkins.clear()
      await db.sessions.clear()
      await db.streamSettings.clear()
      if (snap.parts.length) await db.parts.bulkPut(snap.parts)
      if (snap.relationships.length) await db.relationships.bulkPut(snap.relationships)
      if (snap.checkins.length) await db.checkins.bulkPut(snap.checkins)
      if (snap.sessions.length) await db.sessions.bulkPut(snap.sessions)
      if (snap.streamSettings.length) await db.streamSettings.bulkPut(snap.streamSettings)
    },
  )
  return state
}

// ---------------------------------------------------------------------------
// React hooks
// ---------------------------------------------------------------------------

export function useMessageLog(): LogEntry[] {
  return useLiveQuery(() => db.messageLog.orderBy('seq').toArray(), [], []) ?? []
}

export function useCheckpoints(): Checkpoint[] {
  return useLiveQuery(() => db.checkpoints.orderBy('seq').toArray(), [], []) ?? []
}

export interface ClusterView {
  parts: Part[]
  relationships: Relationship[]
  checkins: CheckIn[]
  sessions: Session[]
  streamSettings: StreamSettings[]
}

// Returns the projection state at the requested seq. Maintains a rolling
// cursor across renders so consecutive ± 1 scrubs are O(1).
//
// seq === null means "head" — render the latest. Returns an empty view if the
// log is empty.
export function useClusterAtSeq(seq: number | null): ClusterView {
  const log = useMessageLog()
  const checkpoints = useCheckpoints()
  const cursorRef = useRef<{ state: ProjectionState; seq: number } | null>(null)

  const headSeq = log.length > 0 ? log[log.length - 1].seq : 0
  const target = seq === null ? headSeq : Math.max(0, Math.min(seq, headSeq))

  // Reseat cursor if missing or beyond target (can't apply messages backward).
  if (!cursorRef.current || cursorRef.current.seq > target) {
    const cp = lastCheckpointAtOrBefore(checkpoints, target)
    const baseSeq = cp?.seq ?? 0
    const baseState = cp ? snapshotToState(cp.state) : emptyState()
    cursorRef.current = { state: baseState, seq: baseSeq }
  }

  // Apply entries forward to reach the target.
  const cursor = cursorRef.current
  if (cursor.seq < target) {
    for (const entry of log) {
      if (entry.seq <= cursor.seq) continue
      if (entry.seq > target) break
      applyEntry(cursor.state, entry)
      cursor.seq = entry.seq
    }
  }

  // Memoize output arrays so identical seq returns a stable reference.
  return useMemo<ClusterView>(
    () => ({
      parts: Array.from(cursor.state.parts.values()),
      relationships: Array.from(cursor.state.relationships.values()),
      checkins: Array.from(cursor.state.checkins.values()),
      sessions: Array.from(cursor.state.sessions.values()),
      streamSettings: Array.from(cursor.state.streamSettings.values()),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [target, log.length, checkpoints.length],
  )
}

function lastCheckpointAtOrBefore(checkpoints: Checkpoint[], seq: number): Checkpoint | undefined {
  let best: Checkpoint | undefined
  for (const c of checkpoints) {
    if (c.seq <= seq) best = c
    else break
  }
  return best
}

export function usePartAtSeq(partId: string | null | undefined, seq: number | null): Part | undefined {
  const cluster = useClusterAtSeq(seq)
  return useMemo(
    () => (partId ? cluster.parts.find((p) => p.id === partId) : undefined),
    [partId, cluster.parts],
  )
}

// Filter the log to messages that involve a specific part.
export function usePartLog(partId: string | null | undefined): LogEntry[] {
  const log = useMessageLog()
  return useMemo(
    () => (partId ? log.filter((e) => entryInvolvesPart(e, partId)) : []),
    [log, partId],
  )
}

function entryInvolvesPart(entry: LogEntry, partId: string): boolean {
  const m = entry.message
  switch (m.type) {
    case 'seed':
      return m.state.parts.some((p) => p.id === partId)
    case 'part.create':
      return m.part.id === partId
    case 'part.update':
      return m.id === partId
    case 'part.delete':
      return m.part.id === partId
    case 'relationship.add':
      return m.rel.fromPartId === partId || m.rel.toPartId === partId
    case 'relationship.delete':
      return m.rel.fromPartId === partId || m.rel.toPartId === partId
    default:
      return false
  }
}
