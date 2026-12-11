// Determinación del contenido orgánico en suelos mediante el ensayo de pérdida por ignición: INV E-121-13.
"use strict";

(() => {
  const F = Calc.fmt;
  // Rango aceptable de dos resultados de un mismo operador (d2s), numeral 7.1
  const D2S = { arcilla: 0.72, limo: 0.54 };
  const TIPOS = { arcilla: "Arcilla", limo: "Limo y arena" };

  function calcular(E) {
    const o = E.mo || {}, r = { avisos: [], tipo: o.tipo || "arcilla" };
    r.dets = [];
    (o.dets || []).forEach((t, i) => {
      const C = Calc.num(t.c), A = Calc.num(t.a), B = Calc.num(t.b);
      if (A === null && B === null && C === null) return;
      const q = { id: i + 1, crisol: (t.crisol || "").trim(), A, B, C, mo: null, masa: null };
      if (A !== null && C !== null) q.masa = A - C;
      if (A !== null && B !== null && C !== null && A > C) {
        q.mo = (A - B) / (A - C) * 100;                                   // fórmula 121.1
        if (B > A) Calc.errorDatos(r, `Crisol ${q.crisol || q.id}: la masa después de la ignición (B) no puede ser mayor que antes (A).`);
        if (B < C) Calc.errorDatos(r, `Crisol ${q.crisol || q.id}: la masa después de la ignición (B) es menor que la del crisol (C).`);
      }
      if (q.masa !== null && (q.masa < 10 || q.masa > 40))
        r.avisos.push(`Crisol ${q.crisol || q.id}: la muestra seca pesa ${F(q.masa, 2)} g; la norma indica de 10 a 40 g ` +
          "(numeral 4.1; los materiales livianos como la turba pueden ser menores de 10 g, nota 2).");
      r.dets.push(q);
    });
    const v = r.dets.filter((q) => q.mo !== null).map((q) => q.mo);
    r.promedio = Calc.promedio(v);
    if (v.length >= 2 && Math.max(...v) - Math.min(...v) > D2S[r.tipo])
      r.avisos.push(`Las determinaciones difieren ${F(Math.max(...v) - Math.min(...v), 2)} puntos, más que el rango aceptable ` +
        `de dos resultados de un operador para ${TIPOS[r.tipo].toLowerCase()} (${D2S[r.tipo]} %, numeral 7.1).`);
    const tm = Calc.num(o.tempMufla), h = Calc.num(o.horas);
    r.tempMufla = tm; r.horas = h;
    if (tm !== null && Math.abs(tm - 445) > 10) r.avisos.push(`La mufla estuvo a ${F(tm, 0)} °C; la norma exige 445 ± 10 °C (numeral 4.2).`);
    if (h !== null && h < 6) r.avisos.push(`Tiempo de ignición de ${F(h, 1)} h; la norma indica 6 horas (numeral 4.2).`);
    return r;
  }

  ENSAYOS.organica = {
    id: "organica",
    nombre: "Materia orgánica por ignición",
    descripcion: "Contenido orgánico del suelo por pérdida de masa al calcinar a 445 °C.",
    cuadro: "Materia orgánica",
    norma: "INV E-121-13",
    pie: "Contenido orgánico por pérdida por ignición (INV E-121-13)",
    lineaNorma: "Determinación del contenido orgánico en suelos mediante el ensayo de pérdida por ignición (INV E-121-13) · INVIAS",
    archivo: "Materia_organica",
    equipos: [
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["mufla", "Mufla (445 ± 10 °C)"],
      ["balanza", "Balanza (sensibilidad 0.01 g)"],
      ["desecador", "Desecador"],
      ["crisoles", "Crisoles o platos de evaporación"],
    ],
    nuevo() { return { mo: { tipo: "arcilla", tempMufla: "445", horas: "6", uso: "", dets: [{}, {}] } }; },
    condicionesHTML: `
      <label>Tipo de suelo (para la precisión)
        <select data-k="mo.tipo"><option value="arcilla">Arcilla</option><option value="limo">Limo y arena</option></select></label>
      <label>Temperatura de la mufla (°C)<input data-k="mo.tempMufla" inputmode="decimal"></label>
      <label>Tiempo en la mufla (h)<input data-k="mo.horas" inputmode="decimal"></label>
      <label class="ancho">Utilización que se dará al resultado (numeral 6.1.3)<input data-k="mo.uso"></label>`,
    vistas: [
      { id: "v-mo", boton: "Ensayo", html: `
        <div class="tarjeta">
          <h2>Materia orgánica – INV E-121-13</h2>
          <p class="ayuda">Muestra que pasa el tamiz de 2.00 mm (No. 10), secada a 110 ± 5 °C; espécimen de 10 a 40 g
            calcinado 6 h a 445 ± 10 °C. C: crisol · A: crisol + suelo seco antes de la ignición · B: crisol + suelo después
            de la ignición (g, aproximación 0.01 g).</p>
        </div>
        <div data-lista="mo.dets"></div>` },
    ],
    listas: {
      "mo.dets": {
        titulo: "Determinación",
        campos: [{ k: "crisol", l: "Crisol N°" }, { k: "c", l: "C (g)", num: true }, { k: "a", l: "A (g)", num: true },
          { k: "b", l: "B (g)", num: true }],
        linea(R, i) {
          const q = R.dets.find((x) => x.id === i + 1);
          return !q || q.mo === null ? "Materia orgánica: —" : `Materia orgánica = <b>${F(q.mo, 1)} %</b> · muestra ${F(q.masa, 2)} g`;
        },
      },
    },
    calcular,
    resultadosHTML(R) {
      return cifras([["Materia orgánica", R.promedio === null ? "—" : `${F(R.promedio, 1)} %`]]) +
        `<div class="tarjeta"><ul class="lista-simple">${R.dets.map((q) => `<li>Crisol ${esc(q.crisol || q.id)}: <b>${F(q.mo, 1)} %</b></li>`)
          .join("")}</ul><div class="detalle">% MO = (A − B) / (A − C) × 100 (fórmula 121.1), aproximado a 0.1 %.</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => [
        ["Material ensayado", "Fracción que pasa el tamiz de 2.00 mm (No. 10), secada a 110 ± 5 °C"],
        ["Temperatura y tiempo en la mufla", `${F(r.tempMufla, 0)} °C durante ${F(r.horas, 1)} h (norma: 445 ± 10 °C, 6 h)`],
        ["Tipo de suelo (precisión)", TIPOS[r.tipo]],
        ["Utilización que se dará al resultado", ((d.mo || {}).uso || "").trim() || "—"],
      ],
      cuerpo(inf, d, r) {
        inf.seccion("Pérdida por ignición (INV E-121-13)", 110);
        inf.tabla([0.9, 0.9, 1, 1.2, 1.2, 1, 1], [["Determinación", "Crisol N°", "C* (g)", "A* (g)", "B* (g)", "Muestra seca A − C (g)",
          "Materia orgánica (%)"]].concat(r.dets.map((q) => [q.id, q.crisol || "—", F(q.C), F(q.A), F(q.B), F(q.masa), F(q.mo, 1)])),
          { sinEspacio: true });
        inf.y += 3;
        inf.parrafo("* C: masa del crisol; A: masa del crisol + suelo secado al horno, antes de la ignición; B: masa del crisol + " +
          "suelo, después de la ignición. % materia orgánica = (A − B) / (A − C) × 100 (fórmula 121.1), aproximado a 0.1 %.",
          { size: 7, color: "#4D4D4D" });
      },
      resumen(d, r) {
        const filas = r.dets.map((q) => [`Materia orgánica, crisol ${q.crisol || q.id} (%)`, F(q.mo, 1)]);
        if (r.dets.length > 1) filas.push(["Contenido de materia orgánica, promedio (%)", F(r.promedio, 1)]);
        return filas;
      },
    },
    resumenCorto: (R) => (R.promedio === null ? "Sin datos" : `MO = ${F(R.promedio, 1)} %`),
  };
})();
