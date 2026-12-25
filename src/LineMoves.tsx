import { peekable, type Peek } from './peek.ts'

type Props = { on: string; from: string; line: string[]; onPeek: (peek: Peek | null) => void; onPlay?: (line: string[]) => void }

/** Niz poteza: prijelaz pokazuje poziciju nakon poteza, a klik odigra liniju do njega. */
export default function LineMoves({ on, from, line, onPeek, onPlay }: Props) {
  const [, turn, , , , start] = from.split(' ')
  return (
    <span className="line-moves">
      {line.map((san, i) => {
        const ply = i + (turn === 'b' ? 1 : 0)
        const number = Number(start) + Math.floor(ply / 2)
        return (
          <button type="button" key={i} onClick={() => { onPeek(null); onPlay?.(line.slice(0, i + 1)) }} {...peekable(() => onPeek({ on, from, line: line.slice(0, i + 1) }), () => onPeek(null))}>
            {(ply % 2 === 0 || !i) && <small>{number}{ply % 2 ? '…' : '.'}</small>}{san}
          </button>
        )
      })}
    </span>
  )
}
