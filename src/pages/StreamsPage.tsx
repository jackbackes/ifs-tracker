import PageHeader from '@/components/PageHeader'
import { ALL_STREAMS } from '@/streams/registry'
import { useStreamEnabledMap, setStreamEnabled } from '@/store/streams'
import { newPart, savePart, useParts } from '@/store/parts'
import { Check } from 'lucide-react'

const EVIDENCE_LABELS: Record<string, { label: string; tone: string }> = {
  foundational: { label: 'Foundational model', tone: 'bg-amber-100 text-amber-700' },
  rct: { label: 'RCT-supported', tone: 'bg-emerald-100 text-emerald-700' },
  pilot: { label: 'Pilot study', tone: 'bg-blue-100 text-blue-700' },
  'clinical-practice': { label: 'Clinical practice', tone: 'bg-stone-200 text-stone-700' },
}

export default function StreamsPage() {
  const enabledMap = useStreamEnabledMap()
  const parts = useParts()

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <PageHeader
        title="Research streams"
        subtitle="Each stream adds a lens — its own part templates, check-in prompts, and (where applicable) optional self-rating instruments. Toggle the ones that fit what you’re working on."
      />

      <div className="space-y-4">
        {ALL_STREAMS.map((s) => {
          const on = enabledMap[s.id]
          const evidence = EVIDENCE_LABELS[s.evidenceLevel]
          return (
            <div key={s.id} className={`card p-5 ${on ? '' : 'opacity-70'}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-medium">{s.name}</h3>
                    <span className={`chip ${evidence.tone}`}>{evidence.label}</span>
                    {s.suggestedCadence && (
                      <span className="chip bg-stone-100 text-stone-600">{s.suggestedCadence}</span>
                    )}
                  </div>
                  <p className="text-sm text-stone-600 mt-1">{s.description}</p>
                </div>
                <button
                  onClick={() => setStreamEnabled(s.id, !on)}
                  className={`btn ${on ? 'bg-stone-900 text-white' : 'border border-stone-300 text-stone-700'}`}
                >
                  {on && <Check size={14}/>} {on ? 'Enabled' : 'Enable'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-4">
                <div>
                  <div className="label">Part templates</div>
                  <div className="space-y-1.5">
                    {s.partTemplates.map((t) => {
                      const exists = parts.some((p) => p.name.toLowerCase() === t.name.toLowerCase())
                      return (
                        <div key={t.name} className="flex items-center justify-between text-sm border border-stone-200 rounded px-2 py-1">
                          <span>{t.name} <span className="text-xs text-stone-500">({t.role})</span></span>
                          {exists ? (
                            <span className="text-xs text-stone-400">in your system</span>
                          ) : (
                            <button
                              onClick={() => savePart(newPart({ ...t, streamIds: [s.id] }))}
                              className="text-xs text-stone-600 hover:text-stone-900 underline"
                            >
                              add
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
                <div>
                  <div className="label">Check-in prompts</div>
                  <ul className="space-y-1 text-sm">
                    {s.checkInPrompts.map((p) => (
                      <li key={p.id} className="text-stone-700">
                        <span className="text-stone-400">·</span> {p.label}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <details className="mt-3">
                <summary className="text-xs text-stone-500 cursor-pointer hover:text-stone-700">References ({s.citations.length})</summary>
                <ul className="text-xs text-stone-600 mt-2 space-y-1 list-disc pl-5">
                  {s.citations.map((c, i) => (
                    <li key={i}>{c.text}</li>
                  ))}
                </ul>
              </details>
            </div>
          )
        })}
      </div>
    </div>
  )
}
