import { useRef } from 'react'

const repo = 'https://github.com/noasudaric-commits/linija'
const link = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>

export default function About() {
  const box = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button type="button" onClick={() => box.current?.showModal()}>O aplikaciji</button>
      <dialog ref={box} className="about" aria-label="O aplikaciji">
        <h2>O Liniji</h2>
        <p>Linija je besplatna aplikacija za šahovski repertoar, trening i analizu vlastitih partija.</p>
        <p>Slobodan je softver pod licencom GNU GPLv3. {link(repo, 'Izvorni kod')} može pregledati svatko.</p>
        <p>Nije povezana s Lichessom ni Chess.comom i oni je ne podržavaju.</p>
        <h3>Tvoji podaci</h3>
        <p>Repertoar i napredak spremaju se samo u ovom pregledniku. Kad dohvaćaš partije, statistiku ili zadatke, preglednik se javlja izravno Lichessu ili Chess.comu. {link(`${repo}/blob/main/PRIVATNOST.md`, 'Politika privatnosti')}</p>
        <h3>Stockfish</h3>
        <p>Poteze ocjenjuje Stockfish, slobodan program pod licencom {link('https://www.gnu.org/licenses/gpl-3.0.html', 'GNU GPLv3')}. Izvorni kod: {link('https://github.com/nmrugg/stockfish.js', 'Stockfish.js 19.0.1')} i zamjenski {link('https://github.com/niklasf/stockfish.js', 'Stockfish.js 10.0.2')}, prema projektu {link('https://github.com/official-stockfish/Stockfish', 'Stockfish')}.</p>
        <h3>Izvori</h3>
        <ul>
          <li>Statistika, partije i zadaci: {link('https://lichess.org/api', 'Lichess')}. Partije: {link('https://www.chess.com/news/view/published-data-api', 'Chess.com')}.</li>
          <li>Nazivi otvaranja: {link('https://github.com/lichess-org/chess-openings', 'lichess-org/chess-openings')}, CC0.</li>
          <li>Zvukovi: Enigmahack, iz Lichessa, AGPL-3.0 ili novija. {link(`${repo}/blob/main/IZVORI.md`, 'Svi izvori i licence')}.</li>
          <li>Dodatne figure: Chessnut (A. Luengas, Apache 2.0), Merida (A. H. Marroquin, GPL) i klasične (C. Burnett).</li>
          <li>Pismo: {link('https://github.com/RedHatOfficial/Overpass', 'Overpass')}, SIL OFL 1.1. Pravila šaha: {link('https://github.com/jhlywa/chess.js', 'chess.js')}, BSD-2-Clause.</li>
        </ul>
        <form method="dialog"><button className="primary">Zatvori</button></form>
      </dialog>
    </>
  )
}
