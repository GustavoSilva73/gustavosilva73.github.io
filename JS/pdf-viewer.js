/* pdf-viewer.js — leitor de PDF como janela Win98 modal, sem PDF.js.
 *
 *  Usa o visualizador nativo do navegador dentro de um <dialog>; nada é
 *  baixado até o leitor clicar. Onde o navegador não exibe PDFs embutidos
 *  (navigator.pdfViewerEnabled === false: Chrome no Android, por ex.),
 *  abre o arquivo numa nova aba.
 *
 *  1) Barra de leitura no post:
 *       <div class="pdf-viewer" data-src="/Ludens_Archive/.../paper.pdf"
 *            data-label="mathesisreinterpreted.pdf · 115 pp."></div>
 *
 *  2) Referências no texto: qualquer <a> que aponte para o mesmo PDF com
 *     #page=N abre o modal já nessa página (Ctrl/⌘/clique do meio continuam
 *     abrindo em nova aba normalmente).
 *
 *  IMPORTANTE: raw.githubusercontent.com serve PDFs como octet-stream com
 *  CSP "sandbox" — o navegador baixa em vez de exibir. Sirva os PDFs pelo
 *  GitHub Pages (mesmo domínio *.github.io), ex.:
 *  https://gustavosilva73.github.io/Ludens_Archive/01_geometria/x.pdf
 */
(() => {
  "use strict";

  const viewers = [...document.querySelectorAll(".pdf-viewer[data-src]")];
  if (!viewers.length) return;

  const canEmbed = navigator.pdfViewerEnabled !== false;
  const abs = (u) => new URL(u, location.href);
  const samePdf = (a, b) => a.origin === b.origin && a.pathname === b.pathname;

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const btn = (text, title, onClick) => {
    const b = el("button", { type: "button", className: "tui-btn", textContent: text, title });
    b.addEventListener("click", onClick);
    return b;
  };
  const linkBtn = (text, href, extra = {}) =>
    el("a", { className: "tui-btn", textContent: text, href, target: "_blank", rel: "noopener", ...extra });

  /* --- o modal (um só por página, criado na primeira abertura) ---------- */
  let dialog, frame, caption, dl, tab;

  function ensureDialog() {
    if (dialog) return;
    frame = el("iframe", { title: "Documento PDF" });
    caption = el("span");
    dl = linkBtn("download", "#", { download: "" });
    tab = linkBtn("nova aba ↗", "#");

    const win = el("div", { className: "window pdf-window" },
      el("div", { className: "title-bar" },
        caption,
        el("div", { className: "title-bar-controls" },
          btn("⛶", "Tela cheia", () => win.requestFullscreen?.()),
          btn("×", "Fechar (Esc)", () => dialog.close()),
        ),
      ),
      el("div", { className: "pdf-bar" }, tab, dl),
      frame,
    );

    dialog = el("dialog", { className: "pdf-dialog" }, win);
    dialog.setAttribute("aria-label", "Leitor de PDF");
    // clique fora da janela fecha
    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    // libera memória do visualizador ao fechar
    dialog.addEventListener("close", () => { frame.src = "about:blank"; });
    document.body.append(dialog);
  }

  function open(src, label, page) {
    const url = abs(src);
    url.hash = page ? `page=${page}` : "";
    if (!canEmbed) { window.open(url, "_blank", "noopener"); return; }

    ensureDialog();
    caption.textContent = `xpdf ${label}${page ? `  —  p. ${page}` : ""}`;
    dl.href = abs(src).href;
    tab.href = url.href;
    // O hash sozinho não força o visualizador a pular de página; recria a navegação.
    frame.src = "about:blank";
    requestAnimationFrame(() => { frame.src = url.href; });
    if (!dialog.open) dialog.showModal();
  }

  /* --- barras inline ---------------------------------------------------- */
  for (const v of viewers) {
    const src = v.dataset.src;
    const label = v.dataset.label || abs(src).pathname.split("/").pop();
    v.replaceChildren(
      el("div", { className: "pdf-bar" },
        el("span", { className: "pdf-label", textContent: `▤ ${label}` }),
        btn(canEmbed ? "ler aqui" : "abrir ↗", "Abrir o PDF", () => open(src, label)),
        linkBtn("download", abs(src).href, { download: "" }),
      ),
    );
    v.dataset.label = label;
  }

  /* --- referências no texto (#page=N) ----------------------------------- */
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest?.("a[href]");
    if (!a || !/\.pdf(#|$)/i.test(a.getAttribute("href"))) return;
    const href = abs(a.href);
    const v = viewers.find((x) => samePdf(abs(x.dataset.src), href));
    if (!v) return;
    e.preventDefault();
    const page = /page=(\d+)/.exec(href.hash)?.[1];
    open(v.dataset.src, v.dataset.label, page);
  });
})();
