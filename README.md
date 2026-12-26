# Chesserie

A free chess repertoire app that runs in your browser, on a computer or phone, and offline: https://noasudaric-commits.github.io/linija/

- **Repertoire:** any number of repertoires for White and Black. Play moves on the board and they are saved. See what masters and players of a chosen rating play, with Stockfish evaluations.
- **Training:** spaced repetition of the repertoire you choose. The opponent sometimes makes a mistake for you to punish.
- **Games:** link Lichess and Chess.com, review games move by move and see where you leave your repertoire.
- **Puzzles:** classic Lichess puzzles, positions from your repertoire and mistakes from your own games.
- **Play:** a bot from about 800 to 3000.

Your data stays in your browser. See the [privacy policy](PRIVATNOST.md).

## Development

```bash
npm ci
npm run dev
```

Checks: `npm run lint`, `npm run build` and `node --experimental-strip-types --test tests/*.mjs`.
The `dist` folder works on any static HTTPS host.

## Licence

Chesserie is free software under the [GNU GPL v3](LICENSE) or later. Parts by other authors are listed in [IZVORI.md](IZVORI.md).

Chesserie is not affiliated with or endorsed by Lichess or Chess.com.
