import { v4 as uuid } from 'uuid'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/schema'
import { dispatch } from '@/store/messageLog'
import type { Part, Relationship, RelationshipType } from '@/domain/types'

const DEFAULT_COLORS = ['#6366f1', '#ef4444', '#a78bfa', '#10b981', '#f59e0b', '#06b6d4', '#ec4899', '#84cc16']

export function newPart(overrides: Partial<Part> = {}): Part {
  const now = Date.now()
  return {
    id: uuid(),
    name: overrides.name ?? 'Unnamed part',
    role: overrides.role ?? 'unknown',
    description: overrides.description,
    emotions: overrides.emotions ?? [],
    beliefs: overrides.beliefs ?? [],
    bodyLocations: overrides.bodyLocations ?? [],
    burdens: overrides.burdens ?? [],
    gifts: overrides.gifts ?? [],
    triggers: overrides.triggers ?? [],
    color: overrides.color ?? DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)],
    streamIds: overrides.streamIds ?? [],
    feltAge: overrides.feltAge,
    firstNoticedAt: overrides.firstNoticedAt ?? now,
    createdAt: now,
    updatedAt: now,
    notes: overrides.notes,
  }
}

export function useParts(): Part[] {
  return useLiveQuery(() => db.parts.orderBy('updatedAt').reverse().toArray(), [], []) ?? []
}

export function usePart(id: string | undefined): Part | undefined {
  return useLiveQuery(() => (id ? db.parts.get(id) : undefined), [id])
}

export function useRelationships(): Relationship[] {
  return useLiveQuery(() => db.relationships.toArray(), [], []) ?? []
}

// Mutations — all route through the message log.

export async function savePart(part: Part) {
  const existing = await db.parts.get(part.id)
  if (existing) {
    const { id, ...patch } = part
    await dispatch({ type: 'part.update', id, patch })
  } else {
    await dispatch({ type: 'part.create', part })
  }
}

export async function deletePart(id: string) {
  const existing = await db.parts.get(id)
  if (!existing) return
  await dispatch({ type: 'part.delete', part: existing })
}

export async function addRelationship(
  fromPartId: string,
  toPartId: string,
  type: RelationshipType,
  note?: string,
): Promise<Relationship> {
  const rel: Relationship = {
    id: uuid(),
    fromPartId,
    toPartId,
    type,
    note,
    createdAt: Date.now(),
  }
  await dispatch({ type: 'relationship.add', rel })
  return rel
}

export async function deleteRelationship(id: string) {
  const existing = await db.relationships.get(id)
  if (!existing) return
  await dispatch({ type: 'relationship.delete', rel: existing })
}
