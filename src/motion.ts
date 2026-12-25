export type Motion = 'auto' | 'full' | 'off'

/** full: sve; calm: figure klize i sadržaj se pretapa, bez trešnje i konfeta; off: ništa. */
export const motionLevel = (choice: Motion, reduced: boolean) => (choice === 'auto' ? (reduced ? 'calm' : 'full') : choice)

/** Prati izbor u postavkama i postavku uređaja za smanjene animacije. */
export function followMotion(choice: Motion) {
  const query = matchMedia('(prefers-reduced-motion: reduce)')
  const apply = () => { document.documentElement.dataset.motion = motionLevel(choice, query.matches) }
  apply()
  query.addEventListener('change', apply)
  return () => query.removeEventListener('change', apply)
}
