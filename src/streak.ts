import { streakKey } from './backup.ts'

export type Streak = { day: string; days: number; lines: number }

/** Broji odvježbane linije i uzastopne dane vježbe. */
export function nextStreak(old: Streak | null, today: Date): Streak {
  const key = (d: Date) => d.toDateString()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const days = old?.day === key(today) ? old.days : old?.day === key(yesterday) ? old.days + 1 : 1
  return { day: key(today), days, lines: (old?.lines ?? 0) + 1 }
}

export function recordLine(): Streak {
  let old: Streak | null = null
  try { old = JSON.parse(localStorage.getItem(streakKey) ?? 'null') } catch { /* počinje ispočetka */ }
  const next = nextStreak(old, new Date())
  try { localStorage.setItem(streakKey, JSON.stringify(next)) } catch { /* samo prikaz */ }
  return next
}
