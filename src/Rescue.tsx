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
        <h1>Something went wrong</h1>
        <p>Your lines have not been deleted. Download a copy, then reload the page.</p>
        <button type="button" onClick={() => saveFile('chesserie-rescue.json', rescueCopy(localStorage.getItem(storageKey) ?? '{}', { training: readCards(localStorage), ...readExtras(localStorage) }))}>Download a copy</button>
        <button type="button" onClick={() => location.reload()}>Reload</button>
      </main>
    )
  }
}
