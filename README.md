# Linija

Besplatna aplikacija za šahovski repertoar na hrvatskom. Radi u pregledniku, na računalu i mobitelu, i bez interneta.

- **Repertoar:** više imenovanih repertoara, predloženi potezi s ocjenom Stockfisha, statistikom i uspjehom, vlastiti nazivi varijacija.
- **Trening:** ponavljanje s razmacima i dnevnom granicom.
- **Partije:** dohvat s Lichessa ili Chess.coma, mjesta gdje skrećeš s repertoara i pogreške.
- **Zadaci:** tvoje pogreške, Lichessovi zadaci i računanje na mirnoj ploči.

Podaci ostaju u tvojem pregledniku. Pojedinosti su u [politici privatnosti](PRIVATNOST.md).

## Pokretanje

```bash
npm ci
npm run dev
```

Provjera: `npm run lint`, `npm run build` i `node --experimental-strip-types --test tests/*.mjs`.
Mapa `dist` radi na svakom statičnom poslužitelju s HTTPS-om.

## Licenca

Linija je slobodan softver pod licencom [GNU GPL v3](LICENSE) ili novijom. Dijelovi drugih autora i njihove licence navedeni su u [IZVORI.md](IZVORI.md).

Linija nije povezana s Lichessom ni Chess.comom i oni je ne podržavaju.
