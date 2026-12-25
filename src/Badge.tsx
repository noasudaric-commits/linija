import { useId, type ReactNode } from 'react'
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
  excellent: [line('M4.500 12.400l3.300 3.500 5.200-7', 2.700), <g key="b" transform="translate(6.500 0)">{line('M6.300 14.500l1.300 1.400 5.200-7', 2.700)}</g>],
  good: line('M6.600 12.500l3.800 3.900 7-8.600', 3.200),
  book: <path d="M11.200 8C9.600 6.900 7.700 6.600 5.900 6.700c-.6 0-1.100.5-1.100 1.100v8.100c0 .6.500 1.100 1.100 1.100 1.900-.1 3.700.2 5.300 1.300zM12.800 8c1.600-1.100 3.500-1.400 5.300-1.300.6 0 1.100.5 1.100 1.100v8.100c0 .6-.5 1.100-1.100 1.100-1.900-.1-3.700.2-5.300 1.300z" />,
  inaccuracy: [ask(8.700, 0.88), bang(16.400, 0.9)],
  mistake: ask(12, 0.98),
  miss: line('M7.700 7.700l8.600 8.600M16.300 7.700l-8.600 8.600', 3.400),
  blunder: [ask(7.700, 0.84), ask(16.400, 0.84)],
}

/** Pločica s debljim donjim rubom, poput male figure na ploči. */
export default function Badge({ label, className = '' }: { label: Label; className?: string }) {
  const id = useId()
  const [name, , top, bottom] = labels[label]
  return (
    <svg className={`mark ${className}`} viewBox="0 0 24 24" role="img" aria-label={name}>
      <title>{name}</title>
      <linearGradient id={id} x2="0" y2="1"><stop stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
      <circle cx="12" cy="12" r="11.500" fill={`color-mix(in srgb, ${bottom} 76%, #000)`} />
      <circle cx="12" cy="11.200" r="10.800" fill={`url(#${id})`} />
      <g className="sign shade">{signs[label]}</g>
      <g className="sign" transform="translate(0 -.8)">{signs[label]}</g>
    </svg>
  )
}
