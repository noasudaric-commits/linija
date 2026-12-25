import { useState, type FormEvent } from 'react'
import { login, loginProblem, logout, readAccount } from './account'
import type { Site } from './games.ts'
import { linkMe, type Me } from './me.ts'

type Props = { me: Me[]; busy: boolean; shown: string; onMe: (me: Me[]) => void; onLoad: (site: Site, user: string) => Promise<boolean> }

/** Tvoji računi. Chess.com nema javnu prijavu, pa se povezuje javnim korisničkim imenom. */
export default function Accounts({ me, busy, shown, onMe, onLoad }: Props) {
  const [names, setNames] = useState<Record<Site, string>>({ Lichess: '', 'Chess.com': '' })
  const [account, setAccount] = useState(readAccount)

  async function connect(event: FormEvent, site: Site) {
    event.preventDefault()
    const user = names[site].trim()
    // Ime se sprema tek kad stranica potvrdi da postoji.
    if (user && await onLoad(site, user)) onMe(linkMe(localStorage, site, user))
  }

  function disconnect(site: Site) {
    const next = linkMe(localStorage, site, '')
    if (site === 'Lichess' && account) { void logout(); setAccount(''); onMe(next.filter((m) => m.site !== 'Lichess')) } else onMe(next)
  }

  return (
    <div className="accounts">
      {(['Lichess', 'Chess.com'] as const).map((site) => {
        const own = me.find((m) => m.site === site)
        return (
          <div className="account-row" key={site} data-on={own ? true : undefined}>
            <b>{site}</b>
            {own ? <>
              <span>{own.user}</span>
              <button type="button" disabled={busy} aria-pressed={shown === `${site} ${own.user.toLowerCase()}`} onClick={() => void onLoad(site, own.user)}>Show games</button>
              <button type="button" className="quiet" onClick={() => disconnect(site)}>Disconnect</button>
            </> : (
              <form onSubmit={(e) => void connect(e, site)}>
                {site === 'Lichess' && <button type="button" className="primary" onClick={() => void login()}>Sign in with Lichess</button>}
                <input aria-label={`${site} username`} placeholder={site === 'Lichess' ? 'or type a username' : 'Your Chess.com username'} value={names[site]} onChange={(e) => setNames({ ...names, [site]: e.target.value })} />
                <button type="submit" disabled={busy || !names[site].trim()}>Connect</button>
              </form>
            )}
          </div>
        )
      })}
      {loginProblem() && <p>{loginProblem()}</p>}
      {me.some((m) => m.site === 'Lichess') && !account && <p className="saved">Move statistics by rating need a Lichess sign-in. <button type="button" className="quiet" onClick={() => void login()}>Sign in</button></p>}
    </div>
  )
}
