import type { Stream } from './types'
import { coreStream } from './core'
import { ptsdStream } from './ptsd'
import { chronicPainStream } from './chronic-pain'
import { ifioStream } from './ifio'
import { somaticStream } from './somatic'

// Add new streams here. Each is independently toggleable in Settings.
export const ALL_STREAMS: Stream[] = [
  coreStream,
  ptsdStream,
  chronicPainStream,
  ifioStream,
  somaticStream,
]

export const STREAMS_BY_ID: Record<string, Stream> = Object.fromEntries(
  ALL_STREAMS.map((s) => [s.id, s]),
)

export function getStream(id: string | undefined | null): Stream | undefined {
  if (!id) return undefined
  return STREAMS_BY_ID[id]
}
