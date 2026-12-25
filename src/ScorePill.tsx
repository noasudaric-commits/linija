import { scoreText, showScore } from './score.ts'

/** Svijetla pločica kad je bolji bijeli, tamna kad je bolji crni. `cp` je iz perspektive bijelog. */
export default function ScorePill({ cp }: { cp: number }) {
  return <span className="eval-pill" data-black={cp <= -5 || undefined} role="img" aria-label={scoreText(cp)} title={scoreText(cp)}>{showScore(cp)}</span>
}
