import { useEffect, useState, type ReactNode } from 'react'
import { isIndexedDBAvailable } from '@/lib/browser'

type State = { kind: 'checking' } | { kind: 'ok' } | { kind: 'unavailable'; reason: string }

export default function StorageGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ kind: 'checking' })

  useEffect(() => {
    let cancelled = false
    isIndexedDBAvailable().then((r) => {
      if (cancelled) return
      setState(r.ok ? { kind: 'ok' } : { kind: 'unavailable', reason: r.reason })
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (state.kind === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center text-stone-500 text-sm">
        Loading…
      </div>
    )
  }

  if (state.kind === 'unavailable') {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="max-w-md card p-6">
          <h1 className="font-serif text-xl mb-2">Storage unavailable</h1>
          <p className="text-sm text-stone-600 mb-3">
            This app stores all your data locally using your browser’s IndexedDB. Right now, that storage isn’t accessible.
          </p>
          <p className="text-sm text-stone-600 mb-3">Common reasons:</p>
          <ul className="text-sm text-stone-600 list-disc pl-5 space-y-1 mb-4">
            <li><strong>Safari Private Browsing</strong> (older versions block IndexedDB) — try a regular window.</li>
            <li><strong>Cookies / site data blocked</strong> — allow site data for this origin.</li>
            <li><strong>Storage full</strong> — free up disk space.</li>
            <li><strong>Embedded in a third-party iframe</strong> — open in a top-level tab.</li>
          </ul>
          <p className="text-xs text-stone-400">Diagnostic: {state.reason}</p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
