/** Znak „Skok” (potez skakača od praznog do punog polja) i naziv istom linijom. */
export default function Logo() {
  return (
    <span className="logo">
      <svg className="logo-mark" viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <path d="M14 15V36H31" stroke="currentColor" strokeWidth="3.5" />
        <rect x="8.5" y="4.5" width="11" height="11" stroke="currentColor" strokeWidth="2.5" />
        <rect x="30" y="30" width="12" height="12" fill="var(--go)" />
      </svg>
      <svg className="logo-word" viewBox="0 0 156 96" fill="none" role="img" aria-label="Linija">
        <path d="M5 6V70M24 33V70M43 70V33M43 46C43 37 50 33 57 33C66 33 71 39 71 48V70M90 33V70M109 33V76C109 86 104 90 95 90M123 39C127 35 132 33 137 33C146 33 150 39 150 48V70M150 51H137C128 51 123 55 123 60.5C123 66 128 70 135 70C144 70 150 65 150 58" stroke="currentColor" strokeWidth="7.5" />
        <path d="M20 14h8v8h-8zM86 14h8v8h-8zM105 14h8v8h-8z" fill="var(--go)" />
      </svg>
    </span>
  )
}
