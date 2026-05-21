import { useEffect, useRef } from 'react'
import Modal from './Modal'

export default function ConfirmDialog({
  open,
  title = 'Are you sure?',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title?: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const confirmRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (open) setTimeout(() => confirmRef.current?.focus(), 0)
  }, [open])

  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="text-sm text-stone-700 whitespace-pre-wrap mb-5">{message}</p>
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="btn-ghost">{cancelLabel}</button>
        <button
          ref={confirmRef}
          onClick={onConfirm}
          className={destructive ? 'btn border border-red-300 text-red-700 hover:bg-red-100' : 'btn-primary'}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
