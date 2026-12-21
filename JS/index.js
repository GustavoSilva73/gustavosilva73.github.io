/* index.js — índice de posts da página inicial.
 *
 *  Lê posts.json (gerado por tools/build_index.py), desenha a lista em
 *  <ul class="terminal-index">, e oferece filtros por área e busca instantânea.
 *  O texto integral (search.json) só é baixado quando a busca é usada.
 *
 *  Marcação esperada:
 *    <div class="index-controls" id="index-controls"></div>
 *    <ul class="terminal-index" id="post-index"></ul>
 *    <p class="index-status" id="index-status"></p>
 *
 *  Estado na URL: ?tag=math&q=yoneda  (links compartilháveis, botão voltar funciona)
 *  Atalhos: "/" foca a busca, Esc limpa.
 */
(() => {
  "use strict";

  const TAGS = {
    math:  { label: "Mathematics", color: "var(--tag-math)" },
    phys:  { label: "Physics",     color: "var(--tag-phys)" },
    phil:  { label: "Philosophy",  color: "var(--tag-phil)" },
    games: { label: "Games",       color: "var(--tag-games)" },
  };

  const $list = document.getElementById("post-index");
  const $controls = document.getElementById("index-controls");
  const $status = document.getElementById("index-status");
  if (!$list) return;

  const base = $list.dataset.base || "";   // prefixo de caminho, se o índice não estiver na raiz
  const limit = Number($list.dataset.limit) || Infinity;

  let posts = [];
  let fullText = null;       // Map url → texto normalizado (após search.json)
  let fullTextPromise = null;
  const state = { tag: null, q: "" };

  /* --- utilidades ------------------------------------------------------- */
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    for (const k of kids) n.append(k);
    return n;
  };

  function highlight(text, terms) {
    if (!terms.length) return document.createTextNode(text);
    const frag = document.createDocumentFragment();
    const n = norm(text);   // NFD+remoção de acentos preserva o comprimento só p/ texto pré-composto
    const safe = n.length === text.length;
    let i = 0;
    while (safe && i < text.length) {
      let best = null;
      for (const t of terms) {
        const j = n.indexOf(t, i);
        if (j !== -1 && (best === null || j < best[0])) best = [j, t.length];
      }
      if (!best) break;
      frag.append(text.slice(i, best[0]), el("mark", { textContent: text.slice(best[0], best[0] + best[1]) }));
      i = best[0] + best[1];
    }
    frag.append(text.slice(i));
    return frag;
  }

  /* --- dados ------------------------------------------------------------ */
  async function loadIndex() {
    const r = await fetch(base + "posts.json", { cache: "no-cache" });
    if (!r.ok) throw new Error(`posts.json: HTTP ${r.status}`);
    const data = await r.json();
    posts = data.posts.map((p) => ({ ...p, _meta: norm(`${p.title} ${p.description} ${p.tags.join(" ")}`) }));
  }

  function loadFullText() {
    fullTextPromise ??= fetch(base + "search.json")
      .then((r) => (r.ok ? r.json() : { posts: [] }))
      .then((d) => { fullText = new Map(d.posts.map((p) => [p.url, norm(p.text)])); render(); })
      .catch(() => { fullText = new Map(); });
    return fullTextPromise;
  }

  /* --- filtragem -------------------------------------------------------- */
  function filtered() {
    const terms = norm(state.q).split(/\s+/).filter(Boolean);
    return {
      terms,
      items: posts.filter((p) => {
        if (state.tag && !p.tags.includes(state.tag)) return false;
        return terms.every((t) => p._meta.includes(t) || (fullText?.get(p.url) ?? "").includes(t));
      }),
    };
  }

  /* --- desenho ---------------------------------------------------------- */
  function renderItem(p, terms) {
    const flags = el("span", { className: "post-flags" });
    const bits = p.tags.map((t) => el("span", { className: `flag-${t}`, textContent: TAGS[t]?.label ?? t }));
    if (p.pdf) bits.push(el("span", { className: "dim", textContent: "treatise (PDF)" }));
    if (p.notebook) bits.push(el("span", { className: "dim", textContent: "notebooks" }));
    if (p.minutes) bits.push(el("span", { className: "dim", textContent: `${p.minutes} min` }));
    bits.forEach((b, i) => { if (i) flags.append(" · "); flags.append(b); });

    // Miniatura: p.image no posts.json ou, se não houver, o frontispício
    // Imagens/frontispicios/<nome-do-post>.jpg. Sem imagem, o item fica só com texto.
    const img = p.image || "Imagens/frontispicios/" + p.url.split("/").pop().replace(/\.html?$/, ".jpg");
    const thumb = el("a", { className: "post-thumb", href: base + p.url, tabIndex: -1, ariaHidden: "true" },
      el("img", { src: base + img, alt: "", loading: "lazy", decoding: "async",
                  onerror() { this.parentElement.remove(); } }));

    const li = el("li", {},
      thumb,
      el("span", { className: "post-date", textContent: p.date }),
      el("a", { className: "post-title", href: base + p.url }, highlight(p.title, terms)),
      flags,
    );
    if (p.description) li.append(el("p", { className: "post-desc" }, highlight(p.description, terms)));
    return li;
  }

  function render() {
    const { terms, items } = filtered();
    const shown = state.q || state.tag ? items : items.slice(0, limit);
    $list.replaceChildren(...shown.map((p) => renderItem(p, terms)));

    if ($status) {
      const n = (k) => `${k} essay${k === 1 ? "" : "s"}`;
      const parts = [shown.length === posts.length ? n(posts.length) : `${shown.length} of ${n(posts.length)}`];
      if (state.tag) parts.push(`in ${TAGS[state.tag]?.label ?? state.tag}`);
      if (state.q) parts.push(`matching \u201c${state.q}\u201d`);
      if (state.q && !fullText) parts.push("(searching the full text\u2026)");
      if (!shown.length) parts.push("\u2014 nothing found");
      $status.textContent = parts.join(" ");
    }

    $controls?.querySelectorAll(".tag-btn").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.tag === (state.tag ?? "")));
    });
  }

  function syncURL() {
    const u = new URL(location.href);
    state.tag ? u.searchParams.set("tag", state.tag) : u.searchParams.delete("tag");
    state.q ? u.searchParams.set("q", state.q) : u.searchParams.delete("q");
    history.replaceState(null, "", u);
  }

  /* --- controles -------------------------------------------------------- */
  function buildControls() {
    if (!$controls) return null;
    const group = el("div", { className: "tag-filter", role: "group", ariaLabel: "Filtrar por área" });
    const mk = (tag, label, color) => {
      const b = el("button", { type: "button", className: "tag-btn", textContent: label });
      b.dataset.tag = tag;
      if (color) b.style.setProperty("--tag-color", color);
      b.addEventListener("click", () => {
        state.tag = tag && state.tag !== tag ? tag : null;
        syncURL(); render();
      });
      return b;
    };
    group.append(mk("", "All"));
    for (const [k, v] of Object.entries(TAGS)) group.append(mk(k, v.label, v.color));

    const input = el("input", { type: "search", placeholder: "search…", autocomplete: "off", spellcheck: false });
    input.setAttribute("aria-label", "Buscar posts");
    input.value = state.q;
    let t;
    input.addEventListener("input", () => {
      clearTimeout(t);
      t = setTimeout(() => { state.q = input.value.trim(); syncURL(); render(); }, 80);
    });
    input.addEventListener("focus", loadFullText, { once: true });

    $controls.append(group, el("label", { className: "search-box" }, input));
    return input;
  }

  function bindKeys(input) {
    if (!input) return;
    document.addEventListener("keydown", (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) ||
                     document.activeElement?.isContentEditable;
      if (e.key === "/" && !typing) { e.preventDefault(); input.focus(); }
      else if (e.key === "Escape" && document.activeElement === input) {
        input.value = ""; state.q = ""; syncURL(); render(); input.blur();
      }
    });
  }

  /* --- início ----------------------------------------------------------- */
  (async () => {
    const params = new URLSearchParams(location.search);
    state.tag = TAGS[params.get("tag")] ? params.get("tag") : null;
    state.q = params.get("q") ?? "";

    try {
      await loadIndex();
    } catch (err) {
      $list.replaceChildren(el("li", { className: "dim", textContent:
        `erro: não foi possível ler posts.json (${err.message}). ` +
        (location.protocol === "file:" ? "Abra via servidor local: python3 -m http.server" : "") }));
      return;
    }
    const input = buildControls();
    bindKeys(input);
    if (state.q) loadFullText();
    render();
  })();
})();
