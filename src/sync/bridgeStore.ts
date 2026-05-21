import { create } from 'zustand'

export type BridgeStatus = 'disabled' | 'connecting' | 'connected' | 'error'

const LS_ENABLED = 'ifs.bridge.enabled'
const LS_URL = 'ifs.bridge.url'

const DEFAULT_URL = 'ws://127.0.0.1:8765/bridge'

function readEnabled(): boolean {
  try {
    return localStorage.getItem(LS_ENABLED) === '1'
  } catch {
    return false
  }
}

function readUrl(): string {
  try {
    return localStorage.getItem(LS_URL) || DEFAULT_URL
  } catch {
    return DEFAULT_URL
  }
}

interface BridgeState {
  /** WebSocket connection lifecycle */
  status: BridgeStatus
  /** Whether THIS tab is the active claimer (i.e., where Claude's calls land) */
  isActive: boolean
  /** Last error message (e.g., from a failed connection or close reason) */
  lastError: string | null
  /** Whether the user has enabled the bridge in Settings */
  enabled: boolean
  /** WebSocket URL */
  url: string

  setStatus: (status: BridgeStatus, lastError?: string | null) => void
  setActive: (isActive: boolean) => void
  setConfig: (cfg: Partial<Pick<BridgeState, 'enabled' | 'url'>>) => void
}

export const useBridgeStore = create<BridgeState>((set) => ({
  status: readEnabled() ? 'connecting' : 'disabled',
  isActive: false,
  lastError: null,
  enabled: readEnabled(),
  url: readUrl(),

  setStatus: (status, lastError = null) => set({ status, lastError }),
  setActive: (isActive) => set({ isActive }),
  setConfig: (cfg) =>
    set((prev) => {
      const next = { ...prev, ...cfg }
      try {
        if ('enabled' in cfg) localStorage.setItem(LS_ENABLED, cfg.enabled ? '1' : '0')
        if ('url' in cfg && typeof cfg.url === 'string') localStorage.setItem(LS_URL, cfg.url)
      } catch {
        // localStorage unavailable (private mode, etc.) — config is in-memory only
      }
      return next
    }),
}))
