import { Link, useNavigate } from 'react-router-dom'
import { Activity, Plus, Users } from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import PageHeader from '@/components/PageHeader'
import PartsCluster from '@/components/viz/PartsCluster'
import SelfEnergyChart from '@/components/viz/SelfEnergyChart'
import { useParts, useRelationships } from '@/store/parts'
import { useCheckIns } from '@/store/checkins'
import { useEnabledStreams } from '@/store/streams'
import RoleBadge from '@/components/RoleBadge'

export default function Dashboard() {
  const navigate = useNavigate()
  const parts = useParts()
  const rels = useRelationships()
  const checkins = useCheckIns()
  const streams = useEnabledStreams()

  const last = checkins[0]
  const since7d = checkins.filter((c) => c.timestamp > Date.now() - 7 * 86400_000)

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <PageHeader
        title="Today"
        subtitle={
          last
            ? `Last check-in ${formatDistanceToNow(last.timestamp)} ago.`
            : 'Welcome. Start by adding a part you’ve been getting to know, or do a check-in.'
        }
        actions={
          <>
            <Link to="/parts" className="btn-outline"><Users size={14}/> Parts ({parts.length})</Link>
            <Link to="/checkin" className="btn-primary"><Activity size={14}/> New check-in</Link>
          </>
        }
      />

      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Active streams</div>
          <div className="font-serif text-3xl mt-1">{streams.length}</div>
          <div className="text-xs text-stone-500 mt-1">
            {streams.map((s) => s.short).join(' · ') || '—'}
          </div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Check-ins this week</div>
          <div className="font-serif text-3xl mt-1">{since7d.length}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Avg Self-energy (7d)</div>
          <div className="font-serif text-3xl mt-1">
            {since7d.length ? (since7d.reduce((a, c) => a + c.selfEnergy, 0) / since7d.length).toFixed(1) : '–'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <section className="card p-5 col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-medium">Your inner system</h2>
            <Link to="/insights" className="btn-ghost text-xs">Open insights →</Link>
          </div>
          {parts.length === 0 ? (
            <div className="text-sm text-stone-500 py-8 text-center">
              <p>No parts yet.</p>
              <button
                onClick={() => navigate('/parts')}
                className="btn-primary mt-3"
              >
                <Plus size={14}/> Add first part
              </button>
            </div>
          ) : (
            <PartsCluster
              parts={parts}
              relationships={rels}
              checkins={checkins}
              width={520}
              height={380}
              onSelect={(id) => navigate(`/parts/${id}`)}
            />
          )}
        </section>

        <div className="space-y-4">
          <section className="card p-5">
            <h2 className="font-medium mb-3">Self-energy (last 30d)</h2>
            <SelfEnergyChart
              checkins={checkins.filter((c) => c.timestamp > Date.now() - 30 * 86400_000)}
              height={140}
            />
          </section>

          <section className="card p-5">
            <h2 className="font-medium mb-3">Most active parts</h2>
            {(() => {
              const counts = new Map<string, number>()
              for (const c of checkins) for (const a of c.activations) counts.set(a.partId, (counts.get(a.partId) ?? 0) + 1)
              const top = [...counts.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([id, n]) => ({ part: parts.find((p) => p.id === id), n }))
                .filter((x) => x.part)
              if (top.length === 0) return <div className="text-sm text-stone-500">No activations logged yet.</div>
              return (
                <ul className="space-y-1.5">
                  {top.map(({ part, n }) => (
                    <li key={part!.id}>
                      <Link to={`/parts/${part!.id}`} className="flex items-center gap-2 hover:bg-stone-50 rounded p-1 -m-1">
                        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: part!.color }} />
                        <span className="text-sm flex-1 truncate">{part!.name}</span>
                        <RoleBadge role={part!.role}/>
                        <span className="text-xs text-stone-500 font-mono">{n}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )
            })()}
          </section>

          {last && (
            <Link
              to={`/checkins/${last.id}`}
              className="card p-5 block hover:bg-stone-50 transition-colors"
            >
              <h2 className="font-medium mb-2">Last check-in</h2>
              <div className="text-xs text-stone-500">{format(last.timestamp, 'PPp')}</div>
              <div className="text-sm mt-1">
                Self {last.selfEnergy}/10 · {last.activations.length} active
              </div>
              {last.notes && <p className="text-sm text-stone-700 mt-2 line-clamp-3">{last.notes}</p>}
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}
