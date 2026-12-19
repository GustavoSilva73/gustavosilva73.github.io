#!/usr/bin/env python3
"""fix_about.py — põe uma página antiga na estrutura padrão dos posts.

Uso (na raiz do site):  python3 fix_about.py Posts/about.html

- Guarda o original em Posts/about.html.bak.
- No <head>: theme.js antes do CSS e layout.js com defer (se faltarem).
- No <body>: a primeira <div class="window"> vira <main class="window main-window">,
  dentro de <div class="desktop-grid">, com a barra lateral (sidebar.js) antes.
- class="post-metadata" vira class="post-meta".
- O style="…" da janela antiga sai (brigaria com a grade).
- Não altera o conteúdo; só lista os style="…" que restarem.
"""
import re, sys, shutil
from html.parser import HTMLParser

path = sys.argv[1] if len(sys.argv) > 1 else "Posts/about.html"
src = open(path, encoding="utf-8").read()

if "desktop-grid" in src:
    sys.exit(f"{path} já tem .desktop-grid; nada a fazer.")

# --- localizar a primeira <div class="window"> e o seu </div> correspondente
class Finder(HTMLParser):
    VOID = {"area","base","br","col","embed","hr","img","input","link","meta","source","track","wbr"}
    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.start = self.end = None
        self.depth = 0
    def handle_starttag(self, tag, attrs):
        if self.end is not None or tag in self.VOID:
            return
        if self.start is None:
            if tag == "div" and "window" in (dict(attrs).get("class") or "").split():
                self.start = self.getpos(); self.depth = 1
        elif tag == "div":
            self.depth += 1
    def handle_endtag(self, tag):
        if self.start is not None and self.end is None and tag == "div":
            self.depth -= 1
            if self.depth == 0:
                self.end = self.getpos()

f = Finder(); f.feed(src)
if f.start is None or f.end is None:
    sys.exit("Não encontrei a <div class=\"window\"> com o fechamento; mande o arquivo.")

lines = src.split("\n")
def offset(pos):
    line, col = pos
    return sum(len(l) + 1 for l in lines[:line - 1]) + col

s0 = offset(f.start)
open_end = src.index(">", s0) + 1
e0 = offset(f.end)
close_end = src.index(">", e0) + 1

open_tag = src[s0:open_end]
new_open = re.sub(r"^<div", "<main", open_tag)
new_open = re.sub(r'class="([^"]*)"', lambda m: f'class="{m.group(1)} main-window"', new_open, count=1)
# o style="" da janela antiga (margens, largura) brigaria com a grade: sai
new_open = re.sub(r'\s+style="[^"]*"', "", new_open)

indent = "    "
before = (f'<div class="desktop-grid">\n\n'
          f'{indent}<!-- Barra lateral (gerada por JS/sidebar.js) -->\n'
          f'{indent}<nav class="window sidebar-window" id="sidebar" aria-label="Navegação"></nav>\n'
          f'{indent}<script src="../JS/sidebar.js"></script>\n\n'
          f'{indent}')
out = src[:s0] + before + new_open + src[open_end:e0] + "</main>\n\n</div>" + src[close_end:]

# --- <head>
if "theme.js" not in out:
    out = re.sub(r'(\s*)(<link rel="stylesheet" href="\.\./CSS/style\.css">)',
                 r'\1<script src="../JS/theme.js"></script>\1\2', out, count=1)
if "layout.js" not in out:
    out = out.replace("</head>", '    <script src="../JS/layout.js" defer></script>\n</head>', 1)

out = out.replace('class="post-metadata"', 'class="post-meta"')

shutil.copy(path, path + ".bak")
open(path, "w", encoding="utf-8").write(out)
print(f"{path} convertido (original em {path}.bak).")

for n, line in enumerate(out.split("\n"), 1):
    if 'style="' in line:
        print(f"  style inline na linha {n}: {line.strip()[:110]}")
