/* sidenotes.js — notas laterais no estilo Tufte.
 *
 *  Carregar com defer, só nos posts que usam notas:
 *    <script src="../JS/sidenotes.js" defer></script>
 *
 *  Marcação, dentro de um parágrafo:
 *    <span class="sidenote">Texto da nota.</span>       numerada (1, 2, 3…)
 *    <span class="marginnote">Texto ou figura.</span>   sem número
 *
 *  O script numera as notas, insere a chamada no texto (um botão, para poder
 *  abrir a nota em telas estreitas) e marca a área com .has-sidenotes. O
 *  posicionamento na margem é todo do CSS (seção 14 do style.css).
 */
(() => {
  "use strict";

  function setup() {
    const notes = document.querySelectorAll(".content-area .sidenote, .content-area .marginnote");
    if (!notes.length) return;

    let n = 0;
    notes.forEach((note, i) => {
      if (note.previousElementSibling?.classList.contains("sn-ref")) return;   // já montada
      note.closest(".content-area")?.classList.add("has-sidenotes");
      if (!note.id) note.id = `sn-${i + 1}`;

      const numbered = note.classList.contains("sidenote");
      const ref = document.createElement("button");
      ref.type = "button";
      ref.className = numbered ? "sn-ref" : "sn-ref sn-ref--margin";
      ref.setAttribute("aria-controls", note.id);
      ref.setAttribute("aria-expanded", "false");

      if (numbered) {
        n += 1;
        note.dataset.n = n;
        ref.textContent = n;
        ref.setAttribute("aria-label", `Nota ${n}`);
      } else {
        ref.textContent = "⊕";                   // ⊕
        ref.setAttribute("aria-label", "Nota na margem");
      }

      ref.addEventListener("click", () => {
        const open = note.classList.toggle("is-open");
        ref.setAttribute("aria-expanded", String(open));
      });

      note.before(ref);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setup);
  } else {
    setup();
  }
})();
