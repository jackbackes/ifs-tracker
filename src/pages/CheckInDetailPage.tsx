import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2 } from 'lucide-react'
import { format } from 'date-fns'
import PageHeader from '@/components/PageHeader'
import RoleBadge from '@/components/RoleBadge'
import Modal from '@/components/Modal'
import ConfirmDialog from '@/components/ConfirmDialog'
import CheckInEditor from '@/components/CheckInEditor'
import { deleteCheckIn, saveCheckIn, useCheckIn } from '@/store/checkins'
import { useParts } from '@/store/parts'
import { SELF_8CS } from '@/domain/types'
import { getStream } from '@/streams/registry'

export default function CheckInDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const checkin = useCheckIn(id)
  const parts = useParts()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (!checkin) {
    return (
      <div className="p-8 max-w-3xl mx-auto">
        <Link to="/insights" className="btn-ghost"><ArrowLeft size={14}/> Back</Link>
        <div className="card p-8 text-center text-stone-500 mt-4">Check-in not found.</div>
      </div>
    )
  }

  const stream = getStream(checkin.streamId)
  const promptLabel = (key: string): string =>
    stream?.checkInPrompts.find((p) => p.id === key)?.label
      ?? stream?.instruments?.find((p) => p.id === key)?.label
      ?? key

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <Link to="/insights" className="btn-ghost mb-4"><ArrowLeft size={14}/> All check-ins</Link>

      <PageHeader
        title={format(checkin.timestamp, 'PPPp')}
        subtitle={stream ? `${stream.name} lens` : undefined}
        actions={
          <>
            <button onClick={() => setEditing(true)} className="btn-outline"><Edit2 size={14}/> Edit</button>
            <button
              onClick={() => setConfirmDelete(true)}
              className="btn border border-stone-200 text-red-600 hover:bg-red-50"
            >
              <Trash2 size={14}/> Delete
            </button>
          </>
        }
      />

      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Self-energy</div>
          <div className="font-serif text-3xl mt-1">{checkin.selfEnergy}<span className="text-stone-400 text-lg">/10</span></div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Parts active</div>
          <div className="font-serif text-3xl mt-1">{checkin.activations.length}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-stone-500 uppercase tracking-wide">Blended</div>
          <div className="font-serif text-3xl mt-1">{checkin.activations.filter((a) => a.blended).length}</div>
        </div>
      </div>

      <section className="card p-5 mb-6">
        <h3 className="font-medium text-sm mb-3">Activations</h3>
        {checkin.activations.length === 0 ? (
          <div className="text-sm text-stone-500">No parts were active.</div>
        ) : (
          <ul className="space-y-2">
            {checkin.activations.map((a) => {
              const part = parts.find((p) => p.id === a.partId)
              return (
                <li key={a.partId} className="border border-stone-200 rounded-md p-3">
                  <div className="flex items-center gap-3">
                    {part && (
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: part.color }} />
                    )}
                    <div className="flex-1 font-medium text-sm">
                      {part ? (
                        <Link to={`/parts/${part.id}`} className="underline">{part.name}</Link>
                      ) : (
                        <em className="text-stone-400">(part deleted)</em>
                      )}
                    </div>
                    {part && <RoleBadge role={part.role} />}
                    {a.blended && (
                      <span className="chip bg-amber-100 text-amber-800">Blended</span>
                    )}
                  </div>
                  <div className="pl-5 mt-2">
                    <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
                      <span>Intensity</span>
                      <span className="font-mono">{a.intensity}/10</span>
                    </div>
                    <div className="h-1.5 rounded bg-stone-100 overflow-hidden">
                      <div
                        className="h-full bg-stone-700"
                        style={{ width: `${(a.intensity / 10) * 100}%` }}
                      />
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="card p-5 mb-6">
        <h3 className="font-medium text-sm mb-3">Self-energy</h3>
        <div className="text-sm text-stone-700 mb-3">{checkin.selfEnergy}/10 felt Self-energy</div>
        <div className="flex flex-wrap gap-1.5">
          {SELF_8CS.map((q) => {
            const on = checkin.selfQualitiesPresent.includes(q.id)
            return (
              <span
                key={q.id}
                className={`chip ${on ? 'bg-amber-500 text-white' : 'bg-stone-100 text-stone-400'}`}
              >
                {q.label}
              </span>
            )
          })}
        </div>
      </section>

      {(checkin.trigger || checkin.context || checkin.bodyState) && (
        <section className="card p-5 mb-6 space-y-3">
          <h3 className="font-medium text-sm">Context</h3>
          {checkin.trigger && <Field label="Trigger" value={checkin.trigger} />}
          {checkin.context && <Field label="Where / with whom" value={checkin.context} />}
          {checkin.bodyState && <Field label="Body state" value={checkin.bodyState} />}
        </section>
      )}

      {checkin.streamData && Object.keys(checkin.streamData).length > 0 && (
        <section className="card p-5 mb-6 space-y-3">
          <h3 className="font-medium text-sm">{stream?.name ?? 'Stream'} responses</h3>
          {Object.entries(checkin.streamData).map(([key, value]) => (
            <Field key={key} label={promptLabel(key)} value={formatStreamValue(value)} />
          ))}
        </section>
      )}

      {checkin.notes && (
        <section className="card p-5 mb-6">
          <h3 className="font-medium text-sm mb-2">Notes</h3>
          <p className="text-sm whitespace-pre-wrap text-stone-700">{checkin.notes}</p>
        </section>
      )}

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title="Edit check-in"
        maxWidth="max-w-2xl"
      >
        <CheckInEditor
          initial={checkin}
          onSave={async (c) => {
            await saveCheckIn(c)
            setEditing(false)
          }}
          onCancel={() => setEditing(false)}
          onDelete={async () => {
            await deleteCheckIn(checkin.id)
            navigate('/insights')
          }}
        />
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this check-in?"
        message="The check-in will be removed permanently. Your parts and other check-ins are unaffected."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          setConfirmDelete(false)
          await deleteCheckIn(checkin.id)
          navigate('/insights')
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="label">{label}</div>
      <div className="text-sm text-stone-700 whitespace-pre-wrap">{value}</div>
    </div>
  )
}

function formatStreamValue(v: unknown): string {
  if (v === null || v === undefined) return '—'
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  return String(v)
}
