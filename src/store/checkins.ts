import { v4 as uuid } from 'uuid'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import { dispatch } from '@/store/messageLog'
import type { CheckIn } from '@/domain/types'

export function useCheckIn(id: string | undefined): CheckIn | undefined {
  return useLiveQuery(() => (id ? db.checkins.get(id) : undefined), [id])
}

export function useCheckIns(limit?: number): CheckIn[] {
  return useLiveQuery(
    () => {
      const q = db.checkins.orderBy('timestamp').reverse()
      return limit ? q.limit(limit).toArray() : q.toArray()
    },
    [limit],
    [],
  ) ?? []
}

export function useCheckInsForPart(partId: string | undefined): CheckIn[] {
  return useLiveQuery(
    () =>
      partId
        ? db.checkins
            .filter((c) => c.activations.some((a) => a.partId === partId))
            .toArray()
            .then((arr) => arr.sort((a, b) => b.timestamp - a.timestamp))
        : [],
    [partId],
    [],
  ) ?? []
}

export async function saveCheckIn(c: CheckIn) {
  // Check-ins are typically write-once; the reducer's set() is idempotent on
  // overwrite, so we log this as `checkin.create` either way.
  await dispatch({ type: 'checkin.create', checkin: c })
}

export function newCheckIn(overrides: Partial<CheckIn> = {}): CheckIn {
  return {
    id: uuid(),
    timestamp: Date.now(),
    activations: overrides.activations ?? [],
    trigger: overrides.trigger,
    context: overrides.context,
    selfEnergy: overrides.selfEnergy ?? 5,
    selfQualitiesPresent: overrides.selfQualitiesPresent ?? [],
    bodyState: overrides.bodyState,
    notes: overrides.notes,
    streamId: overrides.streamId,
    streamData: overrides.streamData,
  }
}

export async function deleteCheckIn(id: string) {
  const existing = await db.checkins.get(id)
  if (!existing) return
  await dispatch({ type: 'checkin.delete', checkin: existing })
}
