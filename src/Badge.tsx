import type { ReactNode } from 'react'
import { labels, type Label } from './gamereview.ts'

// Vlastiti crteži na mreži 24 × 24. Znakovi !!, ! i ? uobičajeni su u šahovskoj notaciji.
const bang = (x: number, size = 1) => (
  <g key={x} transform={`translate(${x} 12) scale(${size})`}><path d="M-2.100-5.900a2.100 2.100 0 0 1 4.200 0l-.700 6.500a1.420 1.420 0 0 1-2.800 0z" /><circle cy="5.500" r="1.950" /></g>
)
const ask = (x: number, size = 1) => (
  <g key={x} transform={`translate(${x} 12) scale(${size})`}><path className="stroke" d="M-3.400-3.700a3.400 3.400 0 1 1 5.300 2.900C.600.100 0 .700 0 1.800" strokeWidth="3" /><circle cy="6" r="1.900" /></g>
)
const line = (d: string, width = 3) => <path className="stroke" d={d} strokeWidth={width} />

const signs: Record<Label, ReactNode> = {
  brilliant: [bang(8.6), bang(15.4)],
  great: bang(12, 1.04),
  best: <path d="M12 4.700l2.150 4.600 5.050.650-3.700 3.500.950 5L12 16l-4.450 2.450.950-5L4.800 9.950l5.050-.650z" stroke="currentColor" strokeWidth="1.400" strokeLinejoin="round" />,
  excellent: <><rect x="4.900" y="10.900" width="3.100" height="7" rx="1.100" /><path d="M9.200 11.100l2.500-5.300c.3-.700 1-1 1.700-.700 1 .4 1.500 1.300 1.300 2.300l-.5 2.500h3.300c1.200 0 2 1.100 1.700 2.200l-1.300 4.300c-.3.900-1.100 1.500-2 1.500h-4.200c-.900 0-1.800-.3-2.500-.8z" /></>,
  good: line('M6.600 12.500l3.800 3.900 7-8.600', 3.200),
  book: <path d="M11.200 8C9.600 6.900 7.700 6.600 5.900 6.700c-.6 0-1.100.5-1.100 1.100v8.100c0 .6.500 1.100 1.100 1.100 1.900-.1 3.700.2 5.300 1.300zM12.800 8c1.600-1.100 3.500-1.400 5.300-1.300.6 0 1.100.5 1.100 1.100v8.100c0 .6-.5 1.100-1.100 1.100-1.900-.1-3.700.2-5.300 1.300z" />,
  inaccuracy: [ask(8.700, 0.88), bang(16.400, 0.9)],
  mistake: ask(12, 0.98),
  miss: line('M7.700 7.700l8.600 8.600M16.300 7.700l-8.600 8.600', 3.400),
  blunder: [ask(7.700, 0.84), ask(16.400, 0.84)],
}

/** Odgovor u zadatku: zelena kvačica ili crveni X, isti oblik kao oznake u pregledu partije. */
export function Answer({ right, className = '' }: { right: boolean; className?: string }) {
  const color = labels[right ? 'best' : 'blunder'][1]
  return (
    <svg className={`mark ${className}`} viewBox="0 0 24 24" role="img" aria-label={right ? 'Correct' : 'Wrong'}>
      <circle cx="12" cy="12" r="11.500" fill={`color-mix(in srgb, ${color} 80%, #000)`} />
      <circle cx="12" cy="11.600" r="11.100" fill={color} />
      <g className="sign" transform="translate(0 -.4)">{right ? line('M6.300 12.500l4 4.100 7.400-9', 3.600) : line('M7.500 7.500l9 9M16.500 7.500l-9 9', 3.600)}</g>
    </svg>
  )
}

/** Ravna pločica; tek tanak tamniji rub na dnu odvaja je od polja. */
export default function Badge({ label, className = '' }: { label: Label; className?: string }) {
  const [name, color] = labels[label]
  return (
    <svg className={`mark ${className}`} viewBox="0 0 24 24" role="img" aria-label={name}>
      <title>{name}</title>
      <circle cx="12" cy="12" r="11.500" fill={`color-mix(in srgb, ${color} 80%, #000)`} />
      <circle cx="12" cy="11.600" r="11.100" fill={color} />
      <g className="sign" transform="translate(0 -.4)">{signs[label]}</g>
    </svg>
  )
}
