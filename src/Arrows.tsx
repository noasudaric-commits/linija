export type Arrow = { from: string; to: string; color: string; label?: string }

export default function Arrows({ arrows, flipped }: { arrows: Arrow[]; flipped: boolean }) {
  const center = (square: string) => {
    const file = square.charCodeAt(0) - 97
    const rank = Number(square[1]) - 1
    return flipped ? [7.5 - file, rank + 0.5] : [file + 0.5, 7.5 - rank]
  }
  return (
    <svg className="arrows" viewBox="0 0 8 8" aria-hidden="true">
      {arrows.map(({ from, to, color, label }) => {
        const [x1, y1] = center(from)
        if (from === to) return <circle key={from + color} cx={x1} cy={y1} r="0.45" fill="none" stroke={color} strokeWidth="0.06" />
        const [x2, y2] = center(to)
        const length = Math.hypot(x2 - x1, y2 - y1)
        const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
        return (
          <g key={from + to + color + (label ?? '')}>
          <path data-arrow={from + to} fill={color} stroke={color} strokeWidth=".04" strokeLinejoin="round" opacity=".8"
            transform={`translate(${x1} ${y1}) rotate(${angle})`}
            d={`M.32 -.055H${length - 0.34}V-.17L${length - 0.04} 0L${length - 0.34} .17V.055H.32Z`} />
          {label && <><circle cx={x1} cy={y1} r=".24" fill={color} /><text x={x1} y={y1 + 0.11} textAnchor="middle" fontSize=".32" fontWeight="700" fill="#fff">{label}</text></>}
          </g>
        )
      })}
    </svg>
  )
}
