import { Chess, type Color } from 'chess.js'
import { explain, idea, objects } from './candidates.ts'
import { classify, follow, gain, tactic, worth } from './classify.ts'
import { expected, type Label, type Look, type Row } from './gamereview.ts'
import { mated } from './score.ts'

/** Trener govori samo ono što potvrđuje ploča ili Stockfishova linija; kad razlog nije siguran, rečenice nema. */
export type Threat = { from: string; to: string; text: string }
export type Hint = { text: string; from?: string; to?: string }
export type Result = 'win' | 'loss' | 'draw'

export const weakLabels: Label[] = ['mistake', 'miss', 'blunder']
export const levels = { min: 600, max: 2800, step: 100 }
export const clampLevel = (n: number) => Math.max(levels.min, Math.min(levels.max, Math.round(n / levels.step) * levels.step))

/** Sljedeća partija: jača nakon pobjede bez puno pomoći, slabija nakon poraza. */
export const nextLevel = (rating: number, result: Result, help: number) =>
  clampLevel(rating + (result === 'loss' ? -levels.step : result === 'win' && help <= 3 ? levels.step : 0))

export function positions(path: string[]): string[] {
  const game = new Chess()
  return [game.fen(), ...path.map((san) => game.move(san).after)]
}

const sanOf = (fen: string, uci: string) => follow(fen, [uci])[0]
const pick = (options: string[], seed: number) => options[seed % options.length]
/** „Develops the knight.” kao nastavak rečenice. Trener je protivnik, pa su „your pieces” u opisu igračeva poteza njegove. */
const does = (fen: string, san: string, mine: boolean) => {
  const text = explain(fen, san)
  return text && (mine ? text.replace('your pieces', 'my pieces') : text).replace(/^./, (c) => c.toLowerCase())
}

/** Pozicija u kojoj je igrač „preskočio” potez: što bi protivnik tada napravio, stvarna je prijetnja. */
export function passed(fen: string): string | null {
  const [board, turn, castling, , half, full] = fen.split(' ')
  if (new Chess(fen).inCheck()) return null
  const flipped = `${board} ${turn === 'w' ? 'b' : 'w'} ${castling} - ${half} ${full}`
  try { new Chess(flipped); return flipped } catch { return null }
}

/** `now` je ocjena igrača na potezu, `pass` protivnikova ocjena kad bi igrač preskočio potez. */
export function threatOf(fen: string, now: Look, pass: Look): Threat | null {
  const from = passed(fen)
  const moves = from ? follow(from, pass.pv) : []
  const [first] = moves
  if (!first) return null
  const at = { from: first.from, to: first.to }
  if (pass.cp >= 10000) {
    const n = mated - pass.cp
    return n > 4 ? null : { ...at, text: n === 1 ? `I am threatening ${first.san.replace(/[+#]/, '')}, which is checkmate.` : `I am threatening a forced checkmate, starting with ${first.san}.` }
  }
  const points = gain(moves)
  // U dobivenoj ili izgubljenoj poziciji pješak ne mijenja ništa, pa ni upozorenje ne pomaže.
  if (points < 1 || now.cp + pass.cp < 100 || expected(now.cp) + expected(pass.cp) - 1 < 0.05) return null
  const prize = first.captured && points === worth[first.captured] ? `wins your ${objects[first.captured]} on ${first.to}` : 'wins material'
  return { ...at, text: `I am threatening ${first.san}, which ${prize}.` }
}

/** Druga provjera: i nakon samog poteza dublja linija mora doista osvajati materijal ili matirati. */
export function confirmed(fen: string, threat: Threat, reply: Look): boolean {
  if (reply.cp <= -10000) return true
  const from = passed(fen)!
  const move = new Chess(from).moves({ verbose: true }).find((m) => m.from === threat.from && m.to === threat.to)!
  return !threat.text.includes('checkmate') && gain(follow(from, [move.from + move.to + (move.promotion ?? ''), ...reply.pv])) >= (threat.text.includes('wins your') ? worth[move.captured!] : 1)
}

/** Zašto je potez loš. Prvo što vidi klasifikacija pogrešaka, uz protivnikov najbolji odgovor. */
export function reason(before: string, after: string, mine: Look, reply: Look): string {
  const kind = classify(before, after, mine, reply)
  const answer = sanOf(after, reply.best)
  if (!answer) return ''
  switch (kind) {
    case 'missedMate': return 'You had a forced checkmate here.'
    case 'allowedMate': return mated - reply.cp === 1 ? `It lets me play ${answer.san.replace('#', '')}, which is checkmate.` : `It allows a forced checkmate, starting with ${answer.san}.`
    case 'hanging': return `I can take your ${objects[answer.captured!]} on ${answer.to} with ${answer.san}, and that wins material.`
    case 'badTrade': return `The trade does not work: after ${answer.san} you have lost more than you took.`
    case 'missedFork': return 'You missed a fork that wins material.'
    case 'missedPin': return 'You missed a way to win material along a line.'
    case 'missedDiscovery': return 'You missed a discovered attack that wins material.'
    case 'missedCapture': return 'You missed a chance to win material.'
    case 'thrown': return `You were clearly better, and most of that is gone after ${answer.san}.`
    default: {
      const why = idea(after, answer.san)
      return `My best answer is ${answer.san}${why && `, which ${why}`}.`
    }
  }
}

