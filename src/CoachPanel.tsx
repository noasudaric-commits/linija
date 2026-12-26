import Badge from './Badge.tsx'
import { levels } from './coach.ts'
import { ask } from './dialog'
import { follow } from './classify.ts'
import { summary } from './gamereview.ts'
import Icon from './Icon.tsx'
import LineMoves from './LineMoves.tsx'
import type { Peek } from './peek.ts'
import type { Coach, Settings } from './useCoach.ts'

export const coachName = 'Coach Pip'

/** Pip: pješak koji je naučio druge. Vlastiti crtež; izraz prati ono što govori. */
export function Pip({ mood }: { mood: 'calm' | 'happy' | 'worried' }) {
  const mouth = { calm: 'M27 30.500q5 2.500 10 0', happy: 'M25.500 29q6.500 7.500 13 0', worried: 'M27.500 32.500q4.500-3.500 9 0' }[mood]
  const brows = { calm: 'M22.500 17.500q3-1.500 6 0M35.500 17.500q3-1.500 6 0', happy: 'M22 16.500q3.500-2.500 7 0M35 16.500q3.500-2.500 7 0', worried: 'M22.500 18l6-2.500M35.500 15.500l6 2.500' }[mood]
  return (
    <svg className="pip" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M22 42h20l6 15c.7 1.800-.4 3-2.200 3H18.200c-1.800 0-2.900-1.200-2.200-3z" fill="#c9a466" />
      <path d="M42 42l6 15c.7 1.800-.4 3-2.200 3H38z" fill="#a98347" />
      <circle cx="32" cy="24" r="16" fill="#e3c48c" />
      <path d="M32 8a16 16 0 0 1 0 32 22 22 0 0 0 0-32z" fill="#d2ae71" />
      <rect x="17" y="38" width="30" height="6" rx="3" fill="#8a6433" />
      <path d="M29 44l3 7 3-7z" fill="#5b3f20" />
      <g fill="none" stroke="#3b2814" strokeWidth="2" strokeLinecap="round">
        <circle cx="25.500" cy="23.500" r="5" /><circle cx="38.500" cy="23.500" r="5" /><path d="M30.500 23q1.500-1.200 3 0" />
        <path d={brows} /><path d={mouth} />
      </g>
      <circle cx="25.500" cy="24" r="1.900" fill="#3b2814" /><circle cx="38.500" cy="24" r="1.900" fill="#3b2814" />
    </svg>
  )
}

const options: [Exclude<keyof Settings, 'rating' | 'adapt'>, string][] = [
  ['stop', 'Stop me when I make a mistake'], ['threats', 'Threat arrows (red)'], ['suggest', 'Suggestion arrows (blue)'], ['bar', 'Evaluation bar'], ['engine', 'Engine: evaluation and best moves'], ['voice', 'Read aloud'],
]

function Options({ coach }: { coach: Coach }) {
  return <details className="session"><summary>Coach settings</summary>
    {options.map(([key, label]) => (key !== 'voice' || 'speechSynthesis' in window) && <label className="check" key={key}><input type="checkbox" checked={coach.settings[key]} onChange={(e) => coach.change({ [key]: e.target.checked })} />{label}</label>)}
  </details>
}

type Props = { coach: Coach; fen: string; onPeek: (peek: Peek | null) => void; onReview: () => void }

