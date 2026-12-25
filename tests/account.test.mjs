import assert from 'node:assert/strict'
import test from 'node:test'
import { challenge, finishLogin, login, loginProblem } from '../src/account.ts'

function page(url) {
  const at = new URL(url)
  const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) } }
  const set = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  set('location', { origin: at.origin, pathname: at.pathname, search: '', hash: '', href: url })
  set('history', { replaceState() { location.search = '' } })
  set('sessionStorage', store())
  set('localStorage', store())
}

test('login returns to the page it started from and stores the token', async () => {
  page('https://primjer.hr/linija/')
  await login()
  const sent = new URL(location.href).searchParams
  assert.equal(sent.get('redirect_uri'), 'https://primjer.hr/linija/')
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push([url, options])
    return Response.json(url.endsWith('/token') ? { access_token: 'abc' } : { username: 'Igrac' })
  }
  location.search = `?code=kod&state=${sent.get('state')}`
  await finishLogin()
  const body = calls[0][1].body
  assert.equal(body.get('redirect_uri'), 'https://primjer.hr/linija/')
  assert.equal(await challenge(body.get('code_verifier')), sent.get('code_challenge'))
  assert.equal(localStorage.getItem('linija:token'), 'abc')
  assert.equal(localStorage.getItem('linija:account'), 'Igrac')
  assert.equal(location.search, '')
})

test('a foreign or cancelled return never asks for a token', async () => {
  page('https://primjer.hr/')
  await login()
  globalThis.fetch = async () => assert.fail('ne smije zvati Lichess')
  location.search = '?code=kod&state=tudji'
  await finishLogin()
  assert.match(loginProblem(), /was not started here/)
  assert.equal(localStorage.getItem('linija:token'), null)
})
