import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'

export default function PromptDialog({
  open,
  title,
  label,
  placeholder,
  initial = '',
  confirmLabel = 'OK',
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  label?: string
  placeholder?: string
  initial?: string
  confirmLabel?: string
  onConfirm: (value: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(initial)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (open) {
      setValue(initial)
      setTimeout(() => inputRef.current?.focus(), 0)
    }
  }, [open, initial])

  const submit = () => {
    const v = value.trim()
    if (!v) return
    onConfirm(v)
  }

  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {label && <label className="label">{label}</label>}
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          className="input"
        />
        <div className="flex justify-end gap-2 mt-5">
          <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={!value.trim()} className="btn-primary disabled:opacity-50">
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
