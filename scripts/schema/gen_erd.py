#!/usr/bin/env python3
"""Regenerate docs/erd.html from docs/schema.sql (stdlib only).

Keeps the page shell (styles, header, callouts, footer, script) from the existing erd.html and rebuilds
the counts, legend and every domain block from the schema. Entity status tags come from a STATUS map
in the existing page; tables not in it default to "approved". Override with --built/--approved.

Usage: python3 scripts/schema/gen_erd.py [--date "11 Dec 2026"] [--iso 2026-12-11]
"""
import argparse, html, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = ROOT / "docs/schema.sql"
ERD = ROOT / "docs/erd.html"
AUDIT_COLS = {"created_by", "updated_by"}


def strip_comment(line):
    """Split SQL line into (code, comment) on the first -- outside quotes."""
    q = False
    for i, ch in enumerate(line):
        if ch == "'":
            q = not q
        elif not q and line.startswith("--", i):
            return line[:i], line[i + 2:].strip()
    return line, ""


def parse(sql):
    lines = sql.splitlines()
    domains, tables, alter_fks = [], {}, []
    cur_domain, pending_comment = None, []
    i = 0
    while i < len(lines):
        ln = lines[i]
        m = re.match(r"^-- (\d+)\. (.+)$", ln)
        if m and i > 0 and lines[i - 1].startswith("-- ====="):
            cur_domain = {"n": int(m.group(1)), "header": m.group(2).strip(), "tables": []}
            domains.append(cur_domain)
            pending_comment = []
            i += 1
            continue
        if re.match(r"^-- =+$", ln) and i + 2 < len(lines) and re.match(r"^-- =+$", lines[i + 2]) \
                and not re.match(r"^-- \d+\.", lines[i + 1]):
            cur_domain = None  # INDEXES / SEED etc.
        if ln.startswith("-- ") and not ln.startswith("-- ="):
            pending_comment.append(ln[3:].strip())
        elif ln.strip() == "":
            pending_comment = []
        m = re.match(r"^CREATE TABLE (\w+) \($", ln)
        if m:
            name = m.group(1)
            body = []
            i += 1
            while not lines[i].startswith(");"):
                body.append(lines[i])
                i += 1
            t = parse_table(name, body)
            t["note"] = " ".join(pending_comment)
            pending_comment = []
            tables[name] = t
            if cur_domain is not None:
                cur_domain["tables"].append(name)
        m = re.match(r"^ALTER TABLE (\w+)\s+ADD CONSTRAINT", ln)
        if m:
            stmt, k = strip_comment(ln)[0], i
            while ";" not in stmt and k + 1 < len(lines):
                k += 1
                stmt += " " + strip_comment(lines[k])[0]
            m2 = re.search(r"FOREIGN KEY \((\w+)\)\s+REFERENCES (\w+)\(", stmt)
            if m2:
                alter_fks.append((m.group(1), m2.group(1), m2.group(2)))
        i += 1
    for tbl, col, ref in alter_fks:
        for c in tables[tbl]["cols"]:
            if c["name"] == col:
                c["fk"] = ref
    return domains, tables


