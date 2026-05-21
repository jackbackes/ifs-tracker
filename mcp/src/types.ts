// Mirrors src/domain/types.ts in the browser app.
// Kept local so the MCP package has no dependency on the React/Vite source tree.

export type PartRole = 'manager' | 'firefighter' | 'exile' | 'self-like' | 'unknown'

export const PART_ROLES: PartRole[] = ['manager', 'firefighter', 'exile', 'self-like', 'unknown']

export type SelfQualityC =
  | 'curiosity'
  | 'calm'
  | 'clarity'
  | 'compassion'
  | 'confidence'
  | 'courage'
  | 'creativity'
  | 'connectedness'

export const SELF_8CS: SelfQualityC[] = [
  'curiosity',
  'calm',
  'clarity',
  'compassion',
  'confidence',
  'courage',
  'creativity',
  'connectedness',
]

export type RelationshipType = 'protects' | 'polarized' | 'allied' | 'blended' | 'related'

export const RELATIONSHIP_TYPES: RelationshipType[] = [
  'protects',
  'polarized',
  'allied',
  'blended',
  'related',
]

export interface Part {
  id: string
  name: string
  role: PartRole
  feltAge?: number
  description?: string
  emotions: string[]
  beliefs: string[]
  bodyLocations: string[]
  burdens: string[]
  gifts: string[]
  triggers: string[]
  color: string
  streamIds: string[]
  firstNoticedAt?: number
  unburdenedAt?: number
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

export interface CheckInActivation {
  partId: string
  intensity: number
  blended: boolean
}

export interface CheckIn {
  id: string
  timestamp: number
  activations: CheckInActivation[]
  trigger?: string
  context?: string
  selfEnergy: number
  selfQualitiesPresent: SelfQualityC[]
  bodyState?: string
  notes?: string
  streamId?: string
  streamData?: Record<string, unknown>
}

export type SixF = 'find' | 'focus' | 'flesh-out' | 'feel-toward' | 'befriend' | 'fears'

export interface Session {
  id: string
  timestamp: number
  durationMinutes?: number
  title?: string
  partsInvolved: string[]
  steps6F?: Partial<Record<SixF, string>>
  unburdeningProgress?: string
  insights?: string
  streamId?: string
  notes?: string
}

export interface StreamSettings {
  id: string
  enabled: boolean
  enabledAt?: number
}

// Matches the app's export/import file shape exactly so the same JSON
// is interchangeable between the app (Settings → Export/Import) and this server.
export interface ExportData {
  app: 'ifs-tracker'
  version: 1
  exportedAt: number
  parts: Part[]
  relationships: Relationship[]
  checkins: CheckIn[]
  sessions: Session[]
  streamSettings: StreamSettings[]
}

export function emptyExport(): ExportData {
  return {
    app: 'ifs-tracker',
    version: 1,
    exportedAt: Date.now(),
    parts: [],
    relationships: [],
    checkins: [],
    sessions: [],
    streamSettings: [],
  }
}
