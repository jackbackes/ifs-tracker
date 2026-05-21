import { useEffect, useRef, useState } from 'react'
import { Download, Upload, AlertTriangle } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import Modal from '@/components/Modal'
import ConfirmDialog from '@/components/ConfirmDialog'
import { db } from '@/db/schema'
import { downloadBlob } from '@/lib/browser'
import { dispatch, replayAll } from '@/store/messageLog'
import { useBridgeStore, type BridgeStatus } from '@/sync/bridgeStore'
import type {
  Part,
  Relationship,
  CheckIn,
  Session,
  StreamSettings,
  LogEntry,
  Checkpoint,
  ProjectionSnapshot,
} from '@/domain/types'

type ExportData = {
  app: 'ifs-tracker'
  version: 1 | 2
  exportedAt: number
  parts: unknown[]
  relationships: unknown[]
  checkins: unknown[]
  sessions: unknown[]
  streamSettings: unknown[]
  // v2 fields — the persisted log + checkpoints are the source of truth.
  // The projection tables above are still exported for human-readability and
  // for backward-compatible (v1) consumers.
  messageLog?: LogEntry[]
  checkpoints?: Checkpoint[]
}

async function exportAll(): Promise<ExportData> {
  return {
    app: 'ifs-tracker',
    version: 2,
    exportedAt: Date.now(),
    parts: await db.parts.toArray(),
    relationships: await db.relationships.toArray(),
    checkins: await db.checkins.toArray(),
    sessions: await db.sessions.toArray(),
    streamSettings: await db.streamSettings.toArray(),
    messageLog: await db.messageLog.orderBy('seq').toArray(),
    checkpoints: await db.checkpoints.orderBy('seq').toArray(),
  }
}

async function importAll(data: ExportData, mode: 'merge' | 'replace') {
  const v = data.version
  const hasLog = v >= 2 && Array.isArray(data.messageLog) && data.messageLog.length > 0

  if (mode === 'replace') {
    await db.transaction(
      'rw',
      [
        db.parts,
        db.relationships,
        db.checkins,
        db.sessions,
        db.streamSettings,
        db.messageLog,
        db.checkpoints,
      ],
      async () => {
        await db.parts.clear()
        await db.relationships.clear()
        await db.checkins.clear()
        await db.sessions.clear()
        await db.streamSettings.clear()
        await db.messageLog.clear()
        await db.checkpoints.clear()
        if (hasLog) {
          await db.messageLog.bulkPut(data.messageLog as LogEntry[])
          if (Array.isArray(data.checkpoints) && data.checkpoints.length) {
            await db.checkpoints.bulkPut(data.checkpoints as Checkpoint[])
          }
        }
      },
    )
    if (hasLog) {
      // Rebuild projection by replaying the imported log — this is also a free
      // correctness check that log + projection agree.
      await replayAll()
    } else {
      // v1 file (no log): turn the imported projection into a single seed entry.
      const snapshot: ProjectionSnapshot = {
        parts: (data.parts ?? []) as Part[],
        relationships: (data.relationships ?? []) as Relationship[],
        checkins: (data.checkins ?? []) as CheckIn[],
        sessions: (data.sessions ?? []) as Session[],
        streamSettings: (data.streamSettings ?? []) as StreamSettings[],
      }
      await dispatch({ type: 'seed', state: snapshot })
    }
    return
  }

  // Merge mode: dispatch one message per imported entity. This appends the
  // merge into the local log and keeps log + projection in sync.
  const parts = (data.parts ?? []) as Part[]
  const rels = (data.relationships ?? []) as Relationship[]
  const checkins = (data.checkins ?? []) as CheckIn[]
  const sessions = (data.sessions ?? []) as Session[]
  const streamSettings = (data.streamSettings ?? []) as StreamSettings[]

  for (const p of parts) {
    const existing = await db.parts.get(p.id)
    if (existing) {
      const { id, ...patch } = p
      await dispatch({ type: 'part.update', id, patch })
    } else {
      await dispatch({ type: 'part.create', part: p })
    }
  }
  for (const r of rels) {
    const existing = await db.relationships.get(r.id)
    if (!existing) await dispatch({ type: 'relationship.add', rel: r })
  }
  for (const c of checkins) {
    await dispatch({ type: 'checkin.create', checkin: c })
  }
  for (const s of sessions) {
    const existing = await db.sessions.get(s.id)
    if (!existing) await dispatch({ type: 'session.create', session: s })
  }
  for (const s of streamSettings) {
    await dispatch({ type: 'stream.set-enabled', id: s.id, enabled: s.enabled })
  }
}

