# Dove il benessere appassisce

Articolo interattivo sul disagio sociale nelle 107 province italiane: ogni regione e ogni provincia è un fiore con nove petali, uno per indicatore. Un petalo pieno indica condizioni nella norma o migliori; più il petalo si riduce rispetto al contorno, maggiore è il disagio.

**Online:** [gjrichter.github.io/disagio-sociale-province](https://gjrichter.github.io/disagio-sociale-province/)

## File

- `index.html`: l'articolo, con mappa, schede e grafici.
- `petali.js`: il disegno dei fiori, riutilizzabile in altre mappe [ixmaps-gl](https://github.com/gjrichter/ixmaps-gl) (`CHART|USER`). In cima al file c'è un esempio.
- `disagio_sociale_province/`: dati e indice (`disagio_sociale.csv`), confini delle province (`province_107.geojson`), i dati caricati dalla pagina (`data.js`) e lo script che li genera (`build.py`).

La mappa usa ixmaps-gl 0.2.82, a versione fissa.

## Metodo in breve

- Nove indicatori in quattro dimensioni: lavoro, reddito, istruzione, salute. Per ognuno si usa l'ultimo anno disponibile per tutte le province.
- L'area del petalo misura la distanza dal valore dell'Italia (o della regione), in deviazioni standard.
- Nell'indice le quattro dimensioni pesano allo stesso modo.
- I dati descrivono i territori, non le persone: non tutti i residenti di una provincia con disagio alto sono in difficoltà.
- Le cifre citate nel testo dell'articolo sono fisse: se si rigenerano i dati vanno aggiornate a mano.

## Rigenerare i dati

Servono Python 3, `curl` e `mapshaper`:

```bash
python3 disagio_sociale_province/build.py
```

## Fonti

- Istat, [Bes dei territori](https://www.istat.it/statistiche-per-temi/focus/benessere-e-sostenibilita/la-misurazione-del-benessere-bes/il-bes-dei-territori/), e popolazione residente al 1° gennaio 2026.
- Confini delle province: [openpolis/geojson-italy](https://github.com/openpolis/geojson-italy), 2023.

## Licenza

Il contenuto di questo repository è distribuito con [licenza MIT](LICENSE), tranne i dati e i confini nella cartella `disagio_sociale_province/`. Questi derivano da Istat e openpolis, che li pubblicano con licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.it): chi li riusa deve citare le fonti. Qui sono stati rielaborati: gli indicatori sono combinati in un indice, i confini sono semplificati. Lo script `build.py` è sotto licenza MIT.
