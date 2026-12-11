// Gravedad específica de las partículas sólidas de los suelos y del llenante mineral, empleando un
// picnómetro con agua: INV E-128-13.
"use strict";

(() => {
  const F = Calc.fmt;
  const METODOS = { A: "Método A – especímenes húmedos (numeral 7.2)", B: "Método B – especímenes secados al horno (numeral 7.3)" };
  // Tabla 128-1: masa recomendada de suelo seco [picnómetro de 250 ml, de 500 ml] como [valor, tolerancia]
  const TABLA_128_1 = {
    sp: { n: "SP, SP-SM", 250: [60, 10], 500: [100, 10] },
    sm: { n: "SP-SC, SM, SC", 250: [45, 10], 500: [75, 10] },
    fino: { n: "Limo o arcilla", 250: [35, 5], 500: [50, 10] },
  };
  const FUENTES = { curva: "Curva de calibración del laboratorio", manual: "Mp y Vp del picnómetro (fórmula 128.2)" };

  // Calibración de los picnómetros del laboratorio (LG-PT-10 F02 V4, hoja CALIBRACIÓN, 14/12/2018):
  // puntos [temperatura (°C), masa picnómetro + agua Mpw (g)].
  const FECHA_CALIBRACION = "14/12/2018";
  const PUNTOS_CALIBRACION = {
    "D": [[38.5, 664.85], [28.4, 666.55], [20.5, 667.56], [19.8, 667.53], [17.9, 667.75], [15, 667.94]],
    "3": [[33.4, 661.46], [29.5, 662.05], [23.6, 662.77], [23.3, 662.91], [18, 663.47], [16.6, 663.49]],
    "6": [[30.6, 666.49], [29.9, 666.62], [28.2, 666.76], [25.6, 667.19], [18, 668.08], [16.7, 668.11]],
    "7": [[33.1, 657.4], [30.3, 657.9], [29.4, 657.97], [26, 658.4], [17.9, 659.34], [15.4, 659.62]],
    "9": [[35, 660.17], [31.3, 660.74], [27.9, 661.27], [26.2, 661.5], [20.9, 662.22], [15.7, 662.68]],
    "10": [[34.5, 660.95], [31.2, 661.39], [27.3, 662.09], [19, 663.12], [18, 663.2], [16, 663.32]],
    "11": [[27.4, 665.65], [26, 665.94], [23.1, 666.2], [20, 666.52], [17.4, 666.78], [17, 666.8]],
    "12": [[28.3, 655.92], [27, 656.12], [26.2, 656.18], [17.9, 657.14], [17.7, 657.21], [15, 657.3]],
    "13": [[30.7, 665.99], [29.2, 666.24], [19.9, 667.47], [18.8, 667.52], [18, 667.62], [16, 667.72]],
    "15": [[35.05, 696.06], [28.1, 697.27], [26.1, 697.48], [23, 697.86], [18, 698.37], [15.2, 698.62]],
    "16": [[33.4, 697.65], [30, 698.13], [27.2, 698.52], [23.7, 699.1], [18, 699.61], [15.3, 699.82]],
    "17": [[35, 698.47], [28.4, 699.39], [26.7, 699.69], [21.2, 700.37], [18.3, 700.63], [15.5, 700.84]],
    "18": [[32.9, 692.23], [30.1, 692.73], [26, 693.32], [19.7, 694.09], [18, 694.14], [13.5, 694.49]],
    "19": [[33.6, 686.89], [26, 688.13], [23.9, 688.38], [19.2, 688.92], [18, 689], [17.4, 689.07]],
    "20": [[32, 699.82], [27.8, 700.56], [27, 700.69], [20, 701.51], [18, 701.65], [13.9, 701.96]],
    "M": [[29.8, 668.63], [23, 669.57], [19.9, 670.01], [18.7, 670.12], [18.1, 670.14], [16, 670.26]],
  };

  // Curva Mpw = a·T³ + b·T² + c·T + d ajustada por mínimos cuadrados con todos los puntos. Se resuelve con T
  // centrada (u = T − T̄) para que el sistema quede bien condicionado y luego se expande a coeficientes en T.
  function ajusteCubico(puntos) {
    const tm = puntos.reduce((s, [t]) => s + t, 0) / puntos.length;
    const A = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]);
    puntos.forEach(([t, m]) => {
      const u = [1, t - tm, (t - tm) ** 2, (t - tm) ** 3];
      for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += u[i] * u[j]; A[i][4] += u[i] * m; }
    });
    for (let i = 0; i < 4; i++) {                       // eliminación de Gauss con pivoteo parcial
      const p = A.reduce((k, f, j) => (j >= i && Math.abs(f[i]) > Math.abs(A[k][i]) ? j : k), i);
      [A[i], A[p]] = [A[p], A[i]];
      for (let j = i + 1; j < 4; j++) { const f = A[j][i] / A[i][i]; for (let k = i; k < 5; k++) A[j][k] -= f * A[i][k]; }
    }
    const b = [0, 0, 0, 0];
    for (let i = 3; i >= 0; i--) b[i] = (A[i][4] - [1, 2, 3].reduce((s, k) => s + (i + k < 4 ? A[i][i + k] * b[i + k] : 0), 0)) / A[i][i];
    const c = tm;
    const coef = { a: b[3], b: b[2] - 3 * c * b[3], c: b[1] - 2 * c * b[2] + 3 * c * c * b[3],
      d: b[0] - c * b[1] + c * c * b[2] - c ** 3 * b[3] };
    const f = (t) => ((coef.a * t + coef.b) * t + coef.c) * t + coef.d;
    const ts = puntos.map(([t]) => t);
    return { ...coef, f, tmin: Math.min(...ts), tmax: Math.max(...ts),
      errMax: Math.max(...puntos.map(([t, m]) => Math.abs(f(t) - m))) };
  }
  const CURVAS = Object.fromEntries(Object.entries(PUNTOS_CALIBRACION).map(([k, p]) => [k, ajusteCubico(p)]));
  const fuenteDe = (g) => (g.fuente === "curva" ? "curva" : "manual");   // los ensayos guardados antes usan Mp y Vp

  function calcular(E) {
    const g = E.ge || {}, r = { avisos: [], metodo: g.metodo || "B", fuente: fuenteDe(g) };
    const rec = (TABLA_128_1[g.tipoSuelo] || {})[g.volumen];
    r.recomendada = rec || null;
    r.dets = [];
    (g.dets || []).forEach((t, i) => {
      const v = (k) => Calc.num(t[k]);
      const q = { id: i + 1, pic: (t.picnometro || "").trim() || `P-${i + 1}`, mp: v("mp"), vpDato: v("vp"), mpwc: v("mpwc"),
        tc: v("tc"), mpws: v("mpws"), tt: v("tt"), mrec: v("mrec"), mrecs: v("mrecs") };
      if (r.fuente === "curva") { q.mp = q.vpDato = q.mpwc = q.tc = null; }
      if (Object.keys(q).every((k) => ["id", "pic"].includes(k) || q[k] === null)) return;
      // Volumen calibrado del picnómetro: dato directo o fórmula 128.1 con una medición de calibración
      q.vp = q.vpDato;
      if (r.fuente === "curva") {
        q.curva = CURVAS[(t.picnometro || "").trim()] || null;
        if (!q.curva) r.avisos.push(`Determinación ${q.id}: seleccione el picnómetro calibrado.`);
        else if (q.tt !== null && (q.tt < q.curva.tmin || q.tt > q.curva.tmax))
          r.avisos.push(`Picnómetro ${q.pic}: Tt = ${F(q.tt, 1)} °C está fuera del rango de su calibración ` +
            `(${F(q.curva.tmin, 1)} a ${F(q.curva.tmax, 1)} °C); la curva se está extrapolando.`);
      } else if (q.vp === null && q.mpwc !== null && q.mp !== null) {
        const ac = Calc.agua(q.tc);
        if (ac) q.vp = (q.mpwc - q.mp) / ac.rho;
        else r.avisos.push(`Picnómetro ${q.pic}: la temperatura de calibración debe estar entre 15 y 30 °C (numeral 6.3).`);
      }
      const at = Calc.agua(q.tt);
      if (q.tt !== null && !at) r.avisos.push(`Picnómetro ${q.pic}: la temperatura de ensayo debe estar entre 15 y 30 °C.`);
      q.rhoWt = at ? at.rho : null;
      q.K = at ? at.K : null;
      q.ms = q.mrecs !== null && q.mrec !== null ? q.mrecs - q.mrec : null;
      if (q.curva) q.mpwt = q.tt !== null ? q.curva.f(q.tt) : null;                             // curva de calibración
      else q.mpwt = q.mp !== null && q.vp !== null && q.rhoWt !== null ? q.mp + q.vp * q.rhoWt : null; // fórmula 128.2
      q.gt = q.g20 = null;
      if (q.ms && q.mpwt !== null && q.mpws !== null) {
        const den = q.mpwt - (q.mpws - q.ms);
        if (den > 0) {
          q.gt = q.ms / den;                                                                        // fórmula 128.3
          q.g20 = q.K !== null ? q.K * q.gt : null;                                                 // fórmula 128.4
          if (q.g20 !== null && (q.g20 < 2.0 || q.g20 > 3.3))
            Calc.errorDatos(r, `Picnómetro ${q.pic}: G20 = ${F(q.g20, 3)} está fuera del rango usual de los suelos (2.0 – 3.3); revise las masas.`);
        } else Calc.errorDatos(r, `Picnómetro ${q.pic}: las masas no son consistentes (Mpw,t − (Mpws,t − Ms) ≤ 0).`);
      }
      if (q.ms !== null && rec && Math.abs(q.ms - rec[0]) > rec[1])
        r.avisos.push(`Picnómetro ${q.pic}: la masa seca (${F(q.ms, 2)} g) está fuera de la recomendada por la Tabla 128-1 ` +
          `(${rec[0]} ± ${rec[1]} g para ${TABLA_128_1[g.tipoSuelo].n} en picnómetro de ${g.volumen} ml).`);
      r.dets.push(q);
    });
    const gs = r.dets.filter((q) => q.g20 !== null).map((q) => q.g20);
    r.g20 = Calc.promedio(gs);
    if (gs.length >= 2 && Math.max(...gs) - Math.min(...gs) > 0.02)
      r.avisos.push(`Las determinaciones difieren ${F(Math.max(...gs) - Math.min(...gs), 3)}, más que el rango aceptable de ` +
        "dos resultados de un mismo operador (0.02 a 0.03 según el tipo de suelo, Tabla 128-3).");
    // Suelo con partículas retenidas en el tamiz No. 4 (numeral 8.4, fórmula 128.5)
    r.R = Calc.num(g.retenido4);
    r.g1 = Calc.num(g.g1);
    r.gs20 = null;
    if (r.R !== null && r.R > 0 && r.g20) {
      if (r.g1) r.gs20 = 1 / (r.R / 100 / r.g1 + (100 - r.R) / 100 / r.g20);
      else r.avisos.push("Hay material retenido en el tamiz No. 4: ingrese su gravedad específica a 20 °C (INV E-223) para " +
        "calcular la gravedad específica promedio (numeral 8.4).");
    }
    if (r.metodo === "B" && g.tipoSuelo === "fino")
      r.avisos.push("Para suelos finos altamente plásticos, tropicales o con haloisita la norma exige el Método A (numeral 1.2.1).");
    return r;
  }

  ENSAYOS.gravedad = {
    id: "gravedad",
    nombre: "Gravedad específica",
    descripcion: "Gravedad específica de los sólidos que pasan el tamiz No. 4, con picnómetro (corregida a 20 °C).",
    cuadro: "Gravedad específica",
    norma: "INV E-128-13",
    pie: "Gravedad específica de los sólidos (INV E-128-13)",
    lineaNorma: "Determinación de la gravedad específica de las partículas sólidas de los suelos y del llenante mineral, " +
      "empleando un picnómetro con agua (INV E-128-13) · INVIAS",
    archivo: "Gravedad_especifica",
    equipos: [
      ["picnometro", "Picnómetro(s)"],
      ["balanza", "Balanza (sensibilidad 0.01 g)"],
      ["termometro", "Termómetro (aproximación 0.1 °C)"],
      ["vacio", "Bomba de vacío / desaireador"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["aislante", "Recipiente aislante"],
    ],
    nuevo() {
      return { ge: { metodo: "B", fuente: "curva", tipoSuelo: "fino", volumen: "500", retenido4: "", g1: "", excluido: "",
        dets: [{}, {}] } };
    },
    preparar(E) { if (E.ge && !E.ge.fuente) E.ge.fuente = fuenteDe(E.ge); },
    condicionesHTML: `
      <label>Masa del picnómetro con agua a Tt (Mpw,t)
        <select data-k="ge.fuente" data-relistar>${Object.entries(FUENTES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label>Método
        <select data-k="ge.metodo"><option value="A">A – especímenes húmedos</option><option value="B">B – secados al horno</option></select></label>
      <label>Tipo de suelo (Tabla 128-1)
        <select data-k="ge.tipoSuelo">${Object.entries(TABLA_128_1).map(([k, v]) => `<option value="${k}">${v.n}</option>`).join("")}</select></label>
      <label>Volumen del picnómetro
        <select data-k="ge.volumen"><option value="250">250 ml</option><option value="500">500 ml</option></select></label>
      <label>Retenido en el tamiz No. 4 (%)<input data-k="ge.retenido4" inputmode="decimal"></label>
      <label>G a 20 °C del material retenido en No. 4 (INV E-223)<input data-k="ge.g1" inputmode="decimal"></label>
      <label class="ancho">Material excluido del ensayo, si lo hubo<input data-k="ge.excluido"></label>`,
    vistas: [
      { id: "v-ge", boton: "Ensayo", html: `
        <div class="tarjeta">
          <h2>Gravedad específica – INV E-128-13</h2>
          <p class="ayuda" id="ayuda-fuente"></p>
          <p class="ayuda">Mpws,t: picnómetro + agua + suelo a la temperatura de ensayo Tt. Masas a 0.01 g y temperaturas a 0.1 °C.</p>
          <p class="ayuda" id="ayuda-ge"></p>
        </div>
        <div class="tarjeta nota" id="nota-calibracion">
          <h2>Nota: recalibración de los picnómetros</h2>
          <p>Las curvas de calibración actuales (${FECHA_CALIBRACION}) se usan de forma <b>provisional</b>. No siguen el
            procedimiento de la INV E-128-13, por lo que <b>todos los picnómetros se deben volver a calibrar</b>:</p>
          <ul class="lista-simple">
            <li>No se registró la masa del picnómetro seco, Mp (numeral 6.1: 5 pesadas, desviación estándar ≤ 0.02 g). Sin
              ella tampoco se puede hacer la verificación de 0.06 g antes de cada ensayo (numeral 7.1).</li>
            <li>Mpw,t se obtiene con una curva cúbica empírica y no con Mpw,t = Mp + Vp · ρw,t (fórmula 128.2), con Vp de
              5 mediciones y desviación estándar ≤ 0.05 cm³ (numerales 6.6 a 6.8).</li>
            <li>Hay puntos de calibración fuera de 15 a 30 °C (numeral 6.3), por ejemplo 38.5 °C (D) y 13.5 °C (18).</li>
            <li>En el Excel LG-PT-10 F02 V4, la tabla de coeficientes de la hoja INFORME tiene errores: el picnómetro 3
              (c y d no coinciden con su calibración; Gs con 0.04 de diferencia) y el 16 (copia del 15).</li>
          </ul>
          <p>Propuesta: calibrar cada picnómetro según la sección 6 y usar como curva Mpw,t = Mp + Vp · ρw(T), que es la de
            la norma y conserva la selección del picnómetro en el ensayo.</p>
        </div>
        <div data-lista="ge.dets"></div>` },
    ],
    listas: {
      "ge.dets": {
        titulo: "Determinación",
        campos(E) {
          const comunes = [{ k: "mpws", l: "Mpws,t (g)", num: true }, { k: "tt", l: "Tt (°C)", num: true },
            { k: "mrec", l: "Recipiente (g)", num: true }, { k: "mrecs", l: "Recipiente + suelo seco (g)", num: true }];
          if (fuenteDe(E.ge || {}) === "curva")
            return [{ k: "picnometro", l: "Picnómetro N°",
              opciones: [["", "Seleccione…"]].concat(Object.keys(CURVAS).map((k) => [k, k])) }].concat(comunes);
          return [{ k: "picnometro", l: "Picnómetro N°" }, { k: "mp", l: "Mp (g)", num: true }, { k: "vp", l: "Vp (cm³)", num: true },
            { k: "mpwc", l: "Mpw,c (g), si no hay Vp", num: true }, { k: "tc", l: "Tc (°C), si no hay Vp", num: true }].concat(comunes);
        },
        linea(R, i) {
          const q = R.dets.find((x) => x.id === i + 1);
          const mpw = q && q.curva && q.mpwt !== null ? `Mpw,t (curva) = ${F(q.mpwt, 2)} g · ` : "";
          if (!q || q.g20 === null) return mpw + "G20: —";
          return mpw + `Ms = ${F(q.ms, 2)} g · Gt = ${F(q.gt, 3)} · K = ${F(q.K, 5)} · <b>G20 = ${F(q.g20, 3)}</b>`;
        },
      },
    },
    calcular,
    alActualizar(R) {
      const af = document.getElementById("ayuda-fuente");
      if (af) af.textContent = R.fuente === "curva"
        ? `Seleccione el picnómetro: Mpw,t se calcula con su curva de calibración (${FECHA_CALIBRACION}) a la temperatura Tt.`
        : "Mp: masa promedio del picnómetro seco y Vp volumen calibrado (numerales 6.1 y 6.8). Si no tiene Vp, ingrese una " +
          "medición de calibración (Mpw,c y Tc) y se calcula con la fórmula 128.1.";
      const nota = document.getElementById("nota-calibracion");
      if (nota) nota.hidden = R.fuente !== "curva";
      const ay = document.getElementById("ayuda-ge");
      if (ay) ay.textContent = R.recomendada
        ? `Masa seca recomendada (Tabla 128-1): ${R.recomendada[0]} ± ${R.recomendada[1]} g.` : "";
    },
    resultadosHTML(R) {
      const pares = [["G20", F(R.g20, 3)]];
      if (R.gs20 !== null) pares.push(["Gs20 promedio", F(R.gs20, 3)]);
      return cifras(pares) + `<div class="tarjeta"><ul class="lista-simple">${R.dets.map((q) =>
        `<li>Picnómetro ${esc(q.pic)}: Gt = ${F(q.gt, 3)} a ${F(q.tt, 1)} °C → <b>G20 = ${F(q.g20, 3)}</b></li>`).join("")}</ul>` +
        `<div class="detalle">G20 = K · Gt (fórmula 128.4). Se reporta a 0.01 y, si se desea, a 0.001.</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const g = d.ge || {};
        return [
          ["Método", METODOS[r.metodo]],
          ["Masa del picnómetro con agua a Tt", FUENTES[r.fuente]],
          ["Tipo de suelo (Tabla 128-1) / volumen del picnómetro", `${(TABLA_128_1[g.tipoSuelo] || {}).n || "—"} / ${g.volumen || "—"} ml`],
          ["Masa seca recomendada (Tabla 128-1)", r.recomendada ? `${r.recomendada[0]} ± ${r.recomendada[1]} g` : "—"],
          ["Partículas retenidas en el tamiz de 4.75 mm (No. 4)", r.R !== null ? `${F(r.R, 1)} %` : "—"],
          ["Material excluido del ensayo", (g.excluido || "").trim() || "Ninguno"],
          ["Material ensayado", "Fracción que pasa el tamiz de 4.75 mm (No. 4)"],
        ];
      },
      cuerpo(inf, d, r) {
        inf.seccion("Calibración de los picnómetros (sección 6)", 110);
        if (r.fuente === "curva") {
          const e = (v) => (v === undefined ? "—" : v.toExponential(4));
          inf.tabla([0.8, 1, 1, 1, 1, 1, 0.9], [["Picnómetro", "a", "b", "c", "d", "Rango calibrado (°C)", "Error máx. (g)"]].concat(
            r.dets.map((q) => (q.curva ? [q.pic, e(q.curva.a), e(q.curva.b), e(q.curva.c), F(q.curva.d, 3),
              `${F(q.curva.tmin, 1)} – ${F(q.curva.tmax, 1)}`, F(q.curva.errMax, 3)] : [q.pic, "—", "—", "—", "—", "—", "—"]))),
            { size: 7.5 });
          inf.parrafo(`Mpw,t = a·T³ + b·T² + c·T + d: curva de calibración de cada picnómetro (${FECHA_CALIBRACION}), ajustada ` +
            "por mínimos cuadrados con todos sus puntos de calibración. El error máximo es la mayor diferencia entre la curva y " +
            "los puntos medidos.", { size: 8 });
        } else {
          inf.tabla([1, 1, 1, 1, 1, 1.1], [["Picnómetro", "Mp (g)", "Mpw,c (g)", "Tc (°C)", "Vp (cm³)", "Origen de Vp"]].concat(
            r.dets.map((q) => [q.pic, F(q.mp), F(q.mpwc), F(q.tc, 1), F(q.vp), q.vpDato !== null ? "Calibración registrada" : "Fórmula 128.1"])),
            { size: 7.5 });
        }
        inf.seccion("Determinación de la gravedad específica (sección 8)", 130);
        inf.tabla([0.9, 0.8, 0.8, 0.8, 0.9, 0.8, 0.9, 0.8, 0.8, 0.8], [["Picnómetro", "Mpws,t (g)", "Tt (°C)", "ρw,t (g/cm³)",
          "Mpw,t (g)", "Recipiente (g)", "Rec. + suelo seco (g)", "Ms (g)", "Gt", "G20"]].concat(r.dets.map((q) => [q.pic,
          F(q.mpws), F(q.tt, 1), F(q.rhoWt, 5), F(q.mpwt), F(q.mrec), F(q.mrecs), F(q.ms), F(q.gt, 3), F(q.g20, 3)])),
          { size: 7 });
        inf.parrafo((r.fuente === "curva" ? "Mpw,t según la curva de calibración del picnómetro; " : "Mpw,t = Mp + Vp · ρw,t (fórmula 128.2); ") +
          "Gt = Ms / [Mpw,t − (Mpws,t − Ms)] (fórmula 128.3); " +
          "G20 = K · Gt (fórmula 128.4). ρw,t y K según la Tabla 128-2, interpoladas cada 0.1 °C.", { size: 8 });
        if (r.gs20 !== null)
          inf.parrafo(`Gravedad específica promedio de todo el suelo (fórmula 128.5): Gs20 = 1 / (R/100/G1 + P/100/G2), con ` +
            `R = ${F(r.R, 1)} %, G1 = ${F(r.g1, 3)} y G2 = ${F(r.g20, 3)}.`, { size: 8 });
      },
      resumen(d, r) {
        const filas = r.dets.map((q) => [`G20, picnómetro ${q.pic}`, F(q.g20, 3)]);
        filas.push(["Gravedad específica a 20 °C, G20 (aproximada a 0.01)", F(r.g20, 2)],
          ["Gravedad específica a 20 °C, G20 (aproximada a 0.001)", F(r.g20, 3)]);
        if (r.gs20 !== null) filas.push(["Gravedad específica promedio del suelo, Gs20 (numeral 8.4)", F(r.gs20, 3)]);
        return filas;
      },
    },
    resumenCorto: (R) => (R.g20 === null ? "Sin datos" : `G20 = ${F(R.g20, 3)}`),
  };
})();
