import { ask } from './dialog.ts'

// Prijava na Lichess (OAuth PKCE): bez lozinke u aplikaciji, bez poslužitelja i bez posebnih ovlasti.
export const tokenKey = 'linija:token'
export const accountKey = 'linija:account'
export const playerKey = 'linija:player'
const pendingKey = 'linija:login'
const client = 'linija-sah'
/** Lichess vraća na istu stranicu s koje je prijava krenula, i kad Linija nije u korijenu domene. */
const returnTo = () => location.origin + location.pathname
let problem = ''

export const loginProblem = () => problem
export const readToken = () => { try { return localStorage.getItem(tokenKey) ?? '' } catch { return '' } }
export const readAccount = () => { try { return localStorage.getItem(accountKey) ?? '' } catch { return '' } }

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const random = () => base64url(crypto.getRandomValues(new Uint8Array(48)))
export const challenge = async (verifier: string) => base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))

export async function login() {
  // Preglednik na običnoj http adresi (osim localhosta) ne daje kriptografiju potrebnu za prijavu.
  if (!globalThis.crypto?.subtle) {
    await ask('Prijava preko Lichessa radi samo na sigurnoj adresi (https) ili na računalu preko localhosta. Partije možeš dohvatiti i bez prijave, upisom korisničkog imena.', ['U redu'])
    return
  }
  const pending = { verifier: random(), state: random() }
  sessionStorage.setItem(pendingKey, JSON.stringify(pending))
  location.href = `https://lichess.org/oauth?${new URLSearchParams({
    response_type: 'code', client_id: client, redirect_uri: returnTo(), state: pending.state,
    code_challenge_method: 'S256', code_challenge: await challenge(pending.verifier),
  })}`
}

/** Nakon povratka s Lichessa zamjenjuje kod za token. Poziva se prije prvog prikaza. */
export async function finishLogin() {
  const query = new URLSearchParams(location.search)
  if (!query.has('state') || !(query.has('code') || query.has('error'))) return
  history.replaceState(null, '', location.pathname + location.hash)
  try {
    const pending = JSON.parse(sessionStorage.getItem(pendingKey) ?? 'null')
    sessionStorage.removeItem(pendingKey)
    if (!query.has('code')) throw new Error('Prijava je otkazana.')
    if (!pending || pending.state !== query.get('state')) throw new Error('Prijava nije započeta ovdje. Pokušaj ponovno.')
    const signal = AbortSignal.timeout(10000)
    const reply = await fetch('https://lichess.org/api/token', { method: 'POST', signal, body: new URLSearchParams({
      grant_type: 'authorization_code', code: query.get('code')!, code_verifier: pending.verifier, redirect_uri: returnTo(), client_id: client,
    }) })
    const token = reply.ok ? (await reply.json()).access_token : ''
    if (typeof token !== 'string' || !token) throw new Error('Lichess nije potvrdio prijavu. Pokušaj ponovno.')
    const account = await fetch('https://lichess.org/api/account', { signal, headers: { Authorization: `Bearer ${token}` } })
    const name = account.ok ? (await account.json()).username : ''
    if (typeof name !== 'string' || !name) throw new Error('Lichess nije vratio korisničko ime.')
    localStorage.setItem(tokenKey, token)
    localStorage.setItem(accountKey, name)
    localStorage.setItem(playerKey, JSON.stringify({ user: name, site: 'Lichess' }))
  } catch (error) {
    problem = error instanceof Error && error.name === 'Error' ? error.message : 'Prijava nije uspjela. Provjeri internet.'
  }
}

export async function logout() {
  const token = readToken()
  localStorage.removeItem(tokenKey)
  localStorage.removeItem(accountKey)
  // Token gasimo i na Lichessu; ako nema interneta, ovdje je ionako obrisan.
  if (token) await fetch('https://lichess.org/api/token', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
}