export default function SettingsPage() {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [confirmErase, setConfirmErase] = useState<0 | 1 | 2>(0)

  useEffect(() => {
    if (!status) return
    const t = setTimeout(() => setStatus(null), 3000)
    return () => clearTimeout(t)
  }, [status])

  const handleExport = async () => {
    const data = await exportAll()
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    downloadBlob(blob, `ifs-tracker-${new Date().toISOString().slice(0, 10)}.json`)
    setStatus('Exported.')
  }

  const handleImport = async (mode: 'merge' | 'replace') => {
    const file = pendingFile
    setPendingFile(null)
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text)
      if (data?.app !== 'ifs-tracker') {
        setStatus('Not an IFS Tracker export file.')
        return
      }
      await importAll(data, mode)
      setStatus(`Imported (${mode}).`)
    } catch (e) {
      setStatus(`Import failed: ${(e as Error).message}`)
    }
  }

  const handleClear = async () => {
    await db.transaction(
      'rw',
      [
        db.parts,
        db.relationships,
        db.checkins,
        db.sessions,
        db.streamSettings,
        db.messageLog,
        db.checkpoints,
      ],
      async () => {
        await db.parts.clear()
        await db.relationships.clear()
        await db.checkins.clear()
        await db.sessions.clear()
        await db.streamSettings.clear()
        await db.messageLog.clear()
        await db.checkpoints.clear()
      },
    )
    setConfirmErase(0)
    setStatus('All data cleared.')
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <PageHeader
        title="Settings"
        subtitle="Your data lives only in this browser. Export regularly if you care about it."
      />

      <section className="card p-5 mb-4">
        <h2 className="font-medium mb-1">Data export</h2>
        <p className="text-sm text-stone-600 mb-3">
          Download everything — parts, relationships, check-ins, sessions, stream settings — as a single JSON file.
        </p>
        <button onClick={handleExport} className="btn-primary"><Download size={14}/> Export JSON</button>
      </section>

      <section className="card p-5 mb-4">
        <h2 className="font-medium mb-1">Data import</h2>
        <p className="text-sm text-stone-600 mb-3">
          Restore from a previous export, or move data between devices/browsers.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) setPendingFile(f)
            if (fileRef.current) fileRef.current.value = ''
          }}
        />
        <button onClick={() => fileRef.current?.click()} className="btn-outline">
          <Upload size={14}/> Import JSON
        </button>
      </section>

      <BridgePanel />

      <section className="card p-5 mb-4 border-red-200 bg-red-50/30">
        <h2 className="font-medium mb-1 flex items-center gap-2 text-red-800">
          <AlertTriangle size={16}/> Danger zone
        </h2>
        <p className="text-sm text-stone-600 mb-3">
          Erase everything stored on this device. Export first if you want a backup.
        </p>
        <button
          onClick={() => setConfirmErase(1)}
          className="btn border border-red-300 text-red-700 hover:bg-red-100"
        >
          Erase all data
        </button>
      </section>

      <section className="card p-5">
        <h2 className="font-medium mb-1">About</h2>
        <p className="text-sm text-stone-600">
          A personal IFS reflection tool. Domain model grounded in Schwartz &amp; Sweezy (2020); evidence-bearing streams cite their source studies on the Streams page. This app does not diagnose, treat, or replace clinical care.
        </p>
      </section>

      <Modal
        open={pendingFile !== null}
        onClose={() => setPendingFile(null)}
        title="Import data"
      >
        <p className="text-sm text-stone-700 mb-5">
          How should <span className="font-medium">{pendingFile?.name}</span> be applied?
        </p>
        <div className="space-y-2">
          <button
            onClick={() => handleImport('merge')}
            className="w-full text-left p-3 rounded border border-stone-200 hover:border-stone-400 hover:bg-stone-50"
          >
            <div className="font-medium text-sm">Merge</div>
            <div className="text-xs text-stone-500 mt-0.5">Add to what's already here. Same IDs are updated; new IDs are inserted.</div>
          </button>
          <button
            onClick={() => handleImport('replace')}
            className="w-full text-left p-3 rounded border border-red-200 hover:border-red-400 hover:bg-red-50"
          >
            <div className="font-medium text-sm text-red-700">Replace</div>
            <div className="text-xs text-stone-500 mt-0.5">Erase current data first, then import. Cannot be undone.</div>
          </button>
        </div>
        <div className="flex justify-end mt-5">
          <button onClick={() => setPendingFile(null)} className="btn-ghost">Cancel</button>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmErase === 1}
        title="Erase all data?"
        message="Every part, relationship, check-in, and session stored on this device will be deleted. This cannot be undone — export first if you want a backup."
        confirmLabel="Continue"
        destructive
        onConfirm={() => setConfirmErase(2)}
        onCancel={() => setConfirmErase(0)}
      />
      <ConfirmDialog
        open={confirmErase === 2}
        title="Really erase everything?"
        message="Last chance. After this, all your IFS Tracker data on this device is gone."
        confirmLabel="Yes, erase"
        destructive
        onConfirm={handleClear}
        onCancel={() => setConfirmErase(0)}
      />

      {status && (
        <div className="fixed bottom-4 right-4 bg-stone-900 text-white text-sm px-3 py-2 rounded shadow-lg">
          {status}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Claude bridge panel
// ---------------------------------------------------------------------------

function statusDotClass(s: BridgeStatus): string {
  switch (s) {
    case 'connected':
      return 'bg-emerald-500'
    case 'connecting':
      return 'bg-amber-500'
    case 'error':
      return 'bg-red-500'
    case 'disabled':
    default:
      return 'bg-stone-400'
  }
}

function statusLabel(s: BridgeStatus): string {
  switch (s) {
    case 'connected':
      return 'Connected'
    case 'connecting':
      return 'Connecting…'
    case 'error':
      return 'Error'
    case 'disabled':
    default:
      return 'Disabled'
  }
}

function BridgePanel() {
  const status = useBridgeStore((s) => s.status)
  const isActive = useBridgeStore((s) => s.isActive)
  const lastError = useBridgeStore((s) => s.lastError)
  const enabled = useBridgeStore((s) => s.enabled)
  const url = useBridgeStore((s) => s.url)
  const setConfig = useBridgeStore((s) => s.setConfig)

  return (
    <section className="card p-5 mb-4">
      <h2 className="font-medium mb-1 flex items-center gap-2">
        <span className={`inline-block w-2 h-2 rounded-full ${statusDotClass(status)}`} aria-hidden />
        Claude bridge
        <span className="text-xs font-normal text-stone-500">{statusLabel(status)}</span>
      </h2>
      <p className="text-sm text-stone-600 mb-3">
        Let the IFS Tracker MCP server read and write your data through this browser tab. Your data still
        lives only here — the server just relays Claude's requests. Disable any time to revoke access.
      </p>

      <label className="flex items-center gap-2 mb-3 cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setConfig({ enabled: e.target.checked })}
        />
        <span className="text-sm">Enable bridge</span>
      </label>

      {status === 'connected' && (
        <p className="text-xs text-stone-600 mb-3">
          {isActive ? 'Active in this tab — Claude\'s calls land here.' : 'Connected — active in another tab.'}
        </p>
      )}

      <div className="grid grid-cols-1 gap-3">
        <label className="text-sm">
          <span className="text-stone-700">WebSocket URL</span>
          <input
            className="mt-1 w-full px-2 py-1 border border-stone-300 rounded text-sm font-mono"
            value={url}
            onChange={(e) => setConfig({ url: e.target.value })}
            spellCheck={false}
          />
        </label>
      </div>

      {lastError && (
        <p className="text-xs text-red-700 mt-3">{lastError}</p>
      )}
    </section>
  )
}
