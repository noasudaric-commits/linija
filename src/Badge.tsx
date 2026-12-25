import type { ReactNode } from 'react'
import { labels, type Label } from './gamereview.ts'

const dot = (x: number, y = 17.1) => <circle key={x} cx={x} cy={y} r="1.55" fill="#fff" stroke="none" />
const bang = (x: number) => <path key={x} d={`M${x} 6.6v6.4`} />
const ask = (x: number) => <path key={x} d={`M${x - 2.4} 8.7a2.450 2.450 0 1 1 3.700 2.100c-.9.5-1.300 1-1.300 2.200`} />

/** Vlastiti crteži na mreži 24 × 24; znakovi !!, ! i ? uobičajeni su u šahovskoj notaciji. */
const signs: Record<Label, ReactNode> = {
  brilliant: [bang(9), dot(9), bang(15), dot(15)],
  great: [bang(12), dot(12)],
  best: <path d="M12 6.200l1.750 3.700 4.050.5-3 2.800.8 4-3.600-2-3.600 2 .8-4-3-2.800 4.050-.5z" fill="#fff" strokeWidth="1.200" />,
  excellent: <path d="M7.500 12.300l4.500-4.500 4.500 4.500M7.500 17l4.500-4.500 4.500 4.500" />,
  good: <path d="M7.300 12.500l3.200 3.300 6.200-7" />,
  book: <path d="M12 8.600c-1.500-1.100-3.300-1.400-5.200-1.300v8.600c1.900-.1 3.700.2 5.200 1.300 1.500-1.100 3.300-1.400 5.200-1.300V7.300c-1.900-.1-3.700.2-5.200 1.300zm0 0v8.500" strokeWidth="1.700" />,
  inaccuracy: [ask(9), dot(9), bang(15.800), dot(15.800)],
  mistake: [ask(12), dot(12)],
  miss: <path d="M8.300 8.300l7.400 7.400m0-7.400l-7.400 7.400" />,
  blunder: [ask(8.600), dot(8.600), ask(15.400), dot(15.400)],
}

export default function Badge({ label, className = '' }: { label: Label; className?: string }) {
  const [, name, color] = labels[label]
  return (
    <svg className={`mark ${className}`} viewBox="0 0 24 24" role="img" aria-label={name}>
      <title>{name}</title>
      <circle cx="12" cy="12" r="11" fill={color} />
      <path d="M2.200 9.500a10.100 10.100 0 0 1 19.600 0" fill="none" stroke="#fff" strokeOpacity=".32" strokeWidth="1" strokeLinecap="round" />
      <g fill="none" stroke="#fff" strokeWidth="2.300" strokeLinecap="round" strokeLinejoin="round">{signs[label]}</g>
    </svg>
  )
}
