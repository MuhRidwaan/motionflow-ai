export interface StorageSupport {
  canCheckPersistence: boolean
  canRequestPersistence: boolean
  canEstimate: boolean
}

export interface StorageSnapshot {
  support: StorageSupport
  persisted: boolean | null
  usage: number | null
  quota: number | null
}

export interface PersistentStorageResult {
  supported: boolean
  granted: boolean
  persisted: boolean | null
}

function getStorageManager(): StorageManager | null {
  if (typeof navigator === "undefined" || !navigator.storage) {
    return null
  }

  return navigator.storage
}

function toByteCount(value: number | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null
}

export function getStorageSupport(): StorageSupport {
  const manager = getStorageManager()

  return {
    canCheckPersistence:
      manager !== null &&
      typeof manager.persisted === "function" &&
      typeof manager.persist === "function",
    canRequestPersistence:
      manager !== null && typeof manager.persist === "function",
    canEstimate: manager !== null && typeof manager.estimate === "function",
  }
}

/**
 * Reads the browser's current persistence state and storage estimate. Every
 * capability is optional, so a missing or rejected API returns null instead of
 * making the media page fail.
 */
export async function readStorageSnapshot(): Promise<StorageSnapshot> {
  const manager = getStorageManager()
  const support = getStorageSupport()

  if (!manager) {
    return {
      support,
      persisted: null,
      usage: null,
      quota: null,
    }
  }

  let persisted: boolean | null = null

  if (support.canCheckPersistence) {
    try {
      persisted = await manager.persisted()
    } catch {
      persisted = null
    }
  }

  let usage: number | null = null
  let quota: number | null = null

  if (support.canEstimate) {
    try {
      const estimate = await manager.estimate()
      usage = toByteCount(estimate.usage)
      quota = toByteCount(estimate.quota)
    } catch {
      usage = null
      quota = null
    }
  }

  return { support, persisted, usage, quota }
}

/**
 * Asks the browser for persistent storage. The returned `persisted` value is
 * read back from the browser because a granted request is still not a guarantee
 * that the origin is currently marked as persistent.
 */
export async function requestPersistentStorage(): Promise<PersistentStorageResult> {
  const manager = getStorageManager()

  if (!manager || typeof manager.persist !== "function") {
    return { supported: false, granted: false, persisted: null }
  }

  const granted = await manager.persist()
  let persisted: boolean | null = granted

  if (typeof manager.persisted === "function") {
    try {
      persisted = await manager.persisted()
    } catch {
      persisted = null
    }
  }

  return { supported: true, granted, persisted }
}
