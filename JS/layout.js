/* layout.js — comportamento de layout comum a todas as páginas.
 *
 *  1. Sidebar colapsável no modo mobile (barra de status TUI).
 *  2. Envolve tabelas largas em .table-scroll para rolagem horizontal.
 *  3. Marca o link da página atual no menu (aria-current).
 *  4. Atalhos de teclado: primeira letra de cada item do menu.
 *  5. Capitular em pixel art (.lettrine).
 *
 *  Carregar com `defer`, depois de JS/sidebar.js:
 *    <script src="JS/layout.js" defer></script>
 */
(() => {
  "use strict";

  const MOBILE = window.matchMedia("(max-width: 860px)");
  const KEY = "ludens:sidebar-collapsed";

  /* --- 1. Sidebar ------------------------------------------------------- */
  function setupSidebar() {
    const side = document.querySelector(".sidebar-window");
    if (!side) return;
    const bar = side.querySelector(":scope > .title-bar");
    if (!bar) {
      // sidebar.js ainda não preencheu a janela: espera pela primeira mutação.
      new MutationObserver((_, obs) => {
        if (side.querySelector(":scope > .title-bar")) { obs.disconnect(); setupSidebar(); markCurrent(); setupHotkeys(); }
      }).observe(side, { childList: true });
      return;
    }
    if (bar.querySelector(".sidebar-toggle")) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sidebar-toggle";
    btn.setAttribute("aria-controls", side.id || "");
    bar.appendChild(btn);

    const read = () => {
      try { return localStorage.getItem(KEY) !== "0"; } catch { return true; }
    };
    const write = (v) => {
      try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* sem storage */ }
    };

    const apply = (collapsed) => {
      const on = MOBILE.matches && collapsed;
      side.classList.toggle("is-collapsed", on);
      btn.textContent = on ? "[+] menu" : "[-] menu";
      btn.setAttribute("aria-expanded", String(!on));
    };

    btn.addEventListener("click", () => {
      const next = !side.classList.contains("is-collapsed");
      write(next);
      apply(next);
    });
    MOBILE.addEventListener("change", () => apply(read()));
    apply(read());
  }

  /* --- 2. Tabelas ------------------------------------------------------- */
  function wrapTables() {
    document.querySelectorAll(".content-area table").forEach((t) => {
      if (t.parentElement.classList.contains("table-scroll")) return;
      const w = document.createElement("div");
      w.className = "table-scroll";
      t.replaceWith(w);
      w.appendChild(t);
    });
  }

  /* --- 3. Link atual ---------------------------------------------------- */
  function markCurrent() {
    const here = location.pathname.replace(/index\.html$/, "");
    document.querySelectorAll(".nav-menu a[href]").forEach((a) => {
      const there = new URL(a.href, location.href).pathname.replace(/index\.html$/, "");
      if (there === here) a.setAttribute("aria-current", "page");
    });
  }

  /* --- 4. Atalhos de teclado no menu ------------------------------------ */
  /* A primeira letra ainda não usada de cada item vira atalho, como nos
   * comandos dos RPGs antigos ("> Look", "> Read", "> Talk") e nos
   * mnemônicos sublinhados do Win98. Ex.: rotule os links no sidebar.js
   * como "Look: posts", "Read: archive", "Talk: about".
   * Teclas só funcionam fora de campos de texto e sem modificadores. */
  const hotkeys = new Map();

  function setupHotkeys() {
    document.querySelectorAll(".nav-menu a[href]").forEach((a) => {
      if (a.querySelector(".hotkey")) return;
      const walker = document.createTreeWalker(a, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const m = /[a-z]/i.exec(node.data);
        if (!m) continue;
        const key = m[0].toLowerCase();
        if (hotkeys.has(key)) return;            // só a primeira letra, se livre
        const rest = node.splitText(m.index);
        rest.splitText(1);
        const span = document.createElement("span");
        span.className = "hotkey";
        rest.replaceWith(span);
        span.append(rest);
        a.setAttribute("aria-keyshortcuts", key.toUpperCase());
        hotkeys.set(key, a);
        return;
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.defaultPrevented) return;
    const t = document.activeElement;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName) || t?.isContentEditable) return;
    if (document.querySelector("dialog[open]")) return;
    const a = hotkeys.get(e.key.toLowerCase());
    if (a) { e.preventDefault(); a.click(); }
  });

  /* --- 5. Capitular em pixels ------------------------------------------- */
  /* <span class="lettrine">M</span> vira uma letra em pixel art (alfabeto
   * desenhado à mão, 7–8 × 11, traço de 2px) dentro de um quadro. As cores
   * vêm do tema (--lc-*). A letra original fica no DOM, oculta visualmente,
   * para leitores de tela, busca e cópia de texto. Letras fora de A–Z
   * mantêm a capitular tipográfica. */
  const GLYPHS = {
    A: "...##...|..####..|.##..##.|.##..##.|##....##|##....##|########|########|##....##|##....##|##....##",
    B: "######.|#######|##...##|##...##|######.|######.|##...##|##...##|##...##|#######|######.",
    C: ".######|#######|##.....|##.....|##.....|##.....|##.....|##.....|##.....|#######|.######",
    D: "#####..|######.|##..###|##...##|##...##|##...##|##...##|##...##|##..###|######.|#####..",
    E: "#######|#######|##.....|##.....|######.|######.|##.....|##.....|##.....|#######|#######",
    F: "#######|#######|##.....|##.....|######.|######.|##.....|##.....|##.....|##.....|##.....",
    G: ".######|#######|##.....|##.....|##.....|##..###|##..###|##...##|##...##|#######|.######",
    H: "##...##|##...##|##...##|##...##|#######|#######|##...##|##...##|##...##|##...##|##...##",
    I: "#######|#######|..###..|..###..|..###..|..###..|..###..|..###..|..###..|#######|#######",
    J: "...####|...####|.....##|.....##|.....##|.....##|.....##|##...##|##...##|#######|.#####.",
    K: "##...##|##..###|##.###.|#####..|####...|####...|#####..|##.###.|##..###|##...##|##...##",
    L: "##.....|##.....|##.....|##.....|##.....|##.....|##.....|##.....|##.....|#######|#######",
    M: "##....##|###..###|########|##.##.##|##.##.##|##....##|##....##|##....##|##....##|##....##|##....##",
    N: "##...##|###..##|###..##|####.##|##.#.##|##.####|##..###|##..###|##...##|##...##|##...##",
    O: ".#####.|#######|##...##|##...##|##...##|##...##|##...##|##...##|##...##|#######|.#####.",
    P: "######.|#######|##...##|##...##|##...##|#######|######.|##.....|##.....|##.....|##.....",
    Q: ".#####.|#######|##...##|##...##|##...##|##...##|##...##|##.####|##..###|#######|.######",
    R: "######.|#######|##...##|##...##|#######|######.|##.##..|##..##.|##..##.|##...##|##...##",
    S: ".######|#######|##.....|##.....|######.|.######|.....##|.....##|.....##|#######|######.",
    T: "#######|#######|..###..|..###..|..###..|..###..|..###..|..###..|..###..|..###..|..###..",
    U: "##...##|##...##|##...##|##...##|##...##|##...##|##...##|##...##|##...##|#######|.#####.",
    V: "##....##|##....##|##....##|##....##|##....##|.##..##.|.##..##.|.##..##.|..####..|..####..|...##...",
    W: "##....##|##....##|##....##|##....##|##....##|##.##.##|##.##.##|########|########|###..###|##....##",
    X: "##....##|##....##|.##..##.|.##..##.|..####..|...##...|..####..|.##..##.|.##..##.|##....##|##....##",
    Y: "##....##|##....##|.##..##.|.##..##.|..####..|...##...|...##...|...##...|...##...|...##...|...##...",
    Z: "########|########|.....##.|....##..|....##..|...##...|..##....|..##....|.##.....|########|########",
  };

  function pixelLettrines() {
    document.querySelectorAll(".lettrine:not(.lettrine--pixel)").forEach((el) => {
      const ch = el.textContent.trim().charAt(0);
      const rows = GLYPHS[ch.toUpperCase()]?.split("|");
      if (!rows) return;
      const W = rows[0].length, H = rows.length;
      let d = "";
      rows.forEach((r, y) => {
        for (const m of r.matchAll(/#+/g)) d += `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`;
      });
      el.removeAttribute("style");                     // estilos inline antigos
      el.classList.add("lettrine--pixel");
      el.innerHTML =
        `<span class="visually-hidden">${ch}</span>` +
        `<svg viewBox="-1 -1 ${W + 3} ${H + 3}" aria-hidden="true" shape-rendering="crispEdges">` +
        `<path class="lc-shadow" transform="translate(1 1)" d="${d}"/>` +
        `<path class="lc-fg" d="${d}"/></svg>`;
    });
  }

  const init = () => { setupSidebar(); wrapTables(); markCurrent(); setupHotkeys(); pixelLettrines(); };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
