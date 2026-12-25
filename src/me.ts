import { accountKey } from './account.ts'
import type { Site } from './games.ts'

export type Me = { user: string; site: Site }
export const meKey = 'linija:me'
type Read = Pick<Storage, 'getItem'>
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const valid = (m: Partial<Me> | null): m is Me => typeof m?.user === 'string' && m.user.trim() !== '' && (m.site === 'Lichess' || m.site === 'Chess.com')

/** Vlastita imena: ona koja si potvrdio i povezani Lichess račun. Tuđa imena koja pregledavaš ne ulaze. */
export function readMe(storage: Read): Me[] {
  let saved: Me[] = []
  try { const list = JSON.parse(storage.getItem(meKey) ?? '[]'); if (Array.isArray(list)) saved = list.filter(valid) } catch { /* nema potvrđenih */ }
  const account = storage.getItem(accountKey)
  return account && !saved.some((m) => m.site === 'Lichess' && same(m.user, account)) ? [{ user: account, site: 'Lichess' }, ...saved] : saved
}

export const isMe = (list: Me[], user: string) => list.some((m) => same(m.user, user))

/** Povezuje jedno ime po stranici; prazno ime ga odspaja. */
export function linkMe(storage: Read & Pick<Storage, 'setItem'>, site: Site, user: string): Me[] {
  let saved: Me[] = []
  try { const list = JSON.parse(storage.getItem(meKey) ?? '[]'); if (Array.isArray(list)) saved = list.filter(valid) } catch { /* nema potvrđenih */ }
  const rest = saved.filter((m) => m.site !== site)
  storage.setItem(meKey, JSON.stringify(user.trim() ? [...rest, { user: user.trim(), site }] : rest))
  return readMe(storage)
}
