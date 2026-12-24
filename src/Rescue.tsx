import { Component, type ReactNode } from 'react'
import { saveFile } from './download'
import { readExtras } from './backup'
import { readCards, rescueCopy } from './schedule'
import { storageKey } from './repertoireStorage'

/** Ako se aplikacija sruši, umjesto praznog zaslona nudi spas podataka. */
export default class Rescue extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="chess-page">
        <h1>Nešto je pošlo po zlu</h1>
        <p>Tvoje linije nisu obrisane. Preuzmi kopiju pa osvježi stranicu.</p>
        <button type="button" onClick={() => saveFile('linija-spas.json', rescueCopy(localStorage.getItem(storageKey) ?? '{}', { training: readCards(localStorage), ...readExtras(localStorage) }))}>Preuzmi kopiju</button>
        <button type="button" onClick={() => location.reload()}>Osvježi</button>
      </main>
    )
  }
}
