/* theme.js — tema (só "paper", dark academia), largura do texto e linha rúnica.
 *
 *  Carregar SÍNCRONO no <head>, antes do CSS ser aplicado ao corpo, para
 *  evitar o "flash" do tema errado:
 *    <script src="JS/theme.js"></script>
 *
 *  - Há um tema só: data-theme="paper" (dark academia). O tema azul e o
 *    botão de troca foram removidos; uma escolha antiga salva é apagada.
 *  - Botão [↔]/[▯]: texto na largura da janela ou em coluna de leitura.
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
  const root = document.documentElement;

  function apply() {
    root.dataset.theme = "paper";
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
      meta = Object.assign(document.createElement("meta"), { name: "theme-color" });
      document.head.append(meta);
    }
    meta?.setAttribute("content", "#1d1611");
  }

  apply();
  try { localStorage.removeItem(KEY); } catch { /* sem storage */ }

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

  // mantém abas abertas sincronizadas
  window.addEventListener("storage", (e) => {
    if (e.key === WKEY) applyWidth(getW());
  });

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
      wbtn = document.createElement("button");
      wbtn.type = "button";
      wbtn.className = "width-btn";
      wbtn.addEventListener("click", () => {
        const next = root.dataset.width === "wide" ? "column" : "wide";
        try { localStorage.setItem(WKEY, next); } catch { /* sem storage */ }
        applyWidth(next);
      });
      bar.prepend(wbtn);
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
