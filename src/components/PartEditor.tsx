import { useEffect, useState } from 'react'
import { PART_ROLES, type Part, type PartRole } from '@/domain/types'
import { ALL_STREAMS } from '@/streams/registry'
import TagInput from './TagInput'
import ConfirmDialog from './ConfirmDialog'

const PALETTE = ['#6366f1', '#ef4444', '#a78bfa', '#10b981', '#f59e0b', '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#0ea5e9', '#a3a3a3']

export default function PartEditor({
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: Part
  onSave: (p: Part) => void
  onCancel: () => void
  onDelete?: () => void
}) {
  const [part, setPart] = useState<Part>(initial)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => setPart(initial), [initial.id])

  const update = <K extends keyof Part>(k: K, v: Part[K]) => setPart((p) => ({ ...p, [k]: v }))

  return (
    <div className="space-y-5">
      <div>
        <label className="label">Name</label>
        <input
          value={part.name}
          onChange={(e) => update('name', e.target.value)}
          className="input"
          placeholder="What do you call this part?"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Role (your best guess — change anytime)</label>
          <select
            value={part.role}
            onChange={(e) => update('role', e.target.value as PartRole)}
            className="input"
          >
            {PART_ROLES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-stone-500 mt-1">
            {PART_ROLES.find((r) => r.id === part.role)?.description}
          </p>
        </div>
        <div>
          <label className="label">Felt age</label>
          <input
            type="number"
            min={0}
            max={120}
            value={part.feltAge ?? ''}
            onChange={(e) => update('feltAge', e.target.value === '' ? undefined : Number(e.target.value))}
            className="input"
            placeholder="e.g. 7"
          />
          <p className="text-xs text-stone-500 mt-1">How old does this part feel?</p>
        </div>
      </div>

      <div>
        <label className="label">Description</label>
        <textarea
          value={part.description ?? ''}
          onChange={(e) => update('description', e.target.value)}
          rows={3}
          className="input resize-y"
          placeholder="What it looks like, sounds like, what it does, what it wants you to understand…"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Emotions it carries</label>
          <TagInput
            value={part.emotions}
            onChange={(v) => update('emotions', v)}
            placeholder="fear, shame, anger…"
            suggestions={['fear', 'shame', 'anger', 'sadness', 'loneliness', 'numbness']}
          />
        </div>
        <div>
          <label className="label">Body location(s)</label>
          <TagInput
            value={part.bodyLocations}
            onChange={(v) => update('bodyLocations', v)}
            placeholder="chest, throat, gut…"
            suggestions={['chest', 'throat', 'jaw', 'gut', 'shoulders', 'forehead']}
          />
        </div>
      </div>

      <div>
        <label className="label">Beliefs / inner messages</label>
        <TagInput
          value={part.beliefs}
          onChange={(v) => update('beliefs', v)}
          placeholder='"If I rest, everything falls apart"'
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Burdens (extreme beliefs/feelings it carries)</label>
          <TagInput
            value={part.burdens}
            onChange={(v) => update('burdens', v)}
            placeholder='"I am unlovable"'
          />
        </div>
        <div>
          <label className="label">Gifts / qualities when unburdened</label>
          <TagInput
            value={part.gifts}
            onChange={(v) => update('gifts', v)}
            placeholder="vigilance, playfulness, care…"
          />
        </div>
      </div>

      <div>
        <label className="label">Common triggers</label>
        <TagInput
          value={part.triggers}
          onChange={(v) => update('triggers', v)}
          placeholder="criticism, deadlines, conflict…"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="label">Color</label>
          <div className="flex gap-1.5 flex-wrap">
            {PALETTE.map((c) => (
              <button
                key={c}
                onClick={() => update('color', c)}
                className={`w-7 h-7 rounded-full border-2 ${part.color === c ? 'border-stone-900' : 'border-transparent'}`}
                style={{ backgroundColor: c }}
                aria-label={c}
              />
            ))}
          </div>
        </div>
        <div>
          <label className="label">Surfaced via streams</label>
          <div className="flex flex-wrap gap-1.5">
            {ALL_STREAMS.map((s) => {
              const on = part.streamIds.includes(s.id)
              return (
                <button
                  key={s.id}
                  onClick={() =>
                    update(
                      'streamIds',
                      on ? part.streamIds.filter((x) => x !== s.id) : [...part.streamIds, s.id],
                    )
                  }
                  className={`chip ${on ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
                >
                  {s.short}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div>
        <label className="label">Notes</label>
        <textarea
          value={part.notes ?? ''}
          onChange={(e) => update('notes', e.target.value)}
          rows={3}
          className="input resize-y"
        />
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-stone-200">
        <div>
          {onDelete && (
            <button
              onClick={() => setConfirmDelete(true)}
              className="btn text-red-600 hover:bg-red-50"
            >
              Delete part
            </button>
          )}
        </div>
        <div className="flex gap-2">
          <button onClick={onCancel} className="btn-ghost">Cancel</button>
          <button onClick={() => onSave(part)} className="btn-primary">Save part</button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete "${part.name}"?`}
        message="Past check-ins will keep their other data but lose the reference to this part. This cannot be undone."
        confirmLabel="Delete part"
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