def parse_table(name, body):
    cols, pk, uks = [], [], []
    stmts, buf, depth, comment = [], "", 0, ""
    for ln in body:
        code, cmt = strip_comment(ln)
        if not buf.strip():
            comment = cmt
        elif cmt and not comment:
            comment = cmt
        buf += " " + code.strip()
        depth += code.count("(") - code.count(")")
        if depth == 0 and buf.strip():
            stmts.append((buf.strip().rstrip(","), comment))
            buf, comment = "", ""
    for st, cmt in stmts:
        up = st.upper()
        m = re.match(r"(?:CONSTRAINT \w+ )?PRIMARY KEY \(([^)]+)\)", st, re.I)
        if m:
            pk += [x.strip() for x in m.group(1).split(",")]
            continue
        m = re.match(r"(?:CONSTRAINT \w+ )?UNIQUE \(([^)]+)\)", st, re.I)
        if m:
            uks.append([x.strip() for x in m.group(1).split(",")])
            continue
        if re.match(r"(CONSTRAINT|CHECK|FOREIGN KEY)\b", up):
            continue
        m = re.match(r"(\w+)\s+(.+)$", st)
        cname, rest = m.group(1), m.group(2)
        tm = re.match(r"([A-Za-z_]+(?:\s+PRECISION)?(?:\(\d+(?:,\s*\d+)?\))?(?:\[\])?)", rest)
        ctype = tm.group(1).lower()
        ctype = {"int": "integer", "smallint[]": "int2[]"}.get(ctype, ctype)
        c = {"name": cname, "type": ctype, "comment": cmt,
             "notnull": "NOT NULL" in up or "PRIMARY KEY" in up,
             "pk": "PRIMARY KEY" in up, "uk": bool(re.search(r"\bUNIQUE\b", up)),
             "fk": None}
        fm = re.search(r"REFERENCES (\w+)\(", st, re.I)
        if fm:
            c["fk"] = fm.group(1)
        cols.append(c)
    for c in cols:
        if c["name"] in pk:
            c["pk"] = True
            c["notnull"] = True
        for u in uks:
            if u == [c["name"]]:
                c["uk"] = True
    return {"name": name, "cols": cols}


def base_type(t):
    return re.sub(r"\(.*\)", "", t).replace(" ", "_").replace("[]", "_array")


def keys(c):
    k = []
    if c["pk"]:
        k.append("PK")
    if c["fk"]:
        k.append("FK")
    if c["uk"] and not c["pk"]:
        k.append("UK")
    return ",".join(k)


def mermaid(dom, tables):
    out = ["erDiagram"]
    names = dom["tables"]
    stubs, rels = set(), []
    for n in names:
        t = tables[n]
        out.append(f"    {n} {{")
        for c in t["cols"]:
            k = keys(c)
            out.append(f"        {base_type(c['type'])} {c['name']}" + (f" {k}" if k else ""))
        out.append("    }")
        for c in t["cols"]:
            if c["fk"] and c["name"] not in AUDIT_COLS:
                if c["fk"] not in names:
                    stubs.add(c["fk"])
                left = "||" if c["notnull"] else "|o"
                single_pk = c["pk"] and sum(1 for x in t["cols"] if x["pk"]) == 1
                right = "o|" if c["uk"] or single_pk else "o{"
                rels.append(f'    {c["fk"]} {left}--{right} {n} : "{c["name"]}"')
    for s in sorted(stubs):
        out += [f"    {s} {{", "        uuid id PK", "    }"]
    return "\n".join(out + rels) + "\n"


