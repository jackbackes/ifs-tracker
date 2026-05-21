import { useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'

export default function TagInput({
  value,
  onChange,
  placeholder,
  suggestions,
}: {
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  suggestions?: string[]
}) {
  const [text, setText] = useState('')

  const add = (raw: string) => {
    const t = raw.trim()
    if (!t) return
    if (value.includes(t)) {
      setText('')
      return
    }
    onChange([...value, t])
    setText('')
  }

  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i))

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add(text)
    } else if (e.key === 'Backspace' && !text && value.length) {
      remove(value.length - 1)
    }
  }

  const remaining = (suggestions ?? []).filter((s) => !value.includes(s)).slice(0, 6)

  return (
    <div>
      <div className="flex flex-wrap gap-1.5 p-1.5 rounded-md border border-stone-300 bg-white min-h-[2.5rem]">
        {value.map((t, i) => (
          <span key={i} className="chip bg-stone-100 text-stone-700">
            {t}
            <button onClick={() => remove(i)} className="hover:text-stone-900">
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => text && add(text)}
          placeholder={value.length === 0 ? placeholder : ''}
          className="flex-1 min-w-[8rem] outline-none text-sm bg-transparent px-1"
        />
      </div>
      {remaining.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1.5">
          {remaining.map((s) => (
            <button
              key={s}
              onClick={() => add(s)}
              className="text-xs px-2 py-0.5 rounded-full bg-stone-50 text-stone-500 hover:bg-stone-100"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
