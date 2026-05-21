import { useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Edit2, Plus, Trash2 } from 'lucide-react'
import { format } from 'date-fns'
import PageHeader from '@/components/PageHeader'
import PartEditor from '@/components/PartEditor'
import RoleBadge from '@/components/RoleBadge'
import Modal from '@/components/Modal'
import TimeWarpScrubber from '@/components/TimeWarpScrubber'
import {
  usePart,
  useParts,
  savePart,
  deletePart,
  addRelationship,
  deleteRelationship,
} from '@/store/parts'
import { useCheckInsForPart } from '@/store/checkins'
import { usePartLog, useClusterAtSeq } from '@/store/messageLog'
import { RELATIONSHIP_TYPES, type RelationshipType } from '@/domain/types'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts'

export default function PartDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const livePart = usePart(id)
  const allParts = useParts()
  const checkins = useCheckInsForPart(id)
  const partLog = usePartLog(id)
  const [editing, setEditing] = useState(false)
  const [addRel, setAddRel] = useState(false)
  const [relForm, setRelForm] = useState<{ toPartId: string; type: RelationshipType; note: string }>({
    toPartId: '',
    type: 'protects',
    note: '',
  })
  // position === null means "at head"; otherwise it's an index into partLog.
  const [position, setPosition] = useState<number | null>(null)
  const atHead = position === null || position === partLog.length - 1
  const effectiveSeq = atHead ? null : partLog[position!].seq

  // The cluster hook gives us a projection of the whole system at the chosen
  // point, so we can derive both the part and its incident relationships from
  // one source. At head it just mirrors the live state.
  const cluster = useClusterAtSeq(effectiveSeq)

  const viewedPart = useMemo(
    () => (id ? cluster.parts.find((p) => p.id === id) : undefined),
    [cluster.parts, id],
  )
  const relationships = useMemo(
    () =>
      id
        ? cluster.relationships.filter((r) => r.fromPartId === id || r.toPartId === id)
        : [],
    [cluster.relationships, id],
  )

  if (!livePart && atHead) {
    return (
      <div className="p-8 max-w-3xl mx-auto">
        <Link to="/parts" className="btn-ghost"><ArrowLeft size={14}/> Back</Link>
        <div className="card p-8 text-center text-stone-500 mt-4">Part not found.</div>
      </div>
    )
  }

  // If we don't have a viewed part (e.g., scrubbed before this part existed),
  // fall back to livePart so the page header still renders. The body sections
  // gracefully empty out.
  const part = viewedPart ?? livePart!

  const activationSeries = checkins
    .slice()
    .reverse()
    .map((c) => {
      const a = c.activations.find((a) => a.partId === part.id)
      return {
        ts: c.timestamp,
        label: format(c.timestamp, 'MMM d'),
        intensity: a?.intensity ?? 0,
        blended: a?.blended ? 1 : 0,
      }
    })

  const others = allParts.filter((p) => p.id !== part.id)
  const editingDisabled = !atHead

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <Link to="/parts" className="btn-ghost mb-4"><ArrowLeft size={14}/> All parts</Link>

      <PageHeader
        title={part.name}
        subtitle={part.description ?? undefined}
        actions={
          <button
            onClick={() => setEditing(true)}
            className="btn-outline disabled:opacity-40 disabled:cursor-not-allowed"
            disabled={editingDisabled}
            title={editingDisabled ? 'Return to now to edit' : undefined}
          >
            <Edit2 size={14}/> Edit
          </button>
        }
      />

      <TimeWarpScrubber
        length={partLog.length}
        position={position ?? partLog.length - 1}
        onChange={(p) => setPosition(p === partLog.length - 1 ? null : p)}
        labelAt={(i) => {
          const entry = partLog[i]
          if (!entry) return ''
          return `${format(entry.timestamp, 'PPp')} — ${entry.summary}`
        }}
        atEndLabel="Now"
        title="Part history"
      />

      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Role</div>
          <div className="mt-2"><RoleBadge role={part.role} size="md"/></div>
          {part.feltAge !== undefined && <div className="text-sm text-stone-600 mt-2">Feels {part.feltAge} years old</div>}
        </div>
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Activation count</div>
          <div className="font-serif text-3xl mt-1">{checkins.length}</div>
          <div className="text-xs text-stone-500 mt-1">across all check-ins</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Avg intensity</div>
          <div className="font-serif text-3xl mt-1">
            {checkins.length
              ? (
                  checkins.reduce((acc, c) => {
                    const a = c.activations.find((a) => a.partId === part.id)
                    return acc + (a?.intensity ?? 0)
                  }, 0) / checkins.length
                ).toFixed(1)
              : '–'}
          </div>
          <div className="text-xs text-stone-500 mt-1">out of 10</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <section className="card p-4">
          <h3 className="font-medium text-sm mb-3">Carries</h3>
          <Block label="Emotions" items={part.emotions} />
          <Block label="Beliefs" items={part.beliefs} />
          <Block label="Burdens" items={part.burdens} />
        </section>
        <section className="card p-4">
          <h3 className="font-medium text-sm mb-3">Embodiment & gifts</h3>
          <Block label="Body locations" items={part.bodyLocations} />
          <Block label="Gifts when unburdened" items={part.gifts} />
          <Block label="Common triggers" items={part.triggers} />
        </section>
      </div>

      <section className="card p-4 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium text-sm">Relationships with other parts</h3>
          <button
            onClick={() => setAddRel(!addRel)}
            className="btn-ghost disabled:opacity-40 disabled:cursor-not-allowed"
            disabled={editingDisabled}
            title={editingDisabled ? 'Return to now to add' : undefined}
          >
            <Plus size={14}/> Add
          </button>
        </div>
        {addRel && !editingDisabled && (
          <div className="border border-stone-200 rounded-md p-3 mb-3 space-y-2 bg-stone-50">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={relForm.toPartId}
                onChange={(e) => setRelForm({ ...relForm, toPartId: e.target.value })}
                className="input"
              >
                <option value="">Choose another part…</option>
                {others.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <select
                value={relForm.type}
                onChange={(e) => setRelForm({ ...relForm, type: e.target.value as RelationshipType })}
                className="input"
              >
                {RELATIONSHIP_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </div>
            <input
              value={relForm.note}
              onChange={(e) => setRelForm({ ...relForm, note: e.target.value })}
              className="input"
              placeholder="Optional note"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setAddRel(false)} className="btn-ghost">Cancel</button>
              <button
                disabled={!relForm.toPartId}
                onClick={async () => {
                  await addRelationship(part.id, relForm.toPartId, relForm.type, relForm.note || undefined)
                  setAddRel(false)
                  setRelForm({ toPartId: '', type: 'protects', note: '' })
                }}
                className="btn-primary disabled:opacity-50"
              >
                Add link
              </button>
            </div>
          </div>
        )}
        {relationships.length === 0 ? (
          <div className="text-sm text-stone-500">No relationships mapped yet.</div>
        ) : (
          <ul className="space-y-1.5">
            {relationships.map((r) => {
              const otherId = r.fromPartId === part.id ? r.toPartId : r.fromPartId
              const other = allParts.find((p) => p.id === otherId)
              const dir = r.fromPartId === part.id ? '→' : '←'
              const meta = RELATIONSHIP_TYPES.find((t) => t.id === r.type)
              return (
                <li key={r.id} className="flex items-center justify-between text-sm border border-stone-200 rounded px-3 py-2">
                  <div>
                    <span className="font-medium">{part.name}</span>{' '}
                    <span className="text-stone-500">{meta?.label.toLowerCase()}</span>{' '}
                    {meta?.directed && <span className="text-stone-400">{dir}</span>}{' '}
                    {other ? <Link to={`/parts/${other.id}`} className="font-medium underline">{other.name}</Link> : <em className="text-stone-400">(missing)</em>}
                    {r.note && <span className="text-stone-500"> — {r.note}</span>}
                  </div>
                  <button
                    onClick={() => deleteRelationship(r.id)}
                    className="text-stone-400 hover:text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                    disabled={editingDisabled}
                    title={editingDisabled ? 'Return to now to remove' : undefined}
                  >
                    <Trash2 size={14}/>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="card p-4 mb-6">
        <h3 className="font-medium text-sm mb-3">Activation over time</h3>
        {activationSeries.length < 2 ? (
          <div className="text-sm text-stone-500">Need at least 2 check-ins for a trend.</div>
        ) : (
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={activationSeries}>
              <XAxis dataKey="label" fontSize={11} />
              <YAxis domain={[0, 10]} fontSize={11} />
              <Tooltip />
              <Line type="monotone" dataKey="intensity" stroke={part.color} strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </section>

      {part.notes && (
        <section className="card p-4 mb-6">
          <h3 className="font-medium text-sm mb-2">Notes</h3>
          <p className="text-sm whitespace-pre-wrap text-stone-700">{part.notes}</p>
        </section>
      )}

      <div className="text-xs text-stone-400">
        First noticed {part.firstNoticedAt ? format(part.firstNoticedAt, 'PPP') : '—'} · updated {format(part.updatedAt, 'PPP p')}
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit part"
        maxWidth="max-w-2xl"
      >
        <PartEditor
          initial={part}
          onSave={async (p) => {
            await savePart(p)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
          onDelete={async () => {
            await deletePart(part.id)
            navigate('/parts')
          }}
        />
      </Modal>
    </div>
  )
}

function Block({ label, items }: { label: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div className="mb-3 last:mb-0">
      <div className="label">{label}</div>
      <div className="flex flex-wrap gap-1">
        {items.map((x, i) => (
          <span key={i} className="chip bg-stone-100 text-stone-700">{x}</span>
        ))}
      </div>
    </div>
  )
}
