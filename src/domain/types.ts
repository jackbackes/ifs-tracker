// IFS domain model.
// Grounded in Schwartz & Sweezy, "Internal Family Systems Therapy" 2e (2020),
// with extensions for evidence-supported streams (PTSD: Hodgdon et al. 2021;
// chronic pain: Shadick et al. 2013; IFIO: Herbine-Blank; Somatic IFS: McConnell).

export type PartRole =
  | 'manager'      // Proactive protector
  | 'firefighter'  // Reactive protector
  | 'exile'        // Wounded / burdened
  | 'self-like'    // Part that mimics Self
  | 'unknown'      // Not yet classified — patient-directed default

export const PART_ROLES: { id: PartRole; label: string; description: string; color: string }[] = [
  { id: 'manager', label: 'Manager', description: 'Proactively protects by controlling, planning, criticizing, or perfecting.', color: '#6366f1' },
  { id: 'firefighter', label: 'Firefighter', description: 'Reactively douses emotional pain via distraction, numbing, lashing out.', color: '#ef4444' },
  { id: 'exile', label: 'Exile', description: 'Holds wounds, shame, fear, or grief from the past.', color: '#a78bfa' },
  { id: 'self-like', label: 'Self-like part', description: 'Part that imitates Self-energy; helpful to notice but not the true Self.', color: '#10b981' },
  { id: 'unknown', label: 'Unknown', description: 'Not yet classified. Stay curious.', color: '#9ca3af' },
]

// The 8 Cs of Self-energy (Schwartz)
export type SelfQualityC =
  | 'curiosity'
  | 'calm'
  | 'clarity'
  | 'compassion'
  | 'confidence'
  | 'courage'
  | 'creativity'
  | 'connectedness'

export const SELF_8CS: { id: SelfQualityC; label: string }[] = [
  { id: 'curiosity', label: 'Curiosity' },
  { id: 'calm', label: 'Calm' },
  { id: 'clarity', label: 'Clarity' },
  { id: 'compassion', label: 'Compassion' },
  { id: 'confidence', label: 'Confidence' },
  { id: 'courage', label: 'Courage' },
  { id: 'creativity', label: 'Creativity' },
  { id: 'connectedness', label: 'Connectedness' },
]

// The 5 Ps
export type SelfQualityP = 'presence' | 'patience' | 'perspective' | 'persistence' | 'playfulness'

export const SELF_5PS: { id: SelfQualityP; label: string }[] = [
  { id: 'presence', label: 'Presence' },
  { id: 'patience', label: 'Patience' },
  { id: 'perspective', label: 'Perspective' },
  { id: 'persistence', label: 'Persistence' },
  { id: 'playfulness', label: 'Playfulness' },
]

export type RelationshipType =
  | 'protects'      // A protects B (typically protector → exile)
  | 'polarized'    // A and B in opposition
  | 'allied'       // A and B work together
  | 'blended'      // A tends to blend with B
  | 'related'      // generic

export const RELATIONSHIP_TYPES: { id: RelationshipType; label: string; directed: boolean }[] = [
  { id: 'protects', label: 'Protects', directed: true },
  { id: 'polarized', label: 'Polarized with', directed: false },
  { id: 'allied', label: 'Allied with', directed: false },
  { id: 'blended', label: 'Blends with', directed: true },
  { id: 'related', label: 'Related to', directed: false },
]

export interface Part {
  id: string
  name: string
  role: PartRole
  feltAge?: number            // The age this part feels (in years)
  description?: string         // How you see/feel/hear this part
  emotions: string[]           // Emotions it carries
  beliefs: string[]            // Beliefs / inner messages
  bodyLocations: string[]      // Where you feel it (chest, throat, ...)
  burdens: string[]            // Extreme beliefs/feelings it carries (esp. for exiles)
  gifts: string[]              // What it offers when in true role / unburdened
  triggers: string[]           // Common triggers
  color: string                // User-chosen color (hex)
  streamIds: string[]          // Which streams surfaced/relate to this part
  firstNoticedAt?: number      // epoch ms
  unburdenedAt?: number        // epoch ms — when patient reports unburdening
  createdAt: number
  updatedAt: number
  notes?: string
}

export interface Relationship {
  id: string
  fromPartId: string
  toPartId: string
  type: RelationshipType
  note?: string
  createdAt: number
}