/** Ocjena igračeva poteza u jednoj do dvije rečenice. `reveal` je lažan dok igrač još može vratiti potez. */
export function verdict(before: string, after: string, row: Row, mine: Look, reply: Look, ply: number, reveal: boolean): string {
  const { san, label } = row
  const what = does(before, san, true)
  const best = sanOf(before, mine.best)?.san
  const why = best ? idea(before, best) : ''
  const better = best && best !== san ? `${best}${why && ` (it ${why})`}` : ''
  if (new Chess(after).isCheckmate()) return `${san} is checkmate. Well played!`
  if (new Chess(before).moves().length === 1) return `${san} was your only legal move.`
  if (weakLabels.includes(label)) return [`${san} is ${label === 'blunder' ? 'a blunder' : label === 'miss' ? 'a missed chance' : 'a mistake'}.`, reason(before, after, mine, reply), reveal && better && `Better was ${better}.`].filter(Boolean).join(' ')
  if (mine.cp >= 10000 && better) return mated - mine.cp === 1 ? `${san} keeps you winning, but ${best} was checkmate at once.` : reply.cp <= -10000 ? `${san} also leads to a forced checkmate.` : `${san} keeps you winning, but ${best} led to a forced checkmate.`
  if (label === 'inaccuracy') return `${san} is a little inaccurate.${better && ` ${better} was stronger.`}`
  if (label === 'good') return `${san} is fine.${better && ` ${better} was slightly more accurate.`}`
  // Oznaka Best vrijedi i za potez koji ishod čuva jednako dobro, ali to nije isto što i prvi izbor.
  if (label === 'best' && better) return `${san} is just as good as my first choice, ${better}.`
  const praise = {
    book: `${san} is a known opening move.`,
    brilliant: `Brilliant! ${san} gives up material, and it works.`,
    great: `Great move! Everything other than ${san} was clearly weaker.`,
    best: pick([`${san} is the best move.`, `Exactly right, ${san}.`, `${san}, just what I would play.`], ply),
    excellent: pick([`${san} is an excellent move.`, `Very good, ${san}.`], ply),
  }[label as 'book']
  return what ? `${praise} It ${what}` : praise
}

/** Što je trener upravo odigrao. Vlastitu pogrešku prizna, ali ne kaže kako je kazniti. */
export function ownMove(before: string, row: Row): string {
  const what = does(before, row.san, false)
  const text = what ? `I played ${row.san}. It ${what}` : `I played ${row.san}.`
  return weakLabels.includes(row.label) ? `${text} That was a mistake. Can you see how to use it?` : text
}

/** Tri koraka pomoći: cilj, figura, potez. */
export function hints(fen: string, look: Look, threat: Threat | null): Hint[] {
  const game = new Chess(fen)
  const line = follow(fen, look.pv.length ? look.pv : [look.best])
  const [move] = line
  if (!move) return []
  const kind = tactic(fen, line)
  const quiet = !move.captured && !move.promotion && !/[+#]/.test(move.san)
  const goal = look.cp >= 10000 ? `You have a forced checkmate${mated - look.cp === 1 ? ' in one move' : ` in ${mated - look.cp} moves`}. ${/[+#]/.test(move.san) ? 'Look at every check.' : 'It starts with a move that is not a check.'}`
    : game.inCheck() ? 'You are in check. Compare every way out before you choose.'
    : kind === 'missedFork' ? 'You can attack two things at once.'
    : kind === 'missedPin' ? 'Look along the lines: something valuable stands behind another piece.'
    : kind === 'missedDiscovery' ? 'Move one piece out of the way of another.'
    : gain(line) >= 2 ? `You can win material. ${move.captured ? 'Look at every capture.' : 'The first move is not a capture.'}`
    : threat ? `Remember: ${threat.text}`
    : move.isKingsideCastle() || move.isQueensideCastle() ? 'Think about the safety of your king.'
    : move.promotion ? 'One of your pawns has reached its goal.'
    : move.captured ? 'There is a capture worth playing.'
    : !quiet ? 'There is a useful check.'
    : idea(fen, move.san).startsWith('develops') ? 'One of your pieces is still at home. Bring it into the game.'
    : move.piece === 'p' ? 'A pawn move is best here.'
    : 'Look for a quiet move that puts one of your pieces on a better square.'
  const why = idea(fen, move.san)
  return [
    { text: goal },
    { text: `Look at your ${objects[move.piece]} on ${move.from}.`, from: move.from, to: move.from },
    { text: `I suggest ${move.san}${why && `. It ${why}`}.`, from: move.from, to: move.to },
  ]
}

export function resultOf(game: Chess, side: Color, resigned: boolean): { result: Result; text: string } | null {
  if (resigned) return { result: 'loss', text: 'You resigned.' }
  if (game.isCheckmate()) return game.turn() === side ? { result: 'loss', text: 'Checkmate. I won this one.' } : { result: 'win', text: 'Checkmate. You won!' }
  if (!game.isGameOver()) return null
  return { result: 'draw', text: game.isStalemate() ? 'Stalemate, so the game is a draw.' : game.isInsufficientMaterial() ? 'Neither side can give mate, so the game is a draw.' : game.isThreefoldRepetition() ? 'The same position came up three times, so the game is a draw.' : 'The game is a draw by the fifty-move rule.' }
}

const letters: Record<string, string> = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' }
/** Za čitanje naglas: „Nxe5+” postaje „knight takes e5, check”. */
export function spoken(text: string): string {
  return text.replace(/O-O-O/g, 'castling queenside').replace(/O-O/g, 'castling kingside')
    .replace(/\b([NBRQK])?([a-h]?[1-8]?)(x)?([a-h][1-8])(?:=([NBRQ]))?([+#])?/g, (_, piece, from, takes, to, promoted, sign) =>
      [piece && letters[piece], from, takes && 'takes', to].filter(Boolean).join(' ') + (promoted ? `, promoting to a ${letters[promoted]}` : '') + (sign === '+' ? ', check' : sign === '#' ? ', checkmate' : ''))
}

