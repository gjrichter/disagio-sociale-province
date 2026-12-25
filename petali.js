/* petali.js - fiori come simboli per mappe ixmaps-gl (CHART|USER) e per pagine HTML
 *
 * Ogni petalo e' un indicatore. Il contorno e' la norma; l'AREA colorata e' la "quota":
 *   1 = nella norma    < 1 = peggio, il petalo si riduce e appassisce
 *   > 1 = meglio, il petalo esce dal contorno    null = dato mancante, contorno tratteggiato
 *
 * Uso (dopo ixmaps-gl.js):
 *
 *   const fiori = Petali({
 *       petali: [
 *           { k: "aria",  nome: "Aria",  gruppo: "ambiente" },     // ang: gradi, 0 = in alto, senso orario;
 *           { k: "verde", nome: "Verde", gruppo: "ambiente" },     // senza ang i petali si distribuiscono in cerchio
 *           { k: "bus",   nome: "Bus",   gruppo: "servizi" }
 *       ]
 *   });
 *   // quota in deviazioni standard; verso: +1 se un valore alto e' un male, -1 se e' un bene
 *   const quote = r => [ Petali.quota(r.aria, 20, 5, 1), Petali.quota(r.verde, 30, 8, -1), Petali.quota(r.bus, 50, 15, -1) ];
 *
 *   // mappa: registra il disegno, poi un tema CHART|USER
 *   fiori.registra(ixmaps, "petali");
 *   const righe = dati.map(r => ({ nome: r.nome, lat: r.lat, lon: r.lon, ...fiori.riga(quote(r)) }))
 *                     .sort((a, b) => b.resta - a.resta);      // i piu' appassiti si disegnano sopra
 *   myMap.layer("fiori").data({ obj: righe, type: "json" })
 *        .binding({ geo: "lat|lon", value: fiori.campi, title: "nome" })
 *        .type("CHART|USER|NOLEGEND")
 *        .style({ userdraw: "petali", colorscheme: ["#55606e"], scale: raggio / 15, showdata: "true" })      // raggio in px
 *        .meta({ name: "tema-fiori", tooltip: "{{nome}}" }).define();
 *
 *   // pagina: fiore con i nomi dentro un <svg>
 *   svg.innerHTML = fiori.conNomi(quote(r), 316, 250, 60);      // larghezza, altezza, raggio
 *
 * Provato con ixmaps-gl; con ixmaps-flat non e' stato verificato.
 */
