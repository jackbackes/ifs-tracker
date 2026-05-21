import type { PartRole } from '@/domain/types'

export interface PartTemplate {
  name: string
  role: PartRole
  description?: string
  emotions?: string[]
  beliefs?: string[]
  bodyLocations?: string[]
  color?: string
}

export type StreamPromptType = 'text' | 'scale' | 'multi' | 'boolean'

export interface StreamPrompt {
  id: string
  label: string
  type: StreamPromptType
  options?: string[]
  scale?: { min: number; max: number; minLabel?: string; maxLabel?: string }
  help?: string
}

export interface ResearchCitation {
  text: string
  doi?: string
  url?: string
  year?: number
}

export interface Stream {
  id: string
  name: string
  short: string
  description: string
  evidenceLevel: 'foundational' | 'rct' | 'pilot' | 'clinical-practice'
  citations: ResearchCitation[]
  partTemplates: PartTemplate[]
  // Prompts to add to a check-in when this stream is the active lens.
  checkInPrompts: StreamPrompt[]
  // Optional validated instruments user can opt into (purely self-report, no diagnosis).
  instruments?: StreamPrompt[]
  // Default suggested check-in cadence (informational).
  suggestedCadence?: 'daily' | 'weekly' | 'as-needed'
}
