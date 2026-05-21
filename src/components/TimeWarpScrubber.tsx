import { ChevronLeft, ChevronRight, SkipForward } from 'lucide-react'

export interface TimeWarpScrubberProps {
  length: number
  position: number
  onChange: (position: number) => void
  labelAt: (i: number) => string
  /** Label for the prefix at "now" — e.g. "Now". */
  atEndLabel?: string
  /** Optional caption above the scrubber, e.g. "History". */
  title?: string
}

export default function TimeWarpScrubber({
  length,
  position,
  onChange,
  labelAt,
  atEndLabel = 'Now',
  title,
}: TimeWarpScrubberProps) {
  if (length <= 1) return null

  const max = length - 1
  const clamped = Math.max(0, Math.min(position, max))
  const atEnd = clamped === max
  const isPast = !atEnd

  const labelPrefix = atEnd ? atEndLabel : `Step ${clamped + 1} / ${length}`
  const detail = labelAt(clamped)

  return (
    <section
      className={`card p-3 mb-4 ${isPast ? 'ring-2 ring-amber-300/60 bg-amber-50/50' : ''}`}
    >
      {title && (
        <div className="text-[10px] uppercase tracking-wide text-stone-500 mb-2">{title}</div>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, clamped - 1))}
          disabled={clamped === 0}
          className="btn-ghost disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label="Step back"
        >
          <ChevronLeft size={16} />
        </button>
        <input
          type="range"
          min={0}
          max={max}
          step={1}
          value={clamped}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1"
          aria-label="Time-warp position"
          aria-valuetext={`${labelPrefix} — ${detail}`}
        />
        <button
          type="button"
          onClick={() => onChange(Math.min(max, clamped + 1))}
          disabled={clamped === max}
          className="btn-ghost disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label="Step forward"
        >
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          onClick={() => onChange(max)}
          disabled={atEnd}
          className="btn-outline disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label="Return to now"
          title="Return to now"
        >
          <SkipForward size={14} />
          Now
        </button>
      </div>
      <div className="mt-2 text-xs text-stone-600 flex items-baseline gap-2 min-h-[1.25rem]">
        <span className={`font-medium ${isPast ? 'text-amber-800' : 'text-stone-700'}`}>
          {labelPrefix}
        </span>
        <span className="text-stone-500 truncate">{detail}</span>
      </div>
    </section>
  )
}
