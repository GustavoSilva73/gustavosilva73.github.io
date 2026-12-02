/* layout.js — comportamento de layout comum a todas as páginas.
 *
 *  1. Sidebar colapsável no modo mobile (barra de status TUI).
 *  2. Envolve tabelas largas em .table-scroll para rolagem horizontal.
 *  3. Marca o link da página atual no menu (aria-current).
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
        if (side.querySelector(":scope > .title-bar")) { obs.disconnect(); setupSidebar(); markCurrent(); }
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

  const init = () => { setupSidebar(); wrapTables(); markCurrent(); };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
