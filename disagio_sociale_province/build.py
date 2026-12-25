#!/usr/bin/env python3
"""Indice di disagio sociale delle 107 province italiane.

Scarica gli indicatori (Istat, Bes dei territori), i residenti (Istat, al 1° gennaio)
e i confini 2023 (openpolis),
calcola l'indice e scrive accanto a questo file:
  disagio_sociale.csv      dati e indice, una riga per provincia
  province_107.geojson     confini semplificati, con il codice Istat `cod`
  data.js                  gli stessi dati per la pagina (funziona anche da file://)

Metodo: per ogni indicatore si usa l'ultimo anno disponibile per tutte le
province; z-score sulle 107 province, col segno girato dove "alto" e' positivo;
media per dimensione, riportata a deviazione standard 1; media delle 4 dimensioni.
0 = media semplice delle province, valori positivi = piu' disagio.
Lo scarto regionale confronta la provincia con l'indice della sua regione,
calcolato con le stesse formule sui valori regionali pubblicati da Istat.

Requisiti: python3, curl, mapshaper.   Uso: python3 build.py
"""
import csv, json, re, statistics as st, subprocess, tempfile, unicodedata
from pathlib import Path

OUT = Path(__file__).resolve().parent
API = "https://esploradati.istat.it/SDMXWS/rest"
GEO = "https://raw.githubusercontent.com/openpolis/geojson-italy/2023.1/geojson/limits_IT_provinces.geojson"

POP_YEAR = "2026"    # residenti al 1° gennaio

# campo: (codice Istat, dimensione, segno: +1 se valori alti = disagio)
IND = {
    "mancata_part": ("03LAV002-N22", "lavoro", 1),
    "giornate":     ("03LAV004P",    "lavoro", -1),
    "reddito_pc":   ("04BEC001P",    "reddito", -1),
    "pens_basse":   ("04BEC006P",    "reddito", 1),
    "sofferenze":   ("04BEC009P",    "reddito", 1),
    "neet":         ("02IST006-N22", "istruzione", 1),
    "diploma":      ("02IST002-N22", "istruzione", -1),
    "comp_alfa":    ("02IST011P",    "istruzione", 1),
    "mort_evit":    ("01SAL020",     "salute", 1),
}
DIMS = ["lavoro", "reddito", "istruzione", "salute"]
# Codici fuori gerarchia: province nate dopo la codifica NUTS usata da Istat, e TN/BZ
REG_OVERRIDE = {"IT108": "ITC4", "IT109": "ITE3", "IT110": "ITF4", "IT111": "ITG2",
                "ITD10": "ITDA", "ITD20": "ITDA"}


def fetch(url, path, *headers):
    cmd = ["curl", "-sSLf", "-m", "180", url, "-o", str(path)]
    for h in headers:
        cmd += ["-H", h]
    subprocess.run(cmd, check=True)


def norm(s):
    s = unicodedata.normalize("NFD", s.split("/")[0].lower())
    s = re.sub(r"[^a-z]", "", "".join(c for c in s if not unicodedata.combining(c)))
    return {"reggiodicalabria": "reggiocalabria", "reggionellemilia": "reggioemilia"}.get(s, s)


