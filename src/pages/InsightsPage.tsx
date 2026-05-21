import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { format } from 'date-fns'
import PageHeader from '@/components/PageHeader'
import PartsCluster from '@/components/viz/PartsCluster'
import ActivationTimeline from '@/components/viz/ActivationTimeline'
import SelfEnergyChart from '@/components/viz/SelfEnergyChart'
import ConfirmDialog from '@/components/ConfirmDialog'
import TimeWarpScrubber from '@/components/TimeWarpScrubber'
import { useParts, useRelationships } from '@/store/parts'
import { useCheckIns, deleteCheckIn } from '@/store/checkins'
import { useEnabledStreams } from '@/store/streams'
import { useMessageLog, useClusterAtSeq } from '@/store/messageLog'
import { Trash2 } from 'lucide-react'

type Range = '7d' | '30d' | '90d' | 'all'
const RANGES: { id: Range; label: string; ms: number | null }[] = [
  { id: '7d', label: '7 days', ms: 7 * 86400_000 },
  { id: '30d', label: '30 days', ms: 30 * 86400_000 },
  { id: '90d', label: '90 days', ms: 90 * 86400_000 },
  { id: 'all', label: 'All time', ms: null },
]

export default function InsightsPage() {
  const navigate = useNavigate()
  const liveParts = useParts()
  const liveRels = useRelationships()
  const allCheckins = useCheckIns()
  const streams = useEnabledStreams()
  const log = useMessageLog()
  const [range, setRange] = useState<Range>('30d')
  const [streamFilter, setStreamFilter] = useState<string>('all')
  const [mode, setMode] = useState<'intensity' | 'count'>('intensity')
  const [deleteCheckInId, setDeleteCheckInId] = useState<string | null>(null)
  // null = at head; otherwise an index into log.
  const [clusterPosition, setClusterPosition] = useState<number | null>(null)
  const atHead = clusterPosition === null || clusterPosition === log.length - 1
  const effectiveSeq = atHead ? null : log[clusterPosition!].seq
  const warpedCluster = useClusterAtSeq(effectiveSeq)
  const clusterParts = atHead ? liveParts : warpedCluster.parts
  const clusterRels = atHead ? liveRels : warpedCluster.relationships

  const checkins = useMemo(() => {
    const cutoff = RANGES.find((r) => r.id === range)?.ms
    const cutoffTs = cutoff ? Date.now() - cutoff : 0
    return allCheckins.filter((c) => {
      if (cutoff && c.timestamp < cutoffTs) return false
      if (streamFilter !== 'all' && c.streamId !== streamFilter) return false
      return true
    })
  }, [allCheckins, range, streamFilter])

  const stats = useMemo(() => {
    const totalAct = checkins.reduce((acc, c) => acc + c.activations.length, 0)
    const avgSelf = checkins.length
      ? checkins.reduce((acc, c) => acc + c.selfEnergy, 0) / checkins.length
      : 0
    const blendedRate = totalAct
      ? checkins.reduce((acc, c) => acc + c.activations.filter((a) => a.blended).length, 0) / totalAct
      : 0
    return {
      checkInCount: checkins.length,
      totalAct,
      avgSelf,
      blendedRate,
    }
  }, [checkins])

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <PageHeader
        title="Insights"
        subtitle="The cluster shows your inner system. The timelines show how it moves."
      />

      <div className="flex items-center gap-2 mb-5 flex-wrap">
        {RANGES.map((r) => (
          <button
            key={r.id}
            onClick={() => setRange(r.id)}
            className={`chip ${range === r.id ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
          >
            {r.label}
          </button>
        ))}
        <div className="w-px h-5 bg-stone-200 mx-1" />
        <button
          onClick={() => setStreamFilter('all')}
          className={`chip ${streamFilter === 'all' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
        >
          All lenses
        </button>
        {streams.map((s) => (
          <button
            key={s.id}
            onClick={() => setStreamFilter(s.id)}
            className={`chip ${streamFilter === s.id ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
          >
            {s.short}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-4 gap-3 mb-6">
        <Stat label="Check-ins" value={stats.checkInCount} />
        <Stat label="Part activations" value={stats.totalAct} />
        <Stat label="Avg Self-energy" value={stats.avgSelf.toFixed(1)} suffix="/10" />
        <Stat label="Blended rate" value={`${Math.round(stats.blendedRate * 100)}%`} />
      </div>

      <TimeWarpScrubber
        length={log.length}
        position={clusterPosition ?? log.length - 1}
        onChange={(p) => setClusterPosition(p === log.length - 1 ? null : p)}
        labelAt={(i) => {
          const entry = log[i]
          if (!entry) return ''
          return `${format(entry.timestamp, 'PPp')} — ${entry.summary}`
        }}
        atEndLabel="Now"
        title="System history"
      />

      <section className="card p-5 mb-6">
        <h2 className="font-medium mb-3">Parts cluster</h2>
        {clusterParts.length === 0 ? (
          <div className="text-sm text-stone-500">
            {atHead ? 'Add some parts to see the cluster.' : 'No parts existed yet at this point.'}
          </div>
        ) : (
          <PartsCluster
            parts={clusterParts}
            relationships={clusterRels}
            checkins={checkins}
            onSelect={(id) => navigate(`/parts/${id}`)}
          />
        )}
      </section>

      <section className="card p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-medium">Activation over time</h2>
          <div className="flex gap-1">
            <button
              onClick={() => setMode('intensity')}
              className={`chip ${mode === 'intensity' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
            >
              Intensity
            </button>
            <button
              onClick={() => setMode('count')}
              className={`chip ${mode === 'count' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
            >
              Count
            </button>
          </div>
        </div>
        <ActivationTimeline parts={liveParts} checkins={checkins} mode={mode} />
      </section>

      <section className="card p-5 mb-6">
        <h2 className="font-medium mb-3">Self-energy over time</h2>
        <SelfEnergyChart checkins={checkins} />
      </section>

      <section className="card p-5">
        <h2 className="font-medium mb-3">Recent check-ins</h2>
        {checkins.length === 0 ? (
          <div className="text-sm text-stone-500">None in this range.</div>
        ) : (
          <ul className="divide-y divide-stone-100">
            {checkins.slice(0, 20).map((c) => (
              <li key={c.id} className="py-2 flex items-start justify-between gap-3">
                <Link
                  to={`/checkins/${c.id}`}
                  className="text-sm flex-1 -mx-2 px-2 py-1 rounded hover:bg-stone-50"
                >
                  <div className="text-stone-500 text-xs">{format(c.timestamp, 'PPp')}</div>
                  <div className="mt-0.5">
                    {c.activations.length} part{c.activations.length === 1 ? '' : 's'} active · Self {c.selfEnergy}/10
                    {c.streamId && <span className="ml-2 chip bg-stone-100 text-stone-600">{c.streamId}</span>}
                  </div>
                  {c.trigger && <div className="text-stone-600 text-xs mt-0.5">trigger: {c.trigger}</div>}
                  {c.notes && <div className="text-stone-700 text-xs mt-0.5 line-clamp-2">{c.notes}</div>}
                </Link>
                <button
                  onClick={() => setDeleteCheckInId(c.id)}
                  className="text-stone-400 hover:text-red-600 mt-1"
                  aria-label="Delete check-in"
                >
                  <Trash2 size={14}/>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={deleteCheckInId !== null}
        title="Delete this check-in?"
        message="The check-in will be removed permanently. Your parts and other check-ins are unaffected."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (deleteCheckInId) await deleteCheckIn(deleteCheckInId)
          setDeleteCheckInId(null)
        }}
        onCancel={() => setDeleteCheckInId(null)}
      />
    </div>
  )
}

function Stat({ label, value, suffix }: { label: string; value: string | number; suffix?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-stone-500 uppercase tracking-wide">{label}</div>
      <div className="font-serif text-3xl mt-1">{value}<span className="text-base text-stone-400">{suffix}</span></div>
    </div>
  )
}
