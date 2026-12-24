export interface Variations {
  [san: string]: Variations
}

export function continuations(root: Variations, path: readonly string[]): Variations {
  return path.reduce((branch, san) => branch[san], root)
}

export function addMove(root: Variations, path: readonly string[], san: string): Variations {
  const [first, ...rest] = path
  if (first === undefined) {
    return Object.hasOwn(root, san) ? root : { ...root, [san]: {} }
  }

  const branch = root[first]
  const updated = addMove(branch, rest, san)
  return updated === branch ? root : { ...root, [first]: updated }
}


export function removeMove(root: Variations, path: readonly string[]): Variations {
  const [first, ...rest] = path
  if (first === undefined) return root

  const next = { ...root }
  if (rest.length === 0) delete next[first]
  else next[first] = removeMove(root[first], rest)
  return next
}

export function countMoves(root: Variations): number {
  return Object.values(root).reduce((sum, children) => sum + 1 + countMoves(children), 0)
}

export function hasPath(root: Variations, path: readonly string[]): boolean {
  let node = root
  return path.every((san) => Object.hasOwn(node, san) && Boolean((node = node[san])))
}