export interface CheckIn {
  id: string
  timestamp: number
  // Which parts are activated right now
  activations: Array<{
    partId: string
    intensity: number          // 0-10
    blended: boolean           // Are you blended with this part?
  }>
  trigger?: string             // What seemed to trigger this activation
  context?: string             // Where, with whom, doing what
  selfEnergy: number           // 0-10 — how much Self-energy do you feel?
  selfQualitiesPresent: SelfQualityC[]
  bodyState?: string           // Brief somatic snapshot
  notes?: string
  streamId?: string            // Which stream lens this check-in is under
  streamData?: Record<string, unknown>  // Stream-specific responses
}

export interface Session {
  id: string
  timestamp: number
  durationMinutes?: number
  title?: string
  partsInvolved: string[]      // Part IDs
  steps6F?: Partial<Record<SixF, string>>  // Notes per Schwartz's 6F protocol
  unburdeningProgress?: string
  insights?: string
  streamId?: string
  notes?: string
}

// Schwartz's 6F protocol for working with protectors
export type SixF = 'find' | 'focus' | 'flesh-out' | 'feel-toward' | 'befriend' | 'fears'

export const SIX_F: { id: SixF; label: string; prompt: string }[] = [
  { id: 'find', label: 'Find', prompt: 'Where do you find this part in or around your body?' },
  { id: 'focus', label: 'Focus', prompt: 'Turn your attention toward it. Stay with what arises.' },
  { id: 'flesh-out', label: 'Flesh out', prompt: 'What does it look like / sound like / feel like? How old does it seem?' },
  { id: 'feel-toward', label: 'Feel toward', prompt: 'How do you feel toward this part right now? (If not curious/compassionate, that’s another part — ask it to step back.)' },
  { id: 'befriend', label: 'Befriend', prompt: 'Get to know it. What does it want you to understand? When did it take on this job?' },
  { id: 'fears', label: 'Fears', prompt: 'What does it fear would happen if it stopped doing its job?' },
]

export interface StreamSettings {
  id: string         // stream id
  enabled: boolean
  enabledAt?: number
}

export interface AppSettings {
  id: 'singleton'
  createdAt: number
  // Patient-directed reminders, opt-in defaults, etc.
  defaultCheckInPromptIds: string[]
}

// ---------------------------------------------------------------------------
// Message log — event-sourced changelog. Every write to the data plane goes
// through a typed message; the persisted log is authoritative, and the regular
// Dexie tables (parts, relationships, ...) are a materialized projection of it.
// ---------------------------------------------------------------------------

// JSON-safe snapshot of the projection. Carried by `seed` messages and stored
// inside Checkpoint rows.
export interface ProjectionSnapshot {
  parts: Part[]
  relationships: Relationship[]
  checkins: CheckIn[]
  sessions: Session[]
  streamSettings: StreamSettings[]
}

// In-memory shape used by the reducer / time-warp engine.
export interface ProjectionState {
  parts: Map<string, Part>
  relationships: Map<string, Relationship>
  checkins: Map<string, CheckIn>
  sessions: Map<string, Session>
  streamSettings: Map<string, StreamSettings>
}

// Delete messages carry the deleted entity (not just its id). The reducer only
// uses the id to apply, but the snapshot enables per-part filtering and lets
// summaries say *what* was deleted without needing to look anything up.
export type LogMessage =
  | { type: 'seed'; state: ProjectionSnapshot }
  | { type: 'part.create'; part: Part }
  | { type: 'part.update'; id: string; patch: Partial<Part> }
  | { type: 'part.delete'; part: Part }
  | { type: 'relationship.add'; rel: Relationship }
  | { type: 'relationship.delete'; rel: Relationship }
  | { type: 'checkin.create'; checkin: CheckIn }
  | { type: 'checkin.delete'; checkin: CheckIn }
  | { type: 'session.create'; session: Session }
  | { type: 'session.delete'; session: Session }
  | { type: 'stream.set-enabled'; id: string; enabled: boolean }

export interface LogEntry {
  seq: number              // monotonic, primary key
  timestamp: number
  message: LogMessage
  summary: string          // human-readable, computed at dispatch time
}

export interface Checkpoint {
  seq: number
  state: ProjectionSnapshot
}
