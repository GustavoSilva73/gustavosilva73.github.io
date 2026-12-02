/* notebook.js — renderiza .ipynb com o CSS do blog e executa no navegador.
 *
 *  Marcação:
 *    <div class="notebook" data-src="../Notebooks/flrw.ipynb"
 *         data-label="flrw.ipynb"></div>
 *
 *  - A renderização é estática: células markdown (com LaTeX via MathJax),
 *    código e as saídas já gravadas no .ipynb (texto, PNG, SVG, HTML, erros).
 *  - "▶ run all" ou o prompt "In [n]" de cada célula carrega o Pyodide
 *    (CPython em WebAssembly, ~10 MB) SÓ no primeiro clique. Pacotes
 *    (numpy, scipy, matplotlib, sympy…) são baixados conforme os imports.
 *  - "edit" torna as células editáveis antes de executar.
 *  - Todas as células de todos os notebooks da página partilham um namespace
 *    por notebook.
 *
 *  Limites: só Python puro e pacotes do Pyodide (sem SageMath, sem
 *  widgets ipywidgets, sem acesso a arquivos locais do leitor).
 */
(() => {
  "use strict";

  const PYODIDE_VERSION = "0.27.0";   // atualize aqui; ver https://github.com/pyodide/pyodide/releases
  const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

  const books = document.querySelectorAll(".notebook[data-src]");
  if (!books.length) return;

  /* --- utilidades ------------------------------------------------------- */
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const src = (x) => (Array.isArray(x) ? x.join("") : x ?? "");
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");

  /* --- markdown mínimo (seguro: o HTML bruto é escapado) ----------------- */
  function markdown(md) {
    const stash = [];
    const keep = (html) => `\u0000${stash.push(html) - 1}\u0000`;

    // 1. protege matemática e código antes de qualquer transformação
    md = md
      .replace(/```[^\n]*\n([\s\S]*?)```/g, (_, c) => keep(`<pre><code>${esc(c)}</code></pre>`))
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => keep(`\\[${esc(m)}\\]`))
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => keep(`\\[${esc(m)}\\]`))
      .replace(/(^|[^\\])\$([^$\n]+?)\$/g, (_, p, m) => p + keep(`\\(${esc(m)}\\)`))
      .replace(/`([^`\n]+)`/g, (_, c) => keep(`<code>${esc(c)}</code>`));

    const inline = (s) => esc(s)
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img alt="$1" src="$2">')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
      .replace(/(^|\W)_([^_\n]+)_(?=\W|$)/g, "$1<em>$2</em>");

    // 2. blocos
    const out = [];
    let list = null, para = [];
    const flushPara = () => { if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`); para = []; };
    const flushList = () => { if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`); list = null; };

    for (const line of md.split("\n")) {
      let m;
      if (!line.trim()) { flushPara(); flushList(); }
      else if ((m = /^(#{1,6})\s+(.*)/.exec(line))) {
        flushPara(); flushList();
        const lvl = Math.min(m[1].length + 2, 6);   // h1 do notebook → h3 no post
        out.push(`<h${lvl}>${inline(m[2])}</h${lvl}>`);
      } else if ((m = /^\s*([-*+]|\d+\.)\s+(.*)/.exec(line))) {
        flushPara();
        const tag = /\d/.test(m[1]) ? "ol" : "ul";
        if (!list || list.tag !== tag) { flushList(); list = { tag, items: [] }; }
        list.items.push(m[2]);
      } else if ((m = /^>\s?(.*)/.exec(line))) {
        flushPara(); flushList();
        out.push(`<blockquote>${inline(m[1])}</blockquote>`);
      } else if (/^\u0000\d+\u0000$/.test(line.trim())) {
        flushPara(); flushList(); out.push(line.trim());
      } else if (list && /^\s{2,}/.test(line)) {
        list.items[list.items.length - 1] += " " + line.trim();
      } else { flushList(); para.push(line.trim()); }
    }
    flushPara(); flushList();

    // 3. devolve o que foi protegido
    return out.join("\n").replace(/\u0000(\d+)\u0000/g, (_, i) => stash[i]);
  }

  /* --- saídas ----------------------------------------------------------- */
  function renderOutput(o) {
    if (o.output_type === "stream") {
      return el("div", { className: o.name === "stderr" ? "nb-err" : "", textContent: src(o.text) });
    }
    if (o.output_type === "error") {
      return el("div", { className: "nb-err", textContent: stripAnsi((o.traceback || [`${o.ename}: ${o.evalue}`]).join("\n")) });
    }
    const d = o.data || {};
    if (d["image/png"]) return el("img", { src: `data:image/png;base64,${src(d["image/png"]).trim()}`, alt: "figura" });
    if (d["image/svg+xml"]) return el("img", { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src(d["image/svg+xml"]))}`, alt: "figura" });
    if (d["text/html"]) { const div = el("div"); div.innerHTML = src(d["text/html"]); return div; }
    if (d["text/latex"]) return el("div", { textContent: src(d["text/latex"]) });
    return el("div", { textContent: src(d["text/plain"]) });
  }

  /* --- Pyodide (carregado uma vez, sob demanda) -------------------------- */
  let pyodideReady = null;
  let currentOut = null;   // para onde vão stdout/stderr da célula em execução

  function loadScript(url) {
    return new Promise((ok, fail) => {
      document.head.append(el("script", { src: url, onload: ok, onerror: () => fail(new Error(`falha ao carregar ${url}`)) }));
    });
  }

  const HELPER = `
import os, sys, io, base64, traceback
os.environ.setdefault("MPLBACKEND", "Agg")
from pyodide.code import eval_code_async

def _ludens_new_ns():
    return {"__name__": "__main__"}

async def _ludens_run(code, ns):
    res = {"repr": None, "images": [], "error": None}
    try:
        val = await eval_code_async(code, ns, return_mode="last_expr")
        if val is not None:
            res["repr"] = repr(val)
    except BaseException:
        et, ev, tb = sys.exc_info()
        frames = [f for f in traceback.extract_tb(tb) if f.filename == "<exec>"]
        res["error"] = "".join(traceback.format_list(frames) + traceback.format_exception_only(et, ev))
    if "matplotlib.pyplot" in sys.modules:
        plt = sys.modules["matplotlib.pyplot"]
        for n in plt.get_fignums():
            buf = io.BytesIO()
            plt.figure(n).savefig(buf, format="png", dpi=110, bbox_inches="tight")
            res["images"].append(base64.b64encode(buf.getvalue()).decode())
        plt.close("all")
    return res
`;

  function pyodide(setStatus) {
    pyodideReady ??= (async () => {
      setStatus(`baixando Pyodide ${PYODIDE_VERSION} (~10 MB)…`);
      await loadScript(PYODIDE_URL + "pyodide.js");
      const py = await window.loadPyodide({ indexURL: PYODIDE_URL });
      py.setStdout({ batched: (s) => currentOut?.append(el("div", { textContent: s })) });
      py.setStderr({ batched: (s) => currentOut?.append(el("div", { className: "nb-err", textContent: s })) });
      await py.runPythonAsync(HELPER);
      return py;
    })();
    pyodideReady.catch(() => { pyodideReady = null; });
    return pyodideReady;
  }

  /* --- um notebook ------------------------------------------------------ */
  async function mount(box) {
    const url = new URL(box.dataset.src, location.href);
    const label = box.dataset.label || url.pathname.split("/").pop();
    const status = el("span", { className: "nb-status", textContent: "estático" });
    const setStatus = (s) => { status.textContent = s; };

    let nb;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      nb = await r.json();
    } catch (err) {
      box.replaceChildren(el("p", { className: "dim mono", textContent: `erro ao ler ${label}: ${err.message}` }));
      return;
    }

    let counter = 0;
    let ns = null;           // namespace Python deste notebook
    let busy = false;
    const codeCells = [];
    const body = el("div");

    for (const c of nb.cells || []) {
      if (c.cell_type === "markdown") {
        const div = el("div", { className: "nb-cell nb-markdown" });
        div.innerHTML = markdown(src(c.source));
        body.append(div);
      } else if (c.cell_type === "code") {
        const n = c.execution_count;
        const prompt = el("button", { type: "button", className: "nb-prompt", title: "Executar célula", textContent: `In [${n ?? " "}]` });
        const pre = el("pre", {}, el("code", { textContent: src(c.source) }));
        const out = el("div", { className: "nb-output" }, ...(c.outputs || []).map(renderOutput));
        const cell = { prompt, pre, out };
        prompt.addEventListener("click", () => run([cell]));
        codeCells.push(cell);
        body.append(el("div", { className: "nb-cell nb-code" }, prompt, pre, out));
      }
    }

    async function run(cells) {
      if (busy) return;
      busy = true;
      runAll.disabled = true;
      try {
        const py = await pyodide(setStatus);
        ns ??= py.globals.get("_ludens_new_ns")();
        const runner = py.globals.get("_ludens_run");
        for (const cell of cells) {
          const code = cell.pre.textContent;
          cell.prompt.textContent = "In [*]";
          cell.out.replaceChildren();
          currentOut = cell.out;
          setStatus("instalando pacotes…");
          await py.loadPackagesFromImports(code, { messageCallback: () => {} });
          setStatus("executando…");
          const proxy = await runner(code, ns);
          const res = proxy.toJs({ dict_converter: Object.fromEntries });
          proxy.destroy();
          cell.prompt.textContent = `In [${++counter}]`;
          for (const img of res.images) cell.out.append(el("img", { src: `data:image/png;base64,${img}`, alt: "figura" }));
          if (res.repr) cell.out.append(el("div", { textContent: res.repr }));
          if (res.error) { cell.out.append(el("div", { className: "nb-err", textContent: res.error })); break; }
        }
        setStatus(`Python ${PYODIDE_VERSION} · pronto`);
      } catch (err) {
        setStatus(`erro: ${err.message}`);
      } finally {
        currentOut = null;
        busy = false;
        runAll.disabled = false;
      }
    }

    const runAll = el("button", { type: "button", className: "tui-btn", textContent: "▶ run all", title: "Executar todas as células no navegador" });
    runAll.addEventListener("click", () => run(codeCells));

    const edit = el("button", { type: "button", className: "tui-btn", textContent: "edit" });
    edit.setAttribute("aria-pressed", "false");
    edit.addEventListener("click", () => {
      const on = edit.getAttribute("aria-pressed") !== "true";
      edit.setAttribute("aria-pressed", String(on));
      for (const c of codeCells) {
        c.pre.contentEditable = on ? "plaintext-only" : "false";
        // Firefox < 136 não conhece plaintext-only
        if (on && c.pre.contentEditable !== "plaintext-only") c.pre.contentEditable = "true";
        c.pre.spellcheck = false;
      }
    });

    const dl = el("a", { className: "tui-btn", href: url.href, download: label, textContent: ".ipynb" });

    box.replaceChildren(
      el("div", { className: "nb-bar" },
        el("span", { className: "nb-label", textContent: `jupyter ${label}` }),
        status, runAll, edit, dl),
      body,
    );

    if (window.MathJax?.typesetPromise) {
      try { await MathJax.startup.promise; await MathJax.typesetPromise([body]); } catch { /* MathJax ausente/atrasado */ }
    }
  }

  books.forEach(mount);
})();