def card(t, tag):
    e = html.escape
    rows = []
    for c in t["cols"]:
        badges = ""
        if c["pk"]:
            badges += '<span class="badge badge-pk">PK</span> '
        if c["fk"]:
            badges += f'<span class="badge badge-fk" title="→ {c["fk"]}">FK</span> '
        if c["uk"] and not c["pk"]:
            badges += '<span class="badge badge-uk">UK</span> '
        title = f' title="{e(c["comment"])}"' if c["comment"] else ""
        typ = c["type"] + ("" if c["notnull"] else "?")
        prop = ' <span class="badge badge-prop">P</span>' if "PROPOSED" in c["comment"] else ""
        rows.append(f'<div class="field-row"{title}><span class="field-name">{badges}{c["name"]}{prop}</span>'
                    f'<span class="field-type">{e(typ)}</span></div>')
    refs = sorted({c["fk"] for c in t["cols"] if c["fk"] and c["name"] not in AUDIT_COLS})
    note = t["note"]
    if refs:
        note = (note + " " if note else "") + "References: " + ", ".join(refs) + "."
    note_html = f'<div class="field-note">{e(note, quote=False)}</div>' if note else ""
    label = {"built": "Built", "approved": "Approved", "proposed": "Proposed"}[tag]
    return (f'<div class="entity-card" id="t-{t["name"]}"><div class="entity-card-head"><span class="entity-name">'
            f'{t["name"]}</span><span class="entity-tag tag-{tag}">{label}</span></div><div class="entity-fields">'
            + "".join(rows) + f"</div>{note_html}</div>")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", required=True, help='e.g. "11 Dec 2026"')
    ap.add_argument("--iso", required=True, help="e.g. 2026-12-11")
    ap.add_argument("--schema", default=str(SCHEMA))
    ap.add_argument("--erd", default=str(ERD))
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    domains, tables = parse(Path(a.schema).read_text(encoding="utf-8"))
    page = Path(a.erd).read_text(encoding="utf-8")

    old_tags = dict(re.findall(r'<div class="entity-card" id="t-(\w+)">.*?entity-tag tag-(\w+)"', page))
    tags = {}
    for n in tables:
        tag = old_tags.get(n, "approved")
        tags[n] = "approved" if tag == "proposed" else tag
    # proposed only if the schema still marks the table PROPOSED in its domain header
    for d in domains:
        if re.search(r"\bPROPOSED\b", d["header"]) and "rest of P1" not in d["header"]:
            for n in d["tables"]:
                if tags[n] != "built":
                    tags[n] = "proposed"

    meta = {}
    for m in re.finditer(r'<div class="domain-block" id="d-(\d+)"><div class="domain-header"><div class="domain-swatch" '
                         r'style="background:var\((--[\w-]+)\)"></div><div class="domain-name"[^>]*>\d+\. ([^<]+)</div>'
                         r'<div class="domain-desc">([^<]*)</div>', page):
        meta[int(m.group(1))] = {"var": m.group(2), "title": m.group(3), "desc": m.group(4).split(" · features/")[0]}

    blocks = []
    for d in domains:
        md = meta[d["n"]]
        hm = re.search(r"\((.+)\)\s*$", d["header"])
        extra = f" · {html.escape(hm.group(1))}" if hm and hm.group(1).startswith("features/") else ""
        cards = "".join(card(tables[n], tags[n]) for n in d["tables"])
        blocks.append(
            f'<div class="domain-block" id="d-{d["n"]}"><div class="domain-header"><div class="domain-swatch" '
            f'style="background:var({md["var"]})"></div><div class="domain-name" style="color:var({md["var"]})">'
            f'{d["n"]}. {md["title"]}</div><div class="domain-desc">{md["desc"]}{extra}</div></div>'
            f'<details class="domain-erd" open><summary>Diagram</summary><div class="erd-frame"><pre class="mermaid">\n'
            f'{mermaid(d, tables)}</pre></div></details><div class="domain-tables">{cards}</div></div>')

    start = page.index('<div class="domains-grid">') + len('<div class="domains-grid">')
    end = page.index('<footer class="page-footer">')
    page = page[:start] + "".join(blocks) + "</div>\n" + page[end:]

    n = len([t for d in domains for t in d["tables"]])
    cnt = {k: sum(1 for d in domains for t in d["tables"] if tags[t] == k) for k in ("built", "approved", "proposed")}
    page = re.sub(r"<strong>\d+ domains</strong> · \d+ tables", f"<strong>{len(domains)} domains</strong> · {n} tables", page)
    page = re.sub(r"<strong>Built</strong> \d+ · <strong>Approved</strong> \d+ · <strong>Proposed</strong> \d+",
                  f"<strong>Built</strong> {cnt['built']} · <strong>Approved</strong> {cnt['approved']} · "
                  f"<strong>Proposed</strong> {cnt['proposed']}", page)
    page = re.sub(r"<strong>Updated:</strong> [^<]+", f"<strong>Updated:</strong> {a.date}", page)
    page = re.sub(r"Generated from docs/schema.sql \([\d-]+\)", f"Generated from docs/schema.sql ({a.iso})", page)
    for d in domains:
        page = re.sub(rf'(href="#d-{d["n"]}">.*?<span class="legend-count">)\d+(</span>)',
                      rf"\g<1>{len(d['tables'])}\g<2>", page, count=1)
    Path(a.out or a.erd).write_text(page, encoding="utf-8")
    print(f"{len(domains)} domains · {n} tables · {cnt}", file=sys.stderr)


if __name__ == "__main__":
    main()
