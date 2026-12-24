import type { Variations } from './variations.ts'
import type { Repertoire, RepertoireSide, RepertoireWorkspace } from './repertoireStorage.ts'

// Aktivni repertoar svake boje živi u `repertoires`, ostali čekaju u `others`. Tako stare kopije i starije verzije i dalje rade.
export type Parked = { name: string; side: RepertoireSide; repertoire: Repertoire }

export const nameOf = (ws: RepertoireWorkspace, side: RepertoireSide) => ws.names?.[side] ?? 'Glavni repertoar'

/** Svi repertoari jedne boje; prvi je aktivni. */
export function repertoiresOf(ws: RepertoireWorkspace, side: RepertoireSide): Parked[] {
  return [{ name: nameOf(ws, side), side, repertoire: ws.repertoires[side] }, ...(ws.others ?? []).filter((o) => o.side === side)]
}

function activate(ws: RepertoireWorkspace, next: Parked, others: Parked[]): RepertoireWorkspace {
  return {
    ...ws, activeSide: next.side, others,
    names: { ...ws.names, [next.side]: next.name },
    repertoires: { ...ws.repertoires, [next.side]: next.repertoire },
  }
}

export function selectRepertoire(ws: RepertoireWorkspace, side: RepertoireSide, index: number): RepertoireWorkspace {
  const list = repertoiresOf(ws, side)
  const next = list[index]
  if (!next || !index) return { ...ws, activeSide: side }
  return activate(ws, next, [...(ws.others ?? []).filter((o) => o !== next), list[0]])
}

export function addRepertoire(ws: RepertoireWorkspace, side: RepertoireSide, name: string): RepertoireWorkspace {
  return activate(ws, { name, side, repertoire: { history: [], variations: {} } }, [...(ws.others ?? []), repertoiresOf(ws, side)[0]])
}

export function renameRepertoire(ws: RepertoireWorkspace, side: RepertoireSide, name: string): RepertoireWorkspace {
  return { ...ws, names: { ...ws.names, [side]: name } }
}

/** Briše aktivni repertoar; na njegovo mjesto dolazi onaj koji je prije njega bio otvoren. */
export function removeRepertoire(ws: RepertoireWorkspace, side: RepertoireSide): RepertoireWorkspace {
  const next = repertoiresOf(ws, side).slice(1).at(-1)
  return next ? activate(ws, next, (ws.others ?? []).filter((o) => o !== next)) : ws
}

/** Gotov repertoar uvijek dolazi zasebno. Samo ako je otvoreni posve prazan, puni se on. */
export function addStarter(ws: RepertoireWorkspace, side: RepertoireSide, name: string, variations: Variations): RepertoireWorkspace {
  const taken = repertoiresOf(ws, side).map((r) => r.name)
  const free = taken.includes(name) ? `${name} (${taken.filter((n) => n.startsWith(name)).length + 1})` : name
  const empty = !Object.keys(ws.repertoires[side].variations).length
  const next = empty ? renameRepertoire(ws, side, free) : addRepertoire(ws, side, free)
  return { ...next, activeSide: side, repertoires: { ...next.repertoires, [side]: { ...next.repertoires[side], history: [], variations } } }
}