(function (radice) {
"use strict";

const COLORI = {
    petalo: ["#f4a3c4", "#c4813f", "#5a2f1a"],      // da fresco ad appassito
    bordo: "#4a0f2c",                               // si mescola al colore del petalo
    oltre: "#c93f80", bordoOltre: "#8a1f52",        // parte oltre la norma
    vuoto: "#ffffff", contorno: "#8a95a2",
    centro: "#f2c14e", bordoCentro: "#7a4a12",
    // gruppi non in evidenza
    spento: "#dde2e7", bordoSpento: "#aab3bd", oltreSpento: "#c3cad2", contornoSpento: "#c3cad2", icona: "#c9d1d9"
};
const TESTI = { intero: "intero", minimo: "minimo", manca: "–" };

// colore tra a e b (#rrggbb), t da 0 a 1
const mescola = (a, b, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, "0")).join("");
// funzione t -> colore lungo tre colori
const scala = ([a, b, c]) => t => t <= 0 ? a : t < 0.5 ? mescola(a, b, t * 2) : mescola(b, c, Math.min(1, t * 2 - 1));
// quota di un valore rispetto alla norma; al limite (in deviazioni standard) il petalo e' vuoto, o doppio dall'altra parte
const quota = (valore, norma, devst, verso = 1, limite = 2.5) => [valore, norma].some(v => v === null || v === undefined || v === "" || !isFinite(v)) || !(devst > 0) ? null
    : 1 - Math.max(-1, Math.min(1, verso * (valore - norma) / devst / limite));
const html = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* opzioni: petali (obbligatorio), gruppi { chiave: { ang } } per le icone, larghezza dei petali (1 = quattro petali
   che si toccano appena), minimo = lunghezza minima, colori e testi (anche solo in parte), classe CSS dei nomi */
function Petali(opzioni) {
    const n = opzioni.petali.length, col = { ...COLORI, ...opzioni.colori }, testi = { ...TESTI, ...opzioni.testi };
    const petali = opzioni.petali.map((p, i) => ({ ...p, ang: p.ang === undefined ? i * 360 / n : p.ang }));
    const larghezza = opzioni.larghezza || Math.min(1, 4.1 / n), minimo = opzioni.minimo === undefined ? 0.15 : opzioni.minimo;
    const classe = opzioni.classe || "petali-nome", gruppi = opzioni.gruppi || {};
    const nomiGruppi = [...new Set(petali.map(p => p.gruppo).filter(g => g !== undefined))];
    const colore = scala(col.petalo);

    // petalo stretto alla base e con la punta incisa: tra un petalo e l'altro resta aria. L e' la lunghezza
    function petalo(L, ang, altro, larg = larghezza) {
        const f = v => (v * L).toFixed(L > 100 ? 0 : 2), p = (x, y) => f(x * larg) + "," + f(-y);
        return `<path transform="rotate(${ang})" d="M0,0C${p(-0.08, 0.2)} ${p(-0.47, 0.42)} ${p(-0.43, 0.76)}C${p(-0.4, 1)} ${p(-0.16, 1.06)} ${p(0, 0.92)}` +
            `C${p(0.16, 1.06)} ${p(0.4, 1)} ${p(0.43, 0.76)}C${p(0.47, 0.42)} ${p(0.08, 0.2)} 0,0Z" stroke-linejoin="round" ${altro}/>`;
    }

    // SVG del fiore, centrato in 0,0. gruppo: quello in evidenza, gli altri diventano grigi. tratto: misura per gli spessori
    function fiore(q, raggio, gruppo, tratto = raggio) {
        const px = v => (tratto * v).toFixed(2), P = petali.map((p, i) => ({ ...p, q: q[i] === undefined ? null : q[i] }));
        const strato = (P, spento) => {
            const cl = spento ? 'class="spento" ' : "";
            return P.map(p => petalo(raggio, p.ang, `${cl}data-o="${html(p.k)}" data-p="${html(p.k)}" fill="${col.vuoto}" fill-opacity="0.8" stroke="${spento ? col.contornoSpento : col.contorno}" stroke-width="${px(0.035)}"` +
                    (p.q === null ? ` stroke-dasharray="${(raggio * 0.12).toFixed(2)}"` : ""))).join("") +
                P.map(p => p.q > 1 ? petalo(raggio * Math.sqrt(p.q), p.ang, `${cl}data-e="${html(p.k)}" data-p="${html(p.k)}" fill="${spento ? col.oltreSpento : col.oltre}" stroke="${spento ? col.bordoSpento : col.bordoOltre}" stroke-width="${px(spento ? 0.03 : 0.045)}"`) : "").join("") +
                P.map(p => {
                    if (p.q === null) return "";
                    const c = spento ? col.spento : colore(1 - p.q);
                    return petalo(raggio * Math.max(minimo, Math.sqrt(Math.max(0, Math.min(1, p.q)))), p.ang, `${cl}data-p="${html(p.k)}" fill="${c}" stroke="${spento ? col.bordoSpento : mescola(c, col.bordo, 0.55)}" stroke-width="${px(0.035)}"`);
                }).join("");
        };
        // i petali in grigio stanno sotto gli altri
        return strato(P.filter(p => gruppo && gruppo !== p.gruppo), true) + strato(P.filter(p => !gruppo || gruppo === p.gruppo), false) +
            `<circle r="${(raggio * 0.085).toFixed(2)}" fill="${col.centro}" stroke="${col.bordoCentro}" stroke-width="${px(0.025)}"/>`;
    }

    const perc = v => Math.round(v * 100) + "%";
    const testo = q => q === null ? testi.manca : q === 1 ? testi.intero : q > 1 ? "+" + perc(q - 1) : q < minimo ** 2 ? testi.minimo : perc(q);

    // fiore al centro di un riquadro W x H, con nome e quota di ogni petalo
    function conNomi(q, W, H, raggio, gruppo) {
        return `<g transform="translate(${W / 2},${H / 2})">${fiore(q, raggio, gruppo, raggio * 0.64)}` + petali.map((p, i) => {
            const v = q[i] === undefined ? null : q[i], a = p.ang * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a), d = raggio * Math.max(1, Math.sqrt(v || 0)) + 12;
            const lato = Math.abs(x) < 0.2 ? "middle" : x > 0 ? "start" : "end";
            const righe = lato === "end" && p.nome.length > 15 ? p.nome.split(" ") : [p.nome];      // a sinistra i nomi lunghi vanno a capo
            const y0 = y * d + (y > 0.5 ? 10 : y < -0.5 ? -14 * righe.length : -7 * righe.length + 6);
            return `<text class="${classe}" font-size="12" font-weight="600"${gruppo && gruppo !== p.gruppo ? ' opacity="0.5"' : ""} text-anchor="${lato}" y="${y0.toFixed(1)}">` +
                [...righe, testo(v)].map((t, j) => `<tspan x="${(x * d).toFixed(1)}" dy="${j ? 14 : 0}"${j === righe.length ? ' font-weight="400"' : ""}>${html(t)}</tspan>`).join("") + "</text>";
        }).join("") + "</g>";
    }

    // piccolo fiore con un petalo per gruppo, che ne indica uno; senza quota prende il colore del testo
    function icona(gruppo, q) {
        const G = Object.keys(gruppi), larg = Math.min(1, 4.1 / G.length);
        return `<svg class="icona" viewBox="-10 -10 20 20" aria-hidden="true">` + G.map(g =>
            petalo(9.5, gruppi[g].ang, g === gruppo ? `fill="${q === null || q === undefined ? "currentColor" : colore(1 - q)}"` : `fill="${col.icona}" fill-opacity="0.55"`, larg)).join("") + "</svg>";
    }

    // ---- mappa. Il motore riusa i disegni con gli stessi valori: tutto cio' che cambia il fiore sta in questi campi
    const campi = petali.map((_, i) => "q" + i).join("|") + "|evidenza";
    function riga(q, gruppo) {      // quote da 0 a 1000, -1 = dato mancante; resta: media di quanto rimane, per l'ordine di disegno
        const o = { evidenza: nomiGruppi.indexOf(gruppo) + 1 };
        petali.forEach((_, i) => o["q" + i] = q[i] === null || q[i] === undefined ? -1 : Math.round(q[i] * 1000));
        const v = petali.map((p, i) => !gruppo || p.gruppo === gruppo ? (o["q" + i] < 0 ? 1 : Math.min(1, q[i])) : null).filter(x => x !== null);
        o.resta = v.reduce((a, b) => a + b, 0) / v.length;
        return o;
    }
    function registra(ixmaps, nome = "petali") {      // nome da usare in .style({ userdraw: nome })
        ixmaps[nome] = function (doc, a) {
            const v = a.values.slice(), gruppo = nomiGruppi[v.pop() - 1];
            a.target.innerHTML = fiore(v.map(x => x < 0 ? null : x / 1000), a.maxSize, gruppo);
            return { x: 0, y: 0 };
        };
    }

    return { petali, petalo, fiore, conNomi, icona, testo, colore, campi, riga, registra, minimo };
}
Object.assign(Petali, { quota, scala, mescola, COLORI });
radice.Petali = Petali;
})(window);
