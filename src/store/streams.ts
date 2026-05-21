import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import { dispatch } from '@/store/messageLog'
import { ALL_STREAMS, getStream } from '@/streams/registry'
import type { Stream } from '@/streams/types'

const DEFAULT_ENABLED = new Set(['core'])

export function useEnabledStreams(): Stream[] {
  const settings = useLiveQuery(() => db.streamSettings.toArray(), [], [])
  const map = new Map((settings ?? []).map((s) => [s.id, s.enabled]))
  return ALL_STREAMS.filter((s) => {
    if (map.has(s.id)) return map.get(s.id) === true
    return DEFAULT_ENABLED.has(s.id)
  })
}

export function useStreamEnabledMap(): Record<string, boolean> {
  const settings = useLiveQuery(() => db.streamSettings.toArray(), [], [])
  const map = new Map((settings ?? []).map((s) => [s.id, s.enabled]))
  return Object.fromEntries(
    ALL_STREAMS.map((s) => [s.id, map.has(s.id) ? map.get(s.id)! : DEFAULT_ENABLED.has(s.id)]),
  )
}

export async function setStreamEnabled(id: string, enabled: boolean) {
  await dispatch({ type: 'stream.set-enabled', id, enabled })
}

export { getStream, ALL_STREAMS }
