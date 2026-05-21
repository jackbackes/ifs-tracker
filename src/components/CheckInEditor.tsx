import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Plus } from 'lucide-react'
import RoleBadge from './RoleBadge'
import StreamPromptRenderer from './StreamPromptRenderer'
import PromptDialog from './PromptDialog'
import ConfirmDialog from './ConfirmDialog'
import { newPart, savePart, useParts } from '@/store/parts'
import { useEnabledStreams } from '@/store/streams'
import { SELF_8CS, type CheckIn, type SelfQualityC } from '@/domain/types'

export default function CheckInEditor({
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: CheckIn
  onSave: (c: CheckIn) => void
  onCancel: () => void
  onDelete?: () => void
}) {
  const parts = useParts()
  const enabledStreams = useEnabledStreams()

  const fromCheckIn = (c: CheckIn) => ({
    streamId: c.streamId ?? enabledStreams[0]?.id ?? 'core',
    activations: Object.fromEntries(
      c.activations.map((a) => [a.partId, { intensity: a.intensity, blended: a.blended }]),
    ) as Record<string, { intensity: number; blended: boolean }>,
    trigger: c.trigger ?? '',
    context: c.context ?? '',
    selfEnergy: c.selfEnergy,
    selfQualities: [...c.selfQualitiesPresent],
    bodyState: c.bodyState ?? '',
    notes: c.notes ?? '',
    streamData: { ...(c.streamData ?? {}) },
  })

  const [form, setForm] = useState(() => fromCheckIn(initial))
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => setForm(fromCheckIn(initial)), [initial.id])

  const stream = enabledStreams.find((s) => s.id === form.streamId) ?? enabledStreams[0]
  const activePrompts = stream?.checkInPrompts ?? []

  const sortedParts = useMemo(
    () => [...parts].sort((a, b) => a.name.localeCompare(b.name)),
    [parts],
  )

  const toggle = (id: string) =>
    setForm((f) => {
      if (f.activations[id]) {
        const { [id]: _, ...rest } = f.activations
        return { ...f, activations: rest }
      }
      return { ...f, activations: { ...f.activations, [id]: { intensity: 5, blended: false } } }
    })

  const setIntensity = (id: string, v: number) =>
    setForm((f) => ({ ...f, activations: { ...f.activations, [id]: { ...f.activations[id], intensity: v } } }))
  const setBlended = (id: string, v: boolean) =>
    setForm((f) => ({ ...f, activations: { ...f.activations, [id]: { ...f.activations[id], blended: v } } }))

  const toggleQ = (q: SelfQualityC) =>
    setForm((f) => ({
      ...f,
      selfQualities: f.selfQualities.includes(q)
        ? f.selfQualities.filter((x) => x !== q)
        : [...f.selfQualities, q],
    }))

  const createPart = async (name: string) => {
    const p = newPart({ name, streamIds: stream ? [stream.id] : [] })
    await savePart(p)
    toggle(p.id)
    setQuickAddOpen(false)
  }

  const handleSave = () => {
    const updated: CheckIn = {
      ...initial,
      streamId: stream?.id,
      activations: Object.entries(form.activations).map(([partId, v]) => ({
        partId,
        intensity: v.intensity,
        blended: v.blended,
      })),
      trigger: form.trigger || undefined,
      context: form.context || undefined,
      selfEnergy: form.selfEnergy,
      selfQualitiesPresent: form.selfQualities,
      bodyState: form.bodyState || undefined,
      notes: form.notes || undefined,
      streamData: Object.keys(form.streamData).length ? form.streamData : undefined,
    }
    onSave(updated)
  }

  return (
    <div className="space-y-5">
      {enabledStreams.length > 1 && (
        <div>
          <label className="label">Lens (research stream)</label>
          <div className="flex flex-wrap gap-1.5">
            {enabledStreams.map((s) => (
              <button
                key={s.id}
                onClick={() =>
                  setForm((f) => ({ ...f, streamId: s.id, streamData: {} }))
                }
                className={`chip ${form.streamId === s.id ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
              >
                {s.short}
              </button>
            ))}
          </div>
        </div>
      )}

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-medium">Which parts are active?</h2>
          <button onClick={() => setQuickAddOpen(true)} className="btn-ghost">
            <Plus size={14}/> New part
          </button>
        </div>
        {sortedParts.length === 0 ? (
          <div className="text-sm text-stone-500">
            No parts yet. <Link to="/parts" className="underline">Create one</Link> or use “New part” above.
          </div>
        ) : (
          <div className="space-y-2">
            {sortedParts.map((p) => {
              const on = !!form.activations[p.id]
              return (
                <div key={p.id} className={`rounded-md border ${on ? 'border-stone-400 bg-stone-50' : 'border-stone-200'} p-3`}>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggle(p.id)}
                      className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${on ? 'border-stone-900 bg-stone-900' : 'border-stone-300 bg-white'}`}
                    >
                      {on && <Check size={12} className="text-white" />}
                    </button>
                    <div
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <div className="flex-1 font-medium text-sm">{p.name}</div>
                    <RoleBadge role={p.role} />
                  </div>
                  {on && (
                    <div className="pl-8 mt-3 space-y-2">
                      <div>
                        <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
                          <span>Intensity</span>
                          <span className="font-mono">{form.activations[p.id].intensity}/10</span>
                        </div>
                        <input
                          type="range" min={0} max={10}
                          value={form.activations[p.id].intensity}
                          onChange={(e) => setIntensity(p.id, Number(e.target.value))}
                          className="w-full"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={form.activations[p.id].blended}
                          onChange={(e) => setBlended(p.id, e.target.checked)}
                        />
                        <span>I’m blended with this part right now</span>
                      </label>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-medium">Context</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Trigger</label>
            <input
              className="input"
              value={form.trigger}
              onChange={(e) => setForm((f) => ({ ...f, trigger: e.target.value }))}
              placeholder="What set this off?"
            />
          </div>
          <div>
            <label className="label">Where / with whom</label>
            <input
              className="input"
              value={form.context}
              onChange={(e) => setForm((f) => ({ ...f, context: e.target.value }))}
              placeholder="alone at desk, kid’s pickup…"
            />
          </div>
        </div>
        <div>
          <label className="label">Body state (brief)</label>
          <input
            className="input"
            value={form.bodyState}
            onChange={(e) => setForm((f) => ({ ...f, bodyState: e.target.value }))}
            placeholder="tight chest, jaw clenched…"
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-medium">Self-energy</h2>
        <div>
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span>How much Self-energy do you feel right now?</span>
            <span className="font-mono">{form.selfEnergy}/10</span>
          </div>
          <input
            type="range" min={0} max={10}
            value={form.selfEnergy}
            onChange={(e) => setForm((f) => ({ ...f, selfEnergy: Number(e.target.value) }))}
            className="w-full"
          />
          <div className="flex justify-between text-[10px] text-stone-400 mt-1">
            <span>fully blended / no Self present</span>
            <span>spacious, Self-led</span>
          </div>
        </div>
        <div>
          <label className="label">Which of the 8 Cs are present?</label>
          <div className="flex flex-wrap gap-1.5">
            {SELF_8CS.map((q) => {
              const on = form.selfQualities.includes(q.id)
              return (
                <button
                  key={q.id}
                  onClick={() => toggleQ(q.id)}
                  className={`chip ${on ? 'bg-amber-500 text-white' : 'bg-stone-100 text-stone-600'}`}
                >
                  {q.label}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {activePrompts.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-medium">{stream?.name} prompts</h2>
          {activePrompts.map((p) => (
            <StreamPromptRenderer
              key={p.id}
              prompt={p}
              value={form.streamData[p.id]}
              onChange={(v) =>
                setForm((f) => ({ ...f, streamData: { ...f.streamData, [p.id]: v } }))
              }
            />
          ))}
          {stream?.instruments && stream.instruments.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-stone-600">Optional self-rating instruments</summary>
              <div className="mt-3 space-y-3">
                {stream.instruments.map((p) => (
                  <StreamPromptRenderer
                    key={p.id}
                    prompt={p}
                    value={form.streamData[p.id]}
                    onChange={(v) =>
                      setForm((f) => ({ ...f, streamData: { ...f.streamData, [p.id]: v } }))
                    }
                  />
                ))}
              </div>
            </details>
          )}
        </section>
      )}

      <section>
        <label className="label">Reflections / notes</label>
        <textarea
          value={form.notes}
          onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
          rows={4}
          className="input resize-y"
          placeholder="Anything else — what this part wanted you to know, what Self said, what you tried…"
        />
      </section>

      <div className="flex items-center justify-between pt-4 border-t border-stone-200">
        <div>
          {onDelete && (
            <button
              onClick={() => setConfirmDelete(true)}
              className="btn text-red-600 hover:bg-red-50"
            >
              Delete check-in
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className="btn-ghost">Cancel</button>
          <button onClick={handleSave} className="btn-primary">Save check-in</button>
        </div>
      </div>

      <PromptDialog
        open={quickAddOpen}
        title="New part"
        label="What do you call this part?"
        placeholder="e.g. Inner critic, Frozen one…"
        onConfirm={createPart}
        onCancel={() => setQuickAddOpen(false)}
        confirmLabel="Add part"
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this check-in?"
        message="The check-in will be removed permanently. Your parts and other check-ins are unaffected."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          setConfirmDelete(false)
          onDelete?.()
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
