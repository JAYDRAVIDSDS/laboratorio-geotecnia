// Utilidades de presentación compartidas por los módulos de ensayo.
"use strict";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Tarjetas con cifras destacadas: pares [etiqueta, valor]
function cifras(pares) {
  return `<div class="resumen" style="grid-template-columns: repeat(${pares.length}, 1fr)">` +
    pares.map(([t, v]) => `<div class="cifra"><span>${esc(t)}</span><b>${esc(v)}</b></div>`).join("") + "</div>";
}
