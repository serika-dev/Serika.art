/**
 * Serika staff directory client.
 *
 * Staff for every Serika product are managed on serika.moe (Admin → Staff). This product reads
 * its staff from there and no longer decides staff on its own:
 *
 *   GET https://serika.moe/api/internal/staff/art   (Authorization: Bearer SERIKA_STAFF_KEY)
 *
 * The list is cached in memory for 60 s. When a refresh fails the last good list keeps being used
 * for up to 24 h; after that nobody is staff until the directory answers again. Only when the
 * directory has never loaded in this process (unreachable, or SERIKA_STAFF_KEY unset) do callers
 * fall back to the product's old local staff check, so an outage or missing config never locks
 * everyone out. Once a list has loaded, the list is the only source.
 */

export const STAFF_PRODUCT = 'art'
export const STAFF_ADMIN_URL = 'https://serika.moe/admin/staff'
export const STAFF_MANAGED_MESSAGE = `Staff are managed on serika.moe — ${STAFF_ADMIN_URL}`

export type StaffAccess = { roles: string[]; permissions: string[] }
export type StaffMember = StaffAccess & { accountsId: string; email: string | null; username: string | null }
export type StaffDirectory = {
  members: Map<string, StaffMember>
  /** When this list was fetched (ms). */
  fetchedAt: number
  /** Changes only when who is staff, or what they may do, changes. */
  signature: string
}

const FRESH_MS = 60_000
const STALE_MS = 24 * 60 * 60_000
const TIMEOUT_MS = 5_000

let now = () => Date.now()
let directory: StaffDirectory | null = null
let lastAttempt = -Infinity
let inflight: Promise<void> | null = null
const warned = new Set<string>()

function warnOnce(key: string, message: string) {
  if (warned.has(key)) return
  warned.add(key)
  console.warn(`[serika-staff] ${message}`)
}

export function staffDirectoryUrl() {
  return process.env.SERIKA_STAFF_URL || `https://serika.moe/api/internal/staff/${STAFF_PRODUCT}`
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

async function refresh() {
  const key = process.env.SERIKA_STAFF_KEY
  if (!key) {
    warnOnce('no-key', 'SERIKA_STAFF_KEY is not set, so the staff directory cannot be read.')
    return
  }
  try {
    const res = await fetch(staffDirectoryUrl(), {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })
    if (!res.ok) throw new Error(res.status === 401 ? 'HTTP 401 (check SERIKA_STAFF_KEY)' : `HTTP ${res.status}`)
    const body = (await res.json()) as { staff?: unknown }
    if (!body || !Array.isArray(body.staff)) throw new Error('unexpected response')
    const members = new Map<string, StaffMember>()
    for (const s of body.staff as Record<string, unknown>[]) {
      if (!s || typeof s.accountsId !== 'string' || !s.accountsId) continue
      members.set(s.accountsId, {
        accountsId: s.accountsId,
        email: typeof s.email === 'string' ? s.email : null,
        username: typeof s.username === 'string' ? s.username : null,
        roles: strings(s.roles),
        permissions: strings(s.permissions),
      })
    }
    const signature = JSON.stringify([...members.values()].map((m) => [m.accountsId, [...m.roles].sort(), [...m.permissions].sort()]).sort())
    directory = { members, fetchedAt: now(), signature }
    warned.clear()
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e)
    warnOnce(
      directory ? 'refresh-failed' : 'never-loaded',
      directory
        ? `Could not refresh the staff directory (${reason}); using the last good list.`
        : `Could not load the staff directory (${reason}); using the local staff check until it loads.`,
    )
  }
}

/**
 * The current staff directory, or null when it has never loaded in this process (callers then
 * fall back to their local staff check). A list older than 24 h comes back empty: nobody is staff.
 */
export async function getStaffDirectory(): Promise<StaffDirectory | null> {
  const t = now()
  const due = !directory || t - directory.fetchedAt >= FRESH_MS
  if (due && !inflight && t - lastAttempt >= FRESH_MS) {
    lastAttempt = t
    inflight = refresh().finally(() => {
      inflight = null
    })
  }
  // With a list in hand, refresh in the background; without one, wait for the first load.
  if (!directory && inflight) await inflight
  if (!directory) return null
  if (now() - directory.fetchedAt > STALE_MS) {
    warnOnce('expired', 'The staff directory has not loaded for over 24 hours; nobody is staff until it does.')
    return { members: new Map(), fetchedAt: directory.fetchedAt, signature: '[]' }
  }
  return directory
}

/**
 * Someone's staff access: what the directory says (null = not staff). Only when the directory has
 * never loaded is `fallback` (the product's old local check) asked instead.
 */
export async function getStaffAccess(
  accountsId: string | null | undefined,
  fallback?: () => StaffAccess | null | Promise<StaffAccess | null>,
): Promise<StaffAccess | null> {
  const dir = await getStaffDirectory()
  if (!dir) return fallback ? ((await fallback()) ?? null) : null
  if (!accountsId) return null
  const m = dir.members.get(accountsId)
  return m ? { roles: m.roles, permissions: m.permissions } : null
}

/** True when `access` includes `permission`; `'*'` grants every permission. */
export function hasStaffPermission(access: StaffAccess | null | undefined, permission: string) {
  return !!access && (access.permissions.includes('*') || access.permissions.includes(permission))
}

/** Full access: the admin role, or `'*'`. */
export function isStaffAdmin(access: StaffAccess | null | undefined) {
  return !!access && (access.roles.includes('admin') || access.permissions.includes('*'))
}

/** For tests only: forget the loaded list and optionally swap the clock. */
export function __resetStaffDirectory(clock: () => number = () => Date.now()) {
  now = clock
  directory = null
  lastAttempt = -Infinity
  inflight = null
  warned.clear()
}
