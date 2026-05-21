import type { StreamPrompt } from '@/streams/types'

export default function StreamPromptRenderer({
  prompt,
  value,
  onChange,
}: {
  prompt: StreamPrompt
  value: unknown
  onChange: (v: unknown) => void
}) {
  switch (prompt.type) {
    case 'text':
      return (
        <div>
          <label className="label">{prompt.label}</label>
          <textarea
            value={(value as string) ?? ''}
            onChange={(e) => onChange(e.target.value)}
            rows={2}
            className="input resize-y"
          />
          {prompt.help && <p className="text-xs text-stone-500 mt-1">{prompt.help}</p>}
        </div>
      )
    case 'scale': {
      const v = (value as number) ?? Math.floor(((prompt.scale?.min ?? 0) + (prompt.scale?.max ?? 10)) / 2)
      return (
        <div>
          <label className="label">{prompt.label}</label>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={prompt.scale?.min ?? 0}
              max={prompt.scale?.max ?? 10}
              value={v}
              onChange={(e) => onChange(Number(e.target.value))}
              className="flex-1"
            />
            <span className="font-mono text-sm w-8 text-right">{v}</span>
          </div>
          {(prompt.scale?.minLabel || prompt.scale?.maxLabel) && (
            <div className="flex justify-between text-[10px] text-stone-500 mt-1">
              <span>{prompt.scale?.minLabel}</span>
              <span>{prompt.scale?.maxLabel}</span>
            </div>
          )}
          {prompt.help && <p className="text-xs text-stone-500 mt-1">{prompt.help}</p>}
        </div>
      )
    }
    case 'multi': {
      const arr = (value as string[]) ?? []
      return (
        <div>
          <label className="label">{prompt.label}</label>
          <div className="flex flex-wrap gap-1.5">
            {(prompt.options ?? []).map((o) => {
              const on = arr.includes(o)
              return (
                <button
                  key={o}
                  onClick={() => onChange(on ? arr.filter((x) => x !== o) : [...arr, o])}
                  className={`chip ${on ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-600'}`}
                >
                  {o}
                </button>
              )
            })}
          </div>
          {prompt.help && <p className="text-xs text-stone-500 mt-1">{prompt.help}</p>}
        </div>
      )
    }
    case 'boolean':
      return (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={!!value}
            onChange={(e) => onChange(e.target.checked)}
          />
          <span className="text-sm">{prompt.label}</span>
        </label>
      )
  }
}
