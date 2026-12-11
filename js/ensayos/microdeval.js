// Resistencia del agregado grueso a la degradación por abrasión en el aparato Micro-Deval: INV E-238-13.
"use strict";

(() => {
  const F = Calc.fmt;
  // Gradaciones de los numerales 7.2, 7.3 y 7.4: fracciones (pasa → retenido), masa por fracción y duración del giro
  const GRAD = {
    "1": { nombre: "Numeral 7.2 · tamaño máximo nominal 19.0 mm", tmn: 19.0,
      fr: [["19.0 → 16.0 mm", 375], ["16.0 → 12.5 mm", 375], ["12.5 → 9.5 mm", 750]], min: 120, rev: 12000 },
    "2": { nombre: "Numeral 7.3 · tamaño máximo nominal 12.5 mm", tmn: 12.5,
      fr: [["12.5 → 9.5 mm", 750], ["9.5 → 6.3 mm", 375], ["6.3 → 4.75 mm", 375]], min: 105, rev: 10500 },
    "3": { nombre: "Numeral 7.4 · tamaño máximo nominal 9.5 mm", tmn: 9.5,
      fr: [["9.5 → 6.3 mm", 750], ["6.3 → 4.75 mm", 750]], min: 95, rev: 9500 },
  };

  function calcular(E) {
    const o = E.md || {}, g = GRAD[o.grad] || GRAD["1"], r = { avisos: [], g, grad: o.grad || "1" };
    const n = (x) => Calc.num(x);
    r.dets = [];
    (o.dets || []).forEach((t, i) => {
      const fr = g.fr.map((_, k) => n(t["f" + k]));
      const sumaFr = fr.every((x) => x !== null) ? fr.reduce((a, b) => a + b, 0) : null;
      const A = n(t.a) ?? sumaFr, B = n(t.b);
      if (A === null && B === null && fr.every((x) => x === null)) return;
      const q = { id: i + 1, recipiente: (t.recipiente || "").trim(), fr, sumaFr, A, B, perdida: null };
      const nom = `Muestra ${q.recipiente || q.id}`;
      if (A !== null && (A < 1495 || A > 1505))
        r.avisos.push(`${nom}: la masa inicial A = ${F(A, 0)} g está fuera de 1500 ± 5 g (numerales 7.2 a 7.4).`);
      fr.forEach((m, k) => {
        if (m !== null && Math.abs(m - g.fr[k][1]) > 5)
          r.avisos.push(`${nom}: la fracción ${g.fr[k][0]} pesa ${F(m, 0)} g; la gradación pide ${g.fr[k][1]} g.`);
      });
      if (n(t.a) !== null && sumaFr !== null && Math.abs(n(t.a) - sumaFr) > 1)
        r.avisos.push(`${nom}: A (${F(n(t.a), 0)} g) no coincide con la suma de las fracciones (${F(sumaFr, 0)} g).`);
      if (A !== null && B !== null) {
        if (B > A) Calc.errorDatos(r, `${nom}: la masa después del ensayo (B) no puede ser mayor que la inicial (A).`);
        else if (B <= 0) Calc.errorDatos(r, `${nom}: la masa después del ensayo (B) debe ser positiva.`);
        else q.perdida = (A - B) / A * 100;                                           // fórmula del numeral 9.1
      }
      r.dets.push(q);
    });
    const v = r.dets.filter((q) => q.perdida !== null).map((q) => q.perdida);
    r.promedio = Calc.promedio(v);
    // Precisión de un operador (numeral 12.1): dos resultados no deben diferir más del 9.6 % de su promedio
    if (v.length >= 2) {
      const dif = Math.max(...v) - Math.min(...v), lim = 0.096 * r.promedio;
      r.repetible = dif <= lim;
      if (!r.repetible) r.avisos.push(`Los resultados difieren ${F(dif, 1)} puntos, más que el 9.6 % de su promedio (${F(lim, 1)} puntos): ` +
        "superan la precisión de un operador del numeral 12.1 (válida para tamaño máximo 19.0 mm y pérdidas de 5 a 20 %).");
    }
    // Condiciones del procedimiento (numeral 8)
    const ag = n(o.agua), ta = n(o.tempAgua), inm = n(o.inmersion), rpm = n(o.rpm), min = n(o.minutos), rev = n(o.rev), esf = n(o.esferas);
    Object.assign(r, { agua: ag, tempAgua: ta, inmersion: inm, rpm, minutos: min, rev, esferas: esf });
    if (ag !== null && Math.abs(ag - 2.0) > 0.05) r.avisos.push(`Agua: ${F(ag, 2)} L; la norma indica 2.0 ± 0.05 L (numeral 8.2).`);
    if (ta !== null && Math.abs(ta - 20) > 5) r.avisos.push(`Agua a ${F(ta, 1)} °C; la norma indica 20 ± 5 °C (numeral 8.2).`);
    if (inm !== null && inm < 1) r.avisos.push(`Inmersión de ${F(inm, 2)} h; la norma pide como mínimo 1 h (numeral 8.2).`);
    if (esf !== null && Math.abs(esf - 5000) > 5) r.avisos.push(`Carga abrasiva de ${F(esf, 0)} g; la norma indica 5000 ± 5 g de esferas (numeral 8.3).`);
    if (rpm !== null && Math.abs(rpm - 100) > 5) r.avisos.push(`Velocidad de ${F(rpm, 0)} rpm; la norma indica 100 ± 5 rpm (numeral 8.3.1).`);
    if (min !== null && Math.abs(min - g.min) > 1) r.avisos.push(`Giro de ${F(min, 0)} min; para esta gradación son ${g.min} ± 1 min (numeral 8.3.1).`);
    if (rev !== null && Math.abs(rev - g.rev) > 100) r.avisos.push(`${F(rev, 0)} revoluciones; para esta gradación son ${g.rev} ± 100 (numeral 8.3.2).`);
    // Agregado de calibración (numerales 10 y 11.1.3)
    r.calib = n(o.calib); r.calibFecha = (o.calibFecha || "").trim();
    if (r.calib === null) r.avisos.push("Falta la pérdida del agregado de calibración del ensayo más cercano (numeral 11.1.3).");
    else if (r.calib < 15 || r.calib > 25) r.avisos.push(`El agregado de calibración perdió ${F(r.calib, 1)} %; debe ser uno con pérdida entre 15 y 25 % (numeral 10.1).`);
    return r;
  }

  ENSAYOS.microdeval = {
    id: "microdeval",
    nombre: "Micro-Deval",
    descripcion: "Resistencia del agregado grueso a la abrasión en presencia de agua (pérdida que pasa el tamiz de 1.18 mm).",
    cuadro: "Micro-Deval",
    norma: "INV E-238-13",
    pie: "Resistencia a la abrasión del agregado grueso en el aparato Micro-Deval (INV E-238-13)",
    lineaNorma: "Determinación de la resistencia del agregado grueso a la degradación por abrasión, utilizando el aparato Micro-Deval (INV E-238-13) · INVIAS",
    archivo: "Micro_Deval",
    equipos: [
      ["maquina", "Máquina Micro-Deval (100 ± 5 rpm)"],
      ["recipiente", "Recipiente cilíndrico de abrasión"],
      ["esferas", "Carga abrasiva (esferas de acero 9.5 mm)"],
      ["tamices", "Tamices (gradación, 4.75 mm y 1.18 mm)"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["balanza", "Balanza"],
    ],
    nuevo() {
      return { md: { grad: "1", agua: "2.0", tempAgua: "", inmersion: "1", esferas: "5000", rpm: "100", minutos: "120", rev: "",
        calib: "", calibFecha: "", dets: [{}, {}] } };
    },
    condicionesHTML: `
      <label>Gradación de ensayo
        <select data-k="md.grad" data-relistar>${Object.entries(GRAD).map(([k, g]) => `<option value="${k}">${g.nombre}</option>`).join("")}</select></label>
      <label>Agua de inmersión (L)<input data-k="md.agua" inputmode="decimal"></label>
      <label>Temperatura del agua (°C)<input data-k="md.tempAgua" inputmode="decimal"></label>
      <label>Tiempo de inmersión (h)<input data-k="md.inmersion" inputmode="decimal"></label>
      <label>Masa de esferas de acero (g)<input data-k="md.esferas" inputmode="decimal"></label>
      <label>Velocidad de la máquina (rpm)<input data-k="md.rpm" inputmode="decimal"></label>
      <label>Duración del giro (min)<input data-k="md.minutos" inputmode="decimal"></label>
      <label>Revoluciones (si hay contador)<input data-k="md.rev" inputmode="decimal"></label>
      <label>Pérdida del agregado de calibración (%)<input data-k="md.calib" inputmode="decimal"></label>
      <label>Fecha del ensayo de calibración<input data-k="md.calibFecha" type="date"></label>`,
    vistas: [
      { id: "v-md", boton: "Ensayo", html: (E) => {
        const g = GRAD[(E.md || {}).grad] || GRAD["1"];
        return `<div class="tarjeta">
          <h2>Micro-Deval – INV E-238-13</h2>
          <p class="ayuda">${esc(g.nombre)}. Fracciones secas a 110 ± 5 °C: ${g.fr.map(([t, m]) => `${esc(t)}: ${m} g`).join(" · ")}
            (total 1500 ± 5 g). A: masa seca inicial · B: masa seca retenida en el tamiz de 1.18 mm después del ensayo
            (g, aproximación 1.0 g). Si deja A vacío, se toma la suma de las fracciones.</p>
        </div>
        <div data-lista="md.dets"></div>`;
      } },
    ],
    listas: {
      "md.dets": {
        titulo: "Muestra",
        campos: (E) => {
          const g = GRAD[(E.md || {}).grad] || GRAD["1"];
          return [{ k: "recipiente", l: "Identificación" }]
            .concat(g.fr.map(([t, m], k) => ({ k: "f" + k, l: `${t} (${m} g)`, num: true })))
            .concat([{ k: "a", l: "A, masa inicial (g)", num: true }, { k: "b", l: "B, masa final (g)", num: true }]);
        },
        linea(R, i) {
          const q = R.dets.find((x) => x.id === i + 1);
          return !q || q.perdida === null ? "Pérdida: —" : `Pérdida Micro-Deval = <b>${F(q.perdida, 1)} %</b> · A = ${F(q.A, 0)} g`;
        },
      },
    },
    calcular,
    resultadosHTML(R) {
      return cifras([["Pérdida Micro-Deval", R.promedio === null ? "—" : `${F(R.promedio, 1)} %`],
        ["Agregado de calibración", R.calib === null ? "—" : `${F(R.calib, 1)} %`]]) +
        `<div class="tarjeta"><ul class="lista-simple">${R.dets.map((q) => `<li>Muestra ${esc(q.recipiente || q.id)}: <b>${F(q.perdida, 1)} %</b></li>`)
          .join("")}</ul><div class="detalle">Pérdida = (A − B) / A × 100 (numeral 9.1), redondeada a 0.1 %.` +
        `${R.repetible === undefined ? "" : R.repetible ? " Las dos determinaciones cumplen la precisión de un operador (numeral 12.1)." : ""}</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => [
        ["Gradación y tamaño máximo nominal (11.1.1)", `${r.g.nombre}`],
        ["Agua de inmersión / temperatura / tiempo", `${F(r.agua, 2)} L / ${F(r.tempAgua, 1)} °C / ${F(r.inmersion, 2)} h (norma: 2.0 L, 20 ± 5 °C, ≥ 1 h)`],
        ["Carga abrasiva", `${F(r.esferas, 0)} g de esferas de acero (norma: 5000 ± 5 g)`],
        ["Velocidad y duración del giro", `${F(r.rpm, 0)} rpm · ${F(r.minutos, 0)} min${r.rev !== null ? ` · ${F(r.rev, 0)} rev` : ""} ` +
          `(norma: 100 ± 5 rpm, ${r.g.min} ± 1 min o ${r.g.rev} ± 100 rev)`],
        ["Agregado de calibración (11.1.3)", r.calib === null ? "—" : `${F(r.calib, 1)} %${r.calibFecha ? " · " + r.calibFecha : ""}`],
      ],
      cuerpo(inf, d, r) {
        inf.seccion("Pérdida por abrasión Micro-Deval (INV E-238-13)", 120);
        inf.tabla([1.1].concat(r.g.fr.map(() => 1)).concat([1, 1, 1]),
          [["Muestra"].concat(r.g.fr.map(([t, m]) => `${t} (${m} g)`)).concat(["A (g)", "B (g)", "Pérdida (%)"])]
            .concat(r.dets.map((q) => [q.recipiente || q.id].concat(q.fr.map((m) => F(m, 0))).concat([F(q.A, 0), F(q.B, 0), F(q.perdida, 1)]))),
          { sinEspacio: true });
        inf.y += 3;
        inf.parrafo("A: masa seca de la muestra antes del ensayo; B: masa seca retenida en el tamiz de 1.18 mm (No. 16) después del " +
          "ensayo. Pérdida = (A − B) / A × 100 (numeral 9.1), redondeada a 0.1 %.", { size: 7, color: "#4D4D4D" });
      },
      resumen(d, r) {
        const filas = r.dets.map((q) => [`Pérdida Micro-Deval, muestra ${q.recipiente || q.id} (%)`, F(q.perdida, 1)]);
        if (r.dets.length > 1) filas.push(["Pérdida Micro-Deval, promedio (%)", F(r.promedio, 1)]);
        filas.push(["Pérdida del agregado de calibración (%)", F(r.calib, 1)]);
        return filas;
      },
    },
    resumenCorto: (R) => (R.promedio === null ? "Sin datos" : `Pérdida = ${F(R.promedio, 1)} %`),
  };
})();
