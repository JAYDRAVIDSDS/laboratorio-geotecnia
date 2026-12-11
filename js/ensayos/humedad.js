// Contenido de agua (humedad) de suelo, roca y mezclas suelo-agregado: INV E-122-13.
"use strict";

(() => {
  const F = Calc.fmt;
  // Tabla 122-1: masa mínima del espécimen húmedo y lectura de la balanza según el tamaño máximo
  const TABLA_122 = [
    { d: "75.0", tm: '75.0 mm (3")', A: [5000, 10], B: [50000, 10] },
    { d: "37.5", tm: '37.5 mm (1½")', A: [1000, 10], B: [10000, 10] },
    { d: "19.0", tm: '19.0 mm (¾")', A: [250, 1], B: [2500, 1] },
    { d: "9.5", tm: '9.5 mm (3/8")', A: [50, 0.1], B: [500, 0.1] },
    { d: "4.75", tm: "4.75 mm (No. 4)", A: [20, 0.1], B: [100, 0.1] },
    { d: "2.00", tm: "2.00 mm (No. 10)", A: [20, 0.1], B: [20, 0.01] },
  ];
  const METODOS = { A: "Método A – contenido de agua registrado al 1 %", B: "Método B – contenido de agua registrado al 0.1 %" };
  const SECADO = { "110": "110 ± 5 °C (temperatura normalizada)", "60": "60 °C (suelos con yeso u orgánicos, numeral 1.2)",
    desecador: "Desecador a temperatura ambiente" };
  const masaTxt = (g) => (g >= 1000 ? `${g / 1000} kg` : `${g} g`);

  function calcular(E) {
    const c = E.cw || {}, r = { avisos: [], metodo: c.metodo || "B" };
    const fila = TABLA_122.find((x) => x.d === c.tamano) || null;
    r.tabla = fila;
    r.masaMin = fila ? fila[r.metodo][0] : null;
    r.lectura = fila ? fila[r.metodo][1] : null;
    const dec = r.metodo === "A" ? 0 : 1;
    r.dec = dec;
    r.dets = [];
    (c.dets || []).forEach((t, i) => {
      const m1 = Calc.num(t.m1), m2 = Calc.num(t.m2), m3 = Calc.num(t.m3);
      if (m1 === null && m2 === null && m3 === null) return;
      const w = Calc.contenidoAgua(m1, m2, m3);
      const q = { id: i + 1, recipiente: (t.recipiente || "").trim(), m1, m2, m3, w,
        ww: w === null ? null : m2 - m3, ws: w === null ? null : m3 - m1, mh: m2 !== null && m1 !== null ? m2 - m1 : null };
      q.wInforme = w === null ? null : Math.round(w * Math.pow(10, dec)) / Math.pow(10, dec);
      if (m1 !== null && m2 !== null && m3 !== null && !(m2 >= m3 && m3 > m1))
        Calc.errorDatos(r, `Determinación ${q.id}: las masas deben cumplir M2 ≥ M3 > M1.`);
      if (q.mh !== null && r.masaMin && q.mh < r.masaMin)
        r.avisos.push(`Determinación ${q.id}: la masa del espécimen húmedo (${F(q.mh, 2)} g) es menor que la mínima de la ` +
          `Tabla 122-1 (${masaTxt(r.masaMin)} para el ${r.metodo === "A" ? "método A" : "método B"}), numerales 7.3 y 11.1.3.`);
      r.dets.push(q);
    });
    const ws = r.dets.filter((q) => q.w !== null).map((q) => q.w);
    r.promedio = Calc.promedio(ws);
    r.promedioInforme = r.promedio === null ? null : Math.round(r.promedio * Math.pow(10, dec)) / Math.pow(10, dec);
    if (!fila) r.avisos.push("Seleccione el tamaño máximo de partícula para verificar la masa mínima (Tabla 122-1).");
    if (c.secado && c.secado !== "110")
      r.avisos.push(`Temperatura de secado diferente de 110 ± 5 °C: ${SECADO[c.secado]} (numeral 11.1.5).`);
    if (c.estratificado) r.avisos.push("El espécimen contenía más de un tipo de suelo (numeral 11.1.4).");
    if ((c.excluido || "").trim()) r.avisos.push(`Material excluido del espécimen: ${c.excluido.trim()} (numeral 11.1.6).`);
    return r;
  }

  ENSAYOS.humedad = {
    id: "humedad",
    nombre: "Contenido de agua",
    descripcion: "Contenido de agua por masa de suelo, roca y mezclas suelo-agregado (secado al horno).",
    cuadro: "Contenido de agua",
    norma: "INV E-122-13",
    pie: "Contenido de agua (INV E-122-13)",
    lineaNorma: "Determinación en laboratorio del contenido de agua (humedad) del suelo, roca y mezclas de " +
      "suelo-agregado (INV E-122-13) · INVIAS",
    archivo: "Contenido_agua",
    equipos: [
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["balanza", "Balanza"],
      ["recipientes", "Recipientes con tapa"],
      ["desecador", "Desecador (si se usa)"],
    ],
    nuevo() {
      const v = () => ({ recipiente: "", m1: "", m2: "", m3: "" });
      return { cw: { metodo: "B", tamano: "4.75", secado: "110", estratificado: false, excluido: "", dets: [v(), v()] } };
    },
    condicionesHTML: `
      <label>Método
        <select data-k="cw.metodo"><option value="A">A – registro al 1 %</option><option value="B">B – registro al 0.1 %</option></select></label>
      <label>Tamaño máximo de partícula (pasa 100 %)
        <select data-k="cw.tamano">${TABLA_122.map((x) => `<option value="${x.d}">${x.tm}</option>`).join("")}</select></label>
      <label>Temperatura de secado
        <select data-k="cw.secado">${Object.entries(SECADO).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label class="check ancho"><input type="checkbox" data-k="cw.estratificado"> El espécimen contiene más de un tipo de suelo</label>
      <label class="ancho">Material excluido del espécimen (tamaño y cantidad), si lo hubo<input data-k="cw.excluido"></label>`,
    vistas: [
      { id: "v-cw", boton: "Ensayo", html: `
        <div class="tarjeta">
          <h2>Contenido de agua – INV E-122-13</h2>
          <p class="ayuda" id="ayuda-cw"></p>
          <p class="ayuda">M1: recipiente · M2: recipiente + espécimen húmedo · M3: recipiente + espécimen seco al horno (g)</p>
        </div>
        <div data-lista="cw.dets"></div>` },
    ],
    listas: {
      "cw.dets": {
        titulo: "Determinación",
        campos: [{ k: "recipiente", l: "Recipiente N°" }, { k: "m1", l: "M1 (g)", num: true },
          { k: "m2", l: "M2 (g)", num: true }, { k: "m3", l: "M3 (g)", num: true }],
        linea(R, i) {
          const q = R.dets.find((x) => x.id === i + 1);
          if (!q || q.w === null) return "Contenido de agua: —";
          return `Contenido de agua w = <b>${F(q.wInforme, R.dec)} %</b> · masa húmeda ${F(q.mh, 2)} g`;
        },
      },
    },
    calcular,
    alActualizar(R) {
      const ay = document.getElementById("ayuda-cw");
      if (ay) ay.textContent = R.tabla
        ? `Tabla 122-1 (${R.metodo === "A" ? "método A" : "método B"}, tamaño máximo ${R.tabla.tm}): masa mínima del ` +
          `espécimen ${masaTxt(R.masaMin)}, lectura de la balanza ${R.lectura} g.`
        : "Seleccione el tamaño máximo en Datos → Condiciones del ensayo.";
    },
    resultadosHTML(R) {
      const filas = R.dets.map((q) => `<li>Determinación ${q.id}${q.recipiente ? " (recipiente " + esc(q.recipiente) + ")" : ""}: ` +
        `<b>${F(q.wInforme, R.dec)} %</b></li>`).join("");
      return cifras([["Contenido de agua promedio", R.promedioInforme === null ? "—" : `${F(R.promedioInforme, R.dec)} %`]]) +
        `<div class="tarjeta"><ul class="lista-simple">${filas || "<li>Sin determinaciones</li>"}</ul>` +
        `<div class="detalle">Reportado al ${R.metodo === "A" ? "1 % (método A)" : "0.1 % (método B)"}, numeral 11.1.2.</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const c = d.cw || {};
        return [
          ["Método", METODOS[r.metodo]],
          ["Tamaño máximo de partícula (pasa 100 %)", r.tabla ? r.tabla.tm : "—"],
          ["Masa mínima del espécimen / lectura de la balanza (Tabla 122-1)",
            r.tabla ? `${masaTxt(r.masaMin)} / ${r.lectura} g` : "—"],
          ["Temperatura de secado", SECADO[c.secado] || "—"],
          ["Espécimen con más de un tipo de suelo", c.estratificado ? "Sí" : "No"],
          ["Material excluido del espécimen", (c.excluido || "").trim() || "Ninguno"],
        ];
      },
      cuerpo(inf, d, r) {
        inf.seccion("Determinación del contenido de agua (INV E-122-13)", 120);
        const filas = [["Determinación", "Recipiente N°", "M1* (g)", "M2* (g)", "M3* (g)", "Masa del agua Ww = M2 − M3 (g)",
          "Masa de sólidos Ws = M3 − M1 (g)", "Contenido de agua w (%)"]].concat(r.dets.map((q) => [q.id,
          q.recipiente || "—", F(q.m1), F(q.m2), F(q.m3), F(q.ww), F(q.ws), F(q.wInforme, r.dec)]));
        inf.tabla([0.9, 0.9, 0.8, 0.8, 0.8, 1.2, 1.2, 1], filas, { sinEspacio: true });
        PDF.notaMasas(inf, "fórmula 121.1, con Wc = M1, W1 = M2 y W2 = M3");
        inf.parrafo(`El contenido de agua se reporta aproximado al ${r.metodo === "A" ? "1 % (método A)" : "0.1 % (método B)"} ` +
          "según el numeral 11.1.2.", { size: 8 });
      },
      resumen(d, r) {
        const filas = r.dets.map((q) => [`Contenido de agua, determinación ${q.id} (%)`, F(q.wInforme, r.dec)]);
        if (r.dets.length > 1) filas.push(["Contenido de agua promedio (%)", F(r.promedioInforme, r.dec)]);
        return filas;
      },
    },
    resumenCorto: (R) => (R.promedioInforme === null ? "Sin datos" : `w = ${F(R.promedioInforme, R.dec)} %`),
  };
})();
