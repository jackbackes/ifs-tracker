import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import PartEditor from '@/components/PartEditor'
import RoleBadge from '@/components/RoleBadge'
import Modal from '@/components/Modal'
import { newPart, savePart, useParts } from '@/store/parts'
import type { Part, PartRole } from '@/domain/types'
import { PART_ROLES } from '@/domain/types'

export default function PartsPage() {
  const parts = useParts()
  const [editing, setEditing] = useState<Part | null>(null)
  const [filterRole, setFilterRole] = useState<PartRole | 'all'>('all')

  const filtered = filterRole === 'all' ? parts : parts.filter((p) => p.role === filterRole)

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <PageHeader
        title="Parts"
        subtitle="The cast of inner figures you’ve gotten to know. Add whoever shows up — you can refine their role and story over time."
        actions={
          <button onClick={() => setEditing(newPart())} className="btn-primary">
            <Plus size={14} /> New part
          </button>
        }
      />

      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <button
          onClick={() => setFilterRole('all')}
          className={`chip ${filterRole === 'all' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
        >
          All ({parts.length})
        </button>
        {PART_ROLES.map((r) => {
          const n = parts.filter((p) => p.role === r.id).length
          return (
            <button
              key={r.id}
              onClick={() => setFilterRole(r.id)}
              className={`chip ${filterRole === r.id ? 'text-white' : 'bg-stone-100 text-stone-600'}`}
              style={filterRole === r.id ? { backgroundColor: r.color } : undefined}
            >
              {r.label} ({n})
            </button>
          )
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="card p-8 text-center text-stone-500">
          {parts.length === 0
            ? 'No parts yet. Start with whichever one is loudest right now.'
            : 'No parts match this filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((p) => (
            <Link key={p.id} to={`/parts/${p.id}`} className="card p-4 hover:border-stone-400 transition-colors block">
              <div className="flex items-start gap-3">
                <div
                  className="w-3 h-3 rounded-full mt-1.5 flex-shrink-0"
                  style={{ backgroundColor: p.color }}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-medium truncate">{p.name}</div>
                    <RoleBadge role={p.role} />
                  </div>
                  {p.description && (
                    <p className="text-sm text-stone-600 mt-1 line-clamp-2">{p.description}</p>
                  )}
                  <div className="flex flex-wrap gap-1 mt-2">
                    {p.feltAge !== undefined && (
                      <span className="chip bg-stone-100 text-stone-500">age {p.feltAge}</span>
                    )}
                    {p.emotions.slice(0, 3).map((e) => (
                      <span key={e} className="chip bg-stone-50 text-stone-500">
                        {e}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title="New part"
        maxWidth="max-w-2xl"
      >
        {editing && (
          <PartEditor
            initial={editing}
            onSave={async (p) => {
              await savePart(p)
              setEditing(null)
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>
    </div>
  )
}
