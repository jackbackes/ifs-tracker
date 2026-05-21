import Dexie, { type Table } from 'dexie'
import type {
  Part,
  Relationship,
  CheckIn,
  Session,
  StreamSettings,
  AppSettings,
  LogEntry,
  Checkpoint,
  ProjectionSnapshot,
} from '@/domain/types'

export class IFSDatabase extends Dexie {
  parts!: Table<Part, string>
  relationships!: Table<Relationship, string>
  checkins!: Table<CheckIn, string>
  sessions!: Table<Session, string>
  streamSettings!: Table<StreamSettings, string>
  appSettings!: Table<AppSettings, string>
  messageLog!: Table<LogEntry, number>
  checkpoints!: Table<Checkpoint, number>

  constructor() {
    super('ifs-tracker')

    this.version(1).stores({
      parts: 'id, name, role, updatedAt, createdAt, *streamIds',
      relationships: 'id, fromPartId, toPartId, type',
      checkins: 'id, timestamp, streamId',
      sessions: 'id, timestamp, streamId',
      streamSettings: 'id, enabled',
      appSettings: 'id',
    })

    this.version(2)
      .stores({
        parts: 'id, name, role, updatedAt, createdAt, *streamIds',
        relationships: 'id, fromPartId, toPartId, type',
        checkins: 'id, timestamp, streamId',
        sessions: 'id, timestamp, streamId',
        streamSettings: 'id, enabled',
        appSettings: 'id',
        messageLog: 'seq, timestamp',
        checkpoints: 'seq',
      })
      .upgrade(async (tx) => {
        // Seed the new log + checkpoint from existing data so the changelog
        // has a valid starting point for existing users. Fresh installs hit
        // this path with empty tables — we skip seeding then.
        const [parts, relationships, checkins, sessions, streamSettings] = await Promise.all([
          tx.table<Part>('parts').toArray(),
          tx.table<Relationship>('relationships').toArray(),
          tx.table<CheckIn>('checkins').toArray(),
          tx.table<Session>('sessions').toArray(),
          tx.table<StreamSettings>('streamSettings').toArray(),
        ])
        const hasData =
          parts.length ||
          relationships.length ||
          checkins.length ||
          sessions.length ||
          streamSettings.length
        if (!hasData) return

        const snapshot: ProjectionSnapshot = {
          parts,
          relationships,
          checkins,
          sessions,
          streamSettings,
        }
        const entry: LogEntry = {
          seq: 1,
          timestamp: Date.now(),
          message: { type: 'seed', state: snapshot },
          summary: `Seeded from existing data — ${parts.length} part${parts.length === 1 ? '' : 's'}, ${relationships.length} relationship${relationships.length === 1 ? '' : 's'}, ${checkins.length} check-in${checkins.length === 1 ? '' : 's'}`,
        }
        await tx.table('messageLog').add(entry)
        await tx.table('checkpoints').add({ seq: 1, state: snapshot } satisfies Checkpoint)
      })
  }
}

export const db = new IFSDatabase()
