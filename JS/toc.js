/* toc.js — margem dos ensaios (layout revista, telas largas).
 *
 * Monta, na coluna vazia à direita do texto, um painel que acompanha a
 * leitura: o sumário das seções (os <h2> do post), a seção atual destacada,
 * um filete que mostra quanto do ensaio já foi lido e dois atalhos (topo e
 * lista de ensaios). Abaixo de 1400px de largura o painel não aparece.
 *
 * Uso: <script src="../JS/toc.js" defer></script> num post com
 * <body class="magazine">. Não precisa de nenhuma outra marcação: as
 * seções sem id ganham um id automático.
 */
(() => {
  "use strict";

  const area = document.querySelector(".magazine .main-window .content-area");
  if (!area) return;

  /* rótulos conforme o idioma da página (<html lang="pt-BR"> ou "en") */
  const PT = (document.documentElement.lang || "").toLowerCase().startsWith("pt");
  const L = PT
    ? { contents: "Sumário", top: "\u2191 Topo", all: "Todos os ensaios" }
    : { contents: "Contents", top: "\u2191 Top", all: "All essays" };

  const slug = (s) => s.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "secao";

  const heads = [...area.querySelectorAll(":scope > h2")];
  const used = new Set();
  heads.forEach((h) => {
    if (!h.id) {
      let id = slug(h.textContent), k = 2;
      while (used.has(id) || document.getElementById(id)) id = `${slug(h.textContent)}-${k++}`;
      h.id = id;
    }
    used.add(h.id);
  });

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };

  const links = heads.map((h) => el("a", { href: `#${h.id}`, textContent: h.textContent.trim() }));

  const bar = el("span", { className: "toc__bar" });
  const pct = el("span", { className: "toc__pct", textContent: "0%" });

  const panel = el("nav", { className: "toc__panel", ariaLabel: L.contents });
  if (links.length >= 2) {
    panel.append(
      el("p", { className: "toc__label", textContent: L.contents }),
      el("ol", { className: "toc__list" }, ...links.map((a) => el("li", {}, a)))
    );
  }
  const home = document.querySelector(".title-bar .site-name")?.getAttribute("href") || "../index.html";
  panel.append(
    el("div", { className: "toc__progress" }, el("span", { className: "toc__track" }, bar), pct),
    el("p", { className: "toc__links" },
      el("a", { href: "#", textContent: L.top, onclick(e) { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); } }),
      " \u00b7 ",
      el("a", { href: home, textContent: L.all }))
  );

  const aside = el("aside", { className: "toc", ariaLabel: L.contents }, panel);
  area.append(aside);
  area.classList.add("has-toc");

  // O painel começa logo abaixo da pintura do cabeçalho.
  const hero = area.querySelector(":scope > .post-hero");
  const place = () => {
    const top = hero ? hero.offsetTop + hero.offsetHeight : 0;
    aside.style.top = `${top}px`;
  };

  // Seção atual e progresso de leitura.
  let ticking = false;
  const update = () => {
    ticking = false;
    const r = area.getBoundingClientRect();
    const start = (hero ? hero.getBoundingClientRect().bottom : r.top) + scrollY;
    const end = r.bottom + scrollY - innerHeight;
    const p = Math.min(1, Math.max(0, (scrollY - start + innerHeight * 0.2) / Math.max(1, end - start)));
    bar.style.transform = `scaleX(${p})`;
    pct.textContent = `${Math.round(p * 100)}%`;

    let cur = -1;
    heads.forEach((h, i) => { if (h.getBoundingClientRect().top < innerHeight * 0.3) cur = i; });
    links.forEach((a, i) => a.toggleAttribute("aria-current", i === cur));
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };

  place();
  update();
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { place(); onScroll(); });
  addEventListener("load", () => { place(); onScroll(); });
  // MathJax e TikZ mudam a altura do texto depois de carregar.
  new ResizeObserver(() => { place(); onScroll(); }).observe(area);
})();
