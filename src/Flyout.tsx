import Icon from './Icon.tsx'
import type { ComponentProps } from 'react'

type Name = ComponentProps<typeof Icon>['name']
type Props = { name: string; icon: Name; className?: string; items: { label: string; small: string; icon: Name; on: boolean; open: () => void }[] }

/** Stavka glavnog izbornika s podizbornikom. */
export default function Flyout({ name, icon, className = '', items }: Props) {
  return (
    <details className={`flyout ${className}`}>
      <summary data-on={items.some((i) => i.on) || undefined}><Icon name={icon} />{name}<Icon name="more" /></summary>
      <div>
        {items.map((i) => (
          <button type="button" key={i.label} aria-current={i.on || undefined} onClick={(e) => { e.currentTarget.closest('details')!.open = false; i.open() }}>
            <Icon name={i.icon} /><span className="san"><b>{i.label}</b><small>{i.small}</small></span>
          </button>
        ))}
      </div>
    </details>
  )
}