export default function CoachPanel({ coach, fen, onPeek, onReview }: Props) {
  const { settings, game, over, held, hint, step, refutation } = coach
  if (coach.setup) {
    const at = settings.rating
    const start = async (side: 'w' | 'b') => { if (game && !over && game.path.length && await ask('Start a new game? The game in progress will be lost.', ['New game', 'Cancel']) !== 'New game') return; coach.start(side) }
    return (
      <section className="variation-panel coach" aria-label="Play coach">
        <div className="says"><Pip mood="calm" /><div className="bubble"><p>Hi, I am Pip. We play a game and I tell you what each move does, warn you about my threats and stop you when something goes wrong.</p></div></div>
        <h3>My strength</h3>
        <div className="stepper"><button type="button" aria-label="Weaker" disabled={at <= levels.min} onClick={() => coach.change({ rating: at - levels.step })}>−</button><b aria-live="polite">about {at}</b><button type="button" aria-label="Stronger" disabled={at >= levels.max} onClick={() => coach.change({ rating: at + levels.step })}>+</button></div>
        <label className="check"><input type="checkbox" checked={settings.adapt} onChange={(e) => coach.change({ adapt: e.target.checked })} />Adjust to me after every game</label>
        <h3>Your colour</h3>
        <div className="move-toolbar colours">
          <button type="button" className="primary" onClick={() => void start('w')}>Play White</button>
          <button type="button" onClick={() => void start(Math.random() < 0.5 ? 'w' : 'b')}>Random</button>
          <button type="button" onClick={() => void start('b')}>Play Black</button>
        </div>
        {game && !over && game.path.length > 0 && <button type="button" className="quiet" onClick={() => coach.choose(false)}>Continue the current game</button>}
        <Options coach={coach} />
        <p className="saved">Strengths are approximate.</p>
      </section>
    )
  }
  const played = summary(coach.rows, coach.side)
  return (
    <section className="variation-panel coach" aria-label="Play coach">
      <div className="says">
        <Pip mood={coach.mood} />
        <div className="bubble" aria-live="polite">
          {coach.said.map((text) => <p key={text} className={coach.now.length || hint ? 'earlier' : undefined}>{coach.badge && <Badge label={coach.badge.label} />}<span>{text}</span></p>)}
          {!hint && coach.now.map((text) => <p key={text}>{text}</p>)}
          {hint && <p><b>{hint.text}</b></p>}
          {coach.busy && <p className="earlier">{coach.known ? 'Let me think…' : coach.path.length ? 'Looking at the position…' : 'One moment…'}</p>}
        </div>
      </div>
      {coach.problem && <div className="notice"><p>Stockfish did not answer.</p><button type="button" onClick={coach.retry}>Try again</button></div>}
      {held && refutation && <>
        {refutation.look.pv.length > 0 && <div className="best-line"><small>What happens</small><LineMoves on={fen} from={refutation.from} line={follow(refutation.from, refutation.look.pv).slice(0, 5).map((m) => m.san)} onPeek={onPeek} /></div>}
        <div className="move-toolbar"><button type="button" className="primary" onClick={coach.takeBack}>Take it back</button><button type="button" onClick={coach.playOn}>Play on</button></div>
      </>}
      {!held && !over && <div className="move-toolbar tools">
        <button type="button" className="primary" disabled={!coach.myTurn || !coach.steps || step >= coach.steps} onClick={coach.ask}><Icon name="lesson" />{step === 0 ? 'Hint' : step === 1 ? 'Which piece?' : 'Show the move'}</button>
        <button type="button" disabled={!coach.myTurn || coach.path.length < 2} onClick={coach.undo}><Icon name="undo" />Undo</button>
        <button type="button" onClick={async () => { if (await ask('Resign this game?', ['Resign', 'Cancel']) === 'Resign') coach.resign() }}>Resign</button>
      </div>}
      {over && <>
        {coach.rows.length > 1 && <dl className="facts"><div><dt>Accuracy</dt><dd>{played.accuracy.toFixed(0)}%</dd></div><div><dt>Best moves</dt><dd>{(played.counts.best ?? 0) + (played.counts.great ?? 0) + (played.counts.brilliant ?? 0)}</dd></div><div><dt>Help used</dt><dd>{game!.help}</dd></div></dl>}
        {settings.adapt && <p>{coach.next > game!.rating ? `Next time I will play a little stronger, about ${coach.next}.` : coach.next < game!.rating ? `Next time I will go easier on you, about ${coach.next}.` : `I will stay at about ${coach.next} for the next game.`}</p>}
        <div className="move-toolbar">
          <button type="button" className="primary" onClick={() => coach.choose(true)}>New game</button>
          {coach.path.length > 1 && <button type="button" onClick={onReview}>Review this game</button>}
          {coach.path.length > 0 && !game!.resigned && <button type="button" onClick={coach.path.length % 2 === (coach.side === 'w' ? 1 : 0) ? coach.takeBack : coach.undo}>Undo</button>}
        </div>
      </>}
      {!over && <button type="button" className="quiet" onClick={() => coach.choose(true)}>New game</button>}
      <Options coach={coach} />
    </section>
  )
}
