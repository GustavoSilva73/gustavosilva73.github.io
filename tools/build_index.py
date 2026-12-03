#!/usr/bin/env python3
"""build_index.py — gera posts.json e search.json a partir de Posts/*.html.

Só usa a biblioteca padrão. Rodar na raiz do site antes do `git push`:

    python3 tools/build_index.py            # escreve posts.json e search.json
    python3 tools/build_index.py --check    # falha (exit 1) se estiverem desatualizados

Metadados lidos do <head> de cada post (todos opcionais):

    <meta name="description"   content="Resumo de uma ou duas linhas.">
    <meta name="ludens:date"   content="2026-11-25">
    <meta name="ludens:tags"   content="phil, math">        (math|phys|phil|games)
    <meta name="ludens:pdf"    content="https://.../paper.pdf">
    <meta name="ludens:status" content="draft">             (draft → fica fora do índice)

Fallbacks: título vem de <title> (sem o sufixo do site) ou do primeiro <h1>/<h2>;
data vem de "Published: AAAA-MM-DD" no texto, depois do último commit git do
arquivo, depois da data de modificação. Arquivos começando com "_" são ignorados
(templates, rascunhos).

posts.json  — metadados leves, carregado pela página inicial.
search.json — texto corrido de cada post, carregado só quando a busca é usada.
"""
from __future__ import annotations

import argparse
import datetime as dt
import html
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
POSTS_DIR = ROOT / "Posts"
OUT_INDEX = ROOT / "posts.json"
OUT_SEARCH = ROOT / "search.json"

SITE_SUFFIX = re.compile(r"\s*[—–|-]\s*The Ludens Topo[iï]\s*$", re.I)
KNOWN_TAGS = ("math", "phys", "phil", "games")
WORDS_PER_MIN = 200          # texto técnico lê-se devagar
SEARCH_CHARS = 60_000        # teto por post no search.json


class PostParser(HTMLParser):
    """Extrai <title>, <meta>, primeiro cabeçalho e texto do .content-area."""

    SKIP = {"script", "style", "noscript", "template", "iframe"}
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input",
            "link", "meta", "source", "track", "wbr"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, str] = {}
        self.title = ""
        self.heading = ""
        self.has_notebook = False
        self.text: list[str] = []
        self._in_title = False
        self._heading_depth = 0
        self._skip = 0
        self._content_depth = 0   # >0 enquanto dentro do primeiro .content-area
        self._depth = 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = (a.get("class") or "").split()
        if tag == "meta" and a.get("name"):
            self.meta[a["name"].lower()] = (a.get("content") or "").strip()
        elif tag == "title":
            self._in_title = True
        if "notebook" in classes:
            self.has_notebook = True
        if tag in self.VOID:
            return
        self._depth += 1
        if tag in self.SKIP:
            self._skip += 1
        if "content-area" in classes and not self._content_depth and not self.text:
            self._content_depth = self._depth
        if tag in ("h1", "h2") and self._content_depth and not self.heading:
            self._heading_depth = self._depth
            self.heading = " "

    def handle_endtag(self, tag):
        if tag in self.VOID:
            return
        if tag == "title":
            self._in_title = False
        if tag in self.SKIP and self._skip:
            self._skip -= 1
        if self._heading_depth == self._depth:
            self._heading_depth = 0
        if self._content_depth == self._depth:
            self._content_depth = -1          # terminou; não reabre
        self._depth -= 1

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        if self._skip or self._content_depth <= 0:
            return
        if self._heading_depth:
            self.heading += data
        self.text.append(data)


def squash(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def strip_tex(s: str) -> str:
    """Remove delimitadores \\( \\) \\[ \\] e comandos TeX para o texto de busca."""
    s = re.sub(r"\\[\(\)\[\]]", " ", s)
    s = re.sub(r"\\[a-zA-Z]+\*?", " ", s)
    s = re.sub(r"[{}_^&$]", " ", s)
    return squash(s)


def git_date(path: Path) -> str | None:
    try:
        out = subprocess.run(
            ["git", "log", "-1", "--format=%cs", "--", str(path)],
            cwd=ROOT, capture_output=True, text=True, timeout=10,
        ).stdout.strip()
        return out or None
    except (OSError, subprocess.SubprocessError):
        return None


def parse_post(path: Path) -> tuple[dict, dict] | None:
    p = PostParser()
    p.feed(path.read_text(encoding="utf-8"))
    if p.meta.get("ludens:status", "").lower() in ("draft", "page", "hidden"):
        return None

    raw_text = squash(" ".join(p.text))
    title = squash(SITE_SUFFIX.sub("", html.unescape(p.title))) or squash(p.heading)

    date = p.meta.get("ludens:date")
    if not date:
        m = re.search(r"Published:\s*(\d{4}-\d{2}-\d{2})", raw_text)
        date = m.group(1) if m else None
    date = date or git_date(path) or dt.date.fromtimestamp(path.stat().st_mtime).isoformat()

    tags = [t.strip().lower() for t in re.split(r"[,\s]+", p.meta.get("ludens:tags", "")) if t.strip()]
    unknown = [t for t in tags if t not in KNOWN_TAGS]
    if unknown:
        print(f"aviso: {path.name}: tags desconhecidas {unknown}", file=sys.stderr)

    words = len(raw_text.split())
    url = path.relative_to(ROOT).as_posix()
    entry = {
        "url": url,
        "title": title,
        "date": date,
        "tags": tags,
        "description": p.meta.get("description", ""),
        "minutes": max(1, round(words / WORDS_PER_MIN)),
        "pdf": p.meta.get("ludens:pdf") or None,
        "notebook": p.has_notebook,
    }
    search = {"url": url, "text": strip_tex(raw_text)[:SEARCH_CHARS]}
    return entry, search


def dump(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, indent=1) + "\n"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true", help="não escreve; falha se houver diferença")
    args = ap.parse_args()

    entries, search = [], []
    for path in sorted(POSTS_DIR.glob("*.html")):
        if path.name.startswith("_"):
            continue
        parsed = parse_post(path)
        if parsed:
            entries.append(parsed[0])
            search.append(parsed[1])

    entries.sort(key=lambda e: (e["date"], e["title"]), reverse=True)
    order = {e["url"]: i for i, e in enumerate(entries)}
    search.sort(key=lambda s: order[s["url"]])

    outputs = {OUT_INDEX: dump({"version": 1, "posts": entries}),
               OUT_SEARCH: dump({"version": 1, "posts": search})}

    stale = [f for f, data in outputs.items()
             if not f.exists() or f.read_text(encoding="utf-8") != data]
    if args.check:
        for f in stale:
            print(f"desatualizado: {f.name}", file=sys.stderr)
        return 1 if stale else 0
    for f in stale:
        f.write_text(outputs[f], encoding="utf-8")
    print(f"{len(entries)} posts · {'atualizado: ' + ', '.join(f.name for f in stale) if stale else 'nada mudou'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
