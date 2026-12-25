import { Chess } from 'chess.js'
import { readMarks, type Mark } from './marks.ts'
import type { Variations } from './variations'

export const storageKey = 'sah-app:repertoire'

export interface Repertoire {
  history: string[]
  variations: Variations
  notes?: Record<string, string>
  /** Oznake uz poteze (!, ?, !? …), po istom ključu kao bilješke. */
  marks?: Record<string, Mark>
  chapters?: { name: string; path: string[] }[]
}

export type RepertoireSide = 'w' | 'b'

export interface RepertoireWorkspace {
  activeSide: RepertoireSide
  repertoires: Record<RepertoireSide, Repertoire>
  names?: Partial<Record<RepertoireSide, string>>
  others?: { name: string; side: RepertoireSide; repertoire: Repertoire }[]
}

export function emptyWorkspace(): RepertoireWorkspace {
  return {
    activeSide: 'w',
    repertoires: {
      w: { history: [], variations: {} },
      b: { history: [], variations: {} },
    },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateVariations(value: unknown, game: Chess): value is Variations {
  if (!isRecord(value)) return false

  for (const [san, children] of Object.entries(value)) {
    const move = game.move(san, { strict: true })
    const valid = move.san === san && validateVariations(children, game)
    game.undo()
    if (!valid) return false
  }

  return true
}

function parseRepertoire(snapshot: unknown): Repertoire {
  if (
    !isRecord(snapshot) ||
    !Array.isArray(snapshot.history) ||
    !validateVariations(snapshot.variations, new Chess())
  ) {
    throw new Error('Invalid saved repertoire format.')
  }

  const history: string[] = []
  let branch = snapshot.variations
  for (const san of snapshot.history) {
    if (typeof san !== 'string' || !Object.hasOwn(branch, san)) {
      throw new Error('The saved position is missing from the repertoire.')
    }
    history.push(san)
    branch = branch[san]
  }

  const result: Repertoire = { history, variations: snapshot.variations }
  const { notes, chapters } = snapshot
  if (notes !== undefined) {
    if (!isRecord(notes) || !Object.values(notes).every((v) => typeof v === 'string')) throw new Error('Invalid notes.')
    result.notes = notes as Record<string, string>
  }
  const marks = readMarks(snapshot.marks)
  if (marks) result.marks = marks
  if (chapters !== undefined) {
    const valid = Array.isArray(chapters) && chapters.every((c) => isRecord(c) && typeof c.name === 'string' &&
      Array.isArray(c.path) && c.path.every((san) => typeof san === 'string'))
    if (!valid) throw new Error('Invalid chapters.')
    result.chapters = chapters as Repertoire['chapters']
  }
  return result
}

export function readWorkspace(storage: Pick<Storage, 'getItem'>): RepertoireWorkspace {
  const raw = storage.getItem(storageKey)
  return raw === null ? emptyWorkspace() : parseWorkspace(raw)
}

export function parseWorkspace(raw: string): RepertoireWorkspace {
  const snapshot: unknown = JSON.parse(raw)
  if (!isRecord(snapshot)) throw new Error('Invalid saved repertoire format.')

  if (snapshot.version === 1) {
    const workspace = emptyWorkspace()
    workspace.repertoires.w = parseRepertoire(snapshot)
    return workspace
  }

  if (
    snapshot.version !== 2 ||
    (snapshot.activeSide !== 'w' && snapshot.activeSide !== 'b') ||
    !isRecord(snapshot.repertoires)
  ) {
    throw new Error('Unknown saved repertoire format.')
  }

  const workspace: RepertoireWorkspace = {
    activeSide: snapshot.activeSide,
    repertoires: {
      w: parseRepertoire(snapshot.repertoires.w),
      b: parseRepertoire(snapshot.repertoires.b),
    },
  }
  const { names, others } = snapshot
  if (names !== undefined) {
    if (!isRecord(names) || !Object.values(names).every((v) => typeof v === 'string')) throw new Error('Invalid repertoire names.')
    workspace.names = names
  }
  if (others !== undefined) {
    if (!Array.isArray(others)) throw new Error('Invalid repertoire list.')
    workspace.others = others.map((o: unknown) => {
      if (!isRecord(o) || typeof o.name !== 'string' || (o.side !== 'w' && o.side !== 'b')) throw new Error('Invalid repertoire list.')
      return { name: o.name, side: o.side, repertoire: parseRepertoire(o.repertoire) }
    })
  }
  return workspace
}

export function saveWorkspace(storage: Pick<Storage, 'setItem'>, workspace: RepertoireWorkspace) {
  storage.setItem(storageKey, serializeWorkspace(workspace))
}

export function serializeWorkspace(workspace: RepertoireWorkspace): string {
  return JSON.stringify({ version: 2, ...workspace })
}

