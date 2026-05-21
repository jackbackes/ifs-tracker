// Cross-browser helpers — Chrome, Edge, Safari, Firefox.

export async function isIndexedDBAvailable(): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (typeof indexedDB === 'undefined') {
    return { ok: false, reason: 'indexedDB-not-defined' }
  }
  // Safari Private Browsing (older) and storage-locked-down contexts
  // throw or return null when opening. Probe with a no-op DB.
  try {
    const probe = await new Promise<IDBDatabase | null>((resolve, reject) => {
      const req = indexedDB.open('__ifs_probe__', 1)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error ?? new Error('unknown'))
      req.onblocked = () => reject(new Error('blocked'))
      // Some Safari versions never fire either event in private mode.
      setTimeout(() => reject(new Error('timeout')), 1500)
    })
    if (probe) {
      probe.close()
      try { indexedDB.deleteDatabase('__ifs_probe__') } catch {}
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, reason: (e as Error).message || 'open-failed' }
  }
}

/**
 * Trigger a file download cross-browser.
 * Safari historically requires the anchor to be in the DOM before .click().
 */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  // Safari requires the element to be attached to the document.
  document.body.appendChild(a)
  a.click()
  // Give Safari a tick to start the download before tearing things down.
  setTimeout(() => {
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }, 0)
}

/** Detect Safari (including iOS) — used for nuanced behavior, not feature-gating. */
export function isSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return /^((?!chrome|android).)*safari/i.test(ua)
}