def region_lines(geo, righe, tmp):
    """Confini tra le regioni, ricavati dalle province: coincidono con le loro linee."""
    reg = {r["cod"]: r["regione"] for r in righe}
    (tmp / "reg.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": [
        {**f, "properties": {"regione": reg[f["properties"]["cod"]]}} for f in geo["features"]]}))
    subprocess.run(["mapshaper", str(tmp / "reg.geojson"), "-dissolve", "regione", "-innerlines",
                    "-o", str(tmp / "linee.geojson"), "precision=0.0001"], check=True, capture_output=True)
    d = json.loads((tmp / "linee.geojson").read_text())
    geoms = d.get("geometries") or [f["geometry"] for f in d["features"]]
    coords = [c for g in geoms for c in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]])]
    return {"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {}, "geometry": {"type": "MultiLineString", "coordinates": coords}}]}


def write_bundle(bundle):
    (OUT / "data.js").write_text("// Generato da build.py: non modificare a mano\nwindow.DISAGIO = "
                                 + json.dumps(bundle, ensure_ascii=False, separators=(",", ":")) + ";\n")


def main():
    tmp = Path(tempfile.mkdtemp())
    keys = "+".join(v[0] for v in IND.values())
    fetch(f"{API}/data/DF_BES_TERRIT/A...{keys}.T./ALL/?detail=dataonly&startPeriod=2021&format=csv", tmp / "bes.csv")
    fetch(f"{API}/codelist/IT1/CL_ITTER107", tmp / "cl.json", "Accept: application/vnd.sdmx.structure+json", "Accept-Language: it")
    fetch(f"{API}/data/IT1,22_289_DF_DCIS_POPRES1_1,1.0/A..JAN.9.TOTAL.99/?startPeriod={POP_YEAR}&endPeriod={POP_YEAR}",
          tmp / "pop.csv", "Accept: application/vnd.sdmx.data+csv;version=1.0.0")
    fetch(GEO, tmp / "prov.geojson")

    # --- confini e codici -------------------------------------------------
    subprocess.run(["mapshaper", str(tmp / "prov.geojson"), "-simplify", "8%", "keep-shapes", "-clean",
                    "-o", str(tmp / "s.geojson"), "precision=0.0001"], check=True, capture_output=True)
    geo = json.loads((tmp / "s.geojson").read_text())
    by_name = {norm(f["properties"]["prov_name"]): f for f in geo["features"]}
    assert len(by_name) == 107, len(by_name)

    rows = [r for r in csv.DictReader(open(tmp / "bes.csv")) if r["OBS_VALUE"]]
    editions = {r["EDITION"] for r in rows}
    assert len(editions) == 1, editions
    raw = {}
    for r in rows:
        raw.setdefault(r["DATA_TYPE"], {}).setdefault(r["TIME_PERIOD"], {})[r["REF_AREA"]] = float(r["OBS_VALUE"])

    codes = json.loads((tmp / "cl.json").read_text())["data"]["codelists"][0]["codes"]
    areas = {r["REF_AREA"] for r in rows}
    name = {c["id"]: c["name"] for c in codes if c["id"] in areas}
    prov = {a: by_name[norm(name[a])] for a in sorted(areas) if len(a) == 5}
    assert len(prov) == 107 and len({id(f) for f in prov.values()}) == 107
    region = {a: REG_OVERRIDE.get(a, a[:4]) for a in prov}
    for a, f in prov.items():   # il codice regione deve concordare con i confini
        assert norm(name[region[a]])[:7] == norm(f["properties"]["reg_name"])[:7], (a, name[region[a]], f["properties"])

    pop = {r["REF_AREA"]: int(float(r["OBS_VALUE"])) for r in csv.DictReader(open(tmp / "pop.csv"))}
    assert sum(pop[a] for a in prov) == pop["IT"], "i residenti delle province non sommano al totale Italia"

    # --- indice -----------------------------------------------------------
    need = set(prov) | set(region.values()) | {"IT"}
    val, year = {}, {}
    for k, (code, _, _) in IND.items():
        year[k] = max(y for y, v in raw[code].items() if need <= set(v))
        val[k] = raw[code][year[k]]
    z = {}
    for k, (_, _, sign) in IND.items():
        x = [val[k][a] for a in prov]
        m, s = st.mean(x), st.pstdev(x)
        z[k] = {a: sign * (val[k][a] - m) / s for a in need}
    dim = {}
    for d in DIMS:
        v = {a: st.mean(z[k][a] for k in IND if IND[k][1] == d) for a in need}
        s = st.pstdev(v[a] for a in prov)
        dim[d] = {a: x / s for a, x in v.items()}
    index = {a: st.mean(dim[d][a] for d in DIMS) for a in need}

    # --- output -----------------------------------------------------------
    out = []
    for a, f in prov.items():
        p = f["properties"]
        alone = sum(r == region[a] for r in region.values()) == 1    # Valle d'Aosta
        out.append({"cod": a, "sigla": p["prov_acr"], "provincia": p["prov_name"].split("/")[0],
                    "regione": p["reg_name"].split("/")[0], "residenti": pop[a],
                    "indice": round(index[a], 3), "indice_regione": round(index[region[a]], 3),
                    "scarto_regione": "" if alone else round(index[a] - index[region[a]], 3),
                    **{d: round(dim[d][a], 3) for d in DIMS}, **{k: val[k][a] for k in IND}})
        f["properties"] = {"cod": a, "provincia": out[-1]["provincia"]}
    with open(OUT / "disagio_sociale.csv", "w", newline="") as fh:
        w = csv.DictWriter(fh, out[0].keys())
        w.writeheader()
        w.writerows(out)
    (OUT / "province_107.geojson").write_text(json.dumps(geo, separators=(",", ":")))
    bundle = {"edizione": editions.pop(), "anni": year, "italia": {k: val[k]["IT"] for k in IND},
              "anno_residenti": POP_YEAR,
              "regioni": {o["regione"]:
                          {"indice": round(index[region[a]], 3), **{d: round(dim[d][region[a]], 3) for d in DIMS},
                           **{k: val[k][region[a]] for k in IND}}
                          for a, o in zip(prov, out)},
              "righe": out, "confini": geo, "confini_regioni": region_lines(geo, out, tmp)}
    write_bundle(bundle)
    print("edizione", bundle["edizione"], "anni", year)
    print("province", len(out), "| indice Italia", round(index["IT"], 2))


if __name__ == "__main__":
    main()
