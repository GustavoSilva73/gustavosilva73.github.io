/* theme.js — tema (paper | britannia), fase da lua e linha rúnica.
 *
 *  Carregar SÍNCRONO no <head>, antes do CSS ser aplicado ao corpo, para
 *  evitar o "flash" do tema errado:
 *    <script src="JS/theme.js"></script>
 *
 *  - Sem escolha salva, segue o sistema: claro → paper, escuro → britannia.
 *  - O botão [theme] é injetado na primeira barra de título com controles
 *    (janela de cabeçalho ou, nos posts, a janela principal).
 *  - A escolha fica em localStorage; Alt+clique volta a seguir o sistema.
 *  - Botão [↔]/[▯]: texto na largura da janela ou em coluna de leitura.
 *  - Lua: fase real, calculada a partir de uma lua nova de referência.
 *  - Runas: se nenhuma fonte do sistema tiver o bloco rúnico do Unicode,
 *    a linha .runic é escondida (em vez de mostrar quadradinhos).
 */
(() => {
  "use strict";
  if (window.__ludensTheme) return;          // proteção contra inclusão duplicada
  window.__ludensTheme = true;

  const KEY = "ludens:theme";
  const WKEY = "ludens:width";               // "wide" (padrão) | "column"
  const WIDTHS = { wide: "↔", column: "▯" };
  const THEMES = { paper: "academia", britannia: "britannia" };
  const root = document.documentElement;
  const dark = window.matchMedia("(prefers-color-scheme: dark)");

  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const save = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch { /* sem storage */ } };
  const preferred = () => (THEMES[saved()] ? saved() : dark.matches ? "britannia" : "paper");

  let btn = null;

  function apply(theme) {
    root.dataset.theme = theme;
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
      meta = Object.assign(document.createElement("meta"), { name: "theme-color" });
      document.head.append(meta);
    }
    meta?.setAttribute("content", theme === "britannia" ? "#2e2924" : "#000080");
    if (btn) {
      btn.textContent = `[${THEMES[theme]}]`;
      btn.title = `Tema: ${THEMES[theme]}${saved() ? "" : " (segue o sistema)"} — clique para trocar, Alt+clique para seguir o sistema`;
    }
  }

  apply(preferred());

  /* --- largura do texto ------------------------------------------------- */
  let wbtn = null;
  const getW = () => { try { return localStorage.getItem(WKEY) === "column" ? "column" : "wide"; } catch { return "wide"; } };
  function applyWidth(w) {
    root.dataset.width = w;
    if (wbtn) {
      wbtn.textContent = `[${WIDTHS[w]}]`;
      wbtn.title = w === "wide" ? "Texto na largura da janela — clique para coluna de leitura"
                                : "Coluna de leitura — clique para usar a largura da janela";
    }
  }
  applyWidth(getW());

  dark.addEventListener("change", () => { if (!saved()) apply(preferred()); });
  // mantém abas abertas sincronizadas
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) apply(preferred());
    if (e.key === WKEY) applyWidth(getW());
  });

  /* --- lua ------------------------------------------------------------- */
  const SYNODIC = 29.530588853;
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);   // lua nova de referência
  const PHASES = ["new moon", "waxing crescent", "first quarter", "waxing gibbous",
                  "full moon", "waning gibbous", "last quarter", "waning crescent"];

  function moon() {
    const age = (((Date.now() - NEW_MOON) / 864e5) % SYNODIC + SYNODIC) % SYNODIC;
    const f = age / SYNODIC;                                   // 0 = nova, .5 = cheia
    const lit = (1 - Math.cos(2 * Math.PI * f)) / 2;           // fração iluminada
    const name = PHASES[Math.floor(f * 8 + 0.5) % 8];

    // Disco 12×12: terminador como elipse de semi-eixo |cos|
    const r = 5, k = Math.cos(2 * Math.PI * f) * r;
    const waxing = f < 0.5;
    const outer = `M6 1 A${r} ${r} 0 0 ${waxing ? 1 : 0} 6 11`;
    const inner = `A${Math.abs(k).toFixed(2)} ${r} 0 0 ${(k > 0) === waxing ? 0 : 1} 6 1`;
    const svg = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">` +
      `<circle cx="6" cy="6" r="${r}" fill="none" stroke="currentColor" stroke-width=".8" opacity=".5"/>` +
      `<path d="${outer} ${inner}Z" fill="currentColor"/></svg>`;

    const span = document.createElement("span");
    span.className = "moon";
    span.title = `${name}, ${Math.round(lit * 100)}% iluminada`;
    span.innerHTML = `${svg}<span class="moon-label">${name} ${Math.round(lit * 100)}%</span>`;
    return span;
  }

  /* --- runas ----------------------------------------------------------- */
  function runesSupported(el) {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return true;
    ctx.font = `32px ${getComputedStyle(el).fontFamily}`;
    // Glifos ausentes viram a mesma caixa (.notdef): mesma largura que
    // caracteres de uso privado, que nenhuma fonte comum define.
    const runes = ctx.measureText("ᛚᚢᛞᛖᚾᛋ").width;
    const tofu = ctx.measureText("").width;
    return Math.abs(runes - tofu) > 1;
  }

  /* --- montagem no DOM ------------------------------------------------- */
  function mount() {
    let bar = document.querySelector(".header-window .title-bar-controls") ||
              document.querySelector(".main-window .title-bar-controls");
    // Páginas antigas sem .title-bar-controls: cria o contêiner na barra principal.
    if (!bar) {
      const title = document.querySelector(".header-window .title-bar, .main-window .title-bar");
      if (title) {
        bar = Object.assign(document.createElement("div"), { className: "title-bar-controls" });
        title.append(bar);
      }
    }
    if (bar) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.className = "theme-btn";
      btn.addEventListener("click", (e) => {
        if (e.altKey) { save(null); }
        else { save(root.dataset.theme === "britannia" ? "paper" : "britannia"); }
        apply(preferred());
      });
      wbtn = document.createElement("button");
      wbtn.type = "button";
      wbtn.className = "width-btn";
      wbtn.addEventListener("click", () => {
        const next = root.dataset.width === "wide" ? "column" : "wide";
        try { localStorage.setItem(WKEY, next); } catch { /* sem storage */ }
        applyWidth(next);
      });
      bar.prepend(moon(), wbtn, btn);
      apply(root.dataset.theme);
      applyWidth(root.dataset.width);
    }

    const runic = document.querySelector(".runic");
    if (runic && !runesSupported(runic)) root.classList.add("runes-missing");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
