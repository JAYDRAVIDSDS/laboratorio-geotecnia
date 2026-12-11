// Compresión inconfinada en muestras de suelos: INV E-152-13.
"use strict";

(() => {
  const F = Calc.fmt, G = 9.80665;
  const CARGA = { kN: [1, "kN"], N: [0.001, "N"], kgf: [G / 1000, "kgf"], div: [null, "div"] };
  const TIPOS = { inalterado: "Inalterado", remoldeado: "Remoldeado", compactado: "Compactado" };
  const FALLAS = { cizalla: "Plano de cizalla inclinado", cono: "Cónica", abombamiento: "Abombamiento (barril)",
    vertical: "Agrietamiento vertical (columnar)", otra: "Otra (ver observaciones)" };

  function calcular(E) {
    const c = E.ci || {}, r = { avisos: [] };
    const ds = ["d1", "d2", "d3"].map((k) => Calc.num(c[k])).filter((x) => x !== null);
    const hs = ["h1", "h2", "h3"].map((k) => Calc.num(c[k])).filter((x) => x !== null);
    r.ds = ds; r.hs = hs; r.D = Calc.promedio(ds); r.L0 = Calc.promedio(hs);
    r.A0 = r.D ? Math.PI * r.D * r.D / 4 : null;                      // mm²
    r.V = r.A0 && r.L0 ? r.A0 * r.L0 / 1000 : null;                   // cm³
    r.HD = r.D && r.L0 ? r.L0 / r.D : null;
    if (ds.length && ds.length < 3 || hs.length && hs.length < 3)
      r.avisos.push("La norma pide al menos tres medidas de la altura y tres del diámetro (numeral 5.1).");
    if (r.D !== null && r.D < 30) r.avisos.push(`El diámetro (${F(r.D, 1)} mm) es menor que el mínimo de 30 mm (numeral 5.1).`);
    if (r.HD !== null && (r.HD < 2 || r.HD > 2.5)) r.avisos.push(`La relación altura/diámetro es ${F(r.HD, 2)}; debe estar entre 2 y 2.5 (numeral 5.1).`);
    r.M = Calc.num(c.masa);
    r.w = Calc.contenidoAgua(c.m1, c.m2, c.m3);
    r.m1 = Calc.num(c.m1); r.m2 = Calc.num(c.m2); r.m3 = Calc.num(c.m3);
    r.rho = r.M && r.V ? r.M / r.V : null;
    r.rhoD = r.rho !== null && r.w !== null ? r.rho / (1 + r.w / 100) : null;
    r.gammaD = r.rhoD !== null ? r.rhoD * G : null;
    r.gs = Calc.num(c.gs);
    r.S = null;
    if (r.gs && r.rhoD) { const e = r.gs / r.rhoD - 1; r.S = e > 0 ? r.w * r.gs / e : null; }
    // Lecturas: deformación y carga
    const fCarga = c.unidadCarga === "div" ? (Calc.num(c.kAnillo) || null) / 1000 : (CARGA[c.unidadCarga] || CARGA.kN)[0];
    const fDef = c.unidadDef === "div" ? Calc.num(c.kDef) : 1;
    if (c.unidadCarga === "div" && !Calc.num(c.kAnillo)) r.avisos.push("Ingrese la constante del anillo de carga (N/div).");
    if (c.unidadDef === "div" && !Calc.num(c.kDef)) r.avisos.push("Ingrese la constante del deformímetro (mm/div).");
    r.lect = [];
    (c.lecturas || []).forEach((t, i) => {
      const dl = Calc.num(t.def), pl = Calc.num(t.carga);
      if (dl === null && pl === null) return;
      const q = { id: i + 1, defLeida: dl, cargaLeida: pl, dL: null, P: null, eps: null, A: null, sigma: null };
      if (dl !== null && fDef) q.dL = dl * fDef;
      if (pl !== null && fCarga) q.P = pl * fCarga;                    // kN
      if (q.dL !== null && r.L0) {
        q.eps = q.dL / r.L0 * 100;                                     // fórmula 152.2
        if (r.A0) q.A = r.A0 / (1 - q.eps / 100);                      // fórmula 152.3
      }
      if (q.P !== null && q.A) q.sigma = q.P * 1e6 / q.A;              // fórmula 152.4, kPa
      r.lect.push(q);
    });
    // qu: esfuerzo máximo o esfuerzo al 15 % de deformación, lo que ocurra primero (numerales 2.1.1 y 7.4)
    r.qu = r.epsF = null; r.al15 = false;
    const v = r.lect.filter((q) => q.sigma !== null && q.eps !== null).sort((a, b) => a.eps - b.eps);
    if (v.length) {
      let tramo = v.filter((q) => q.eps <= 15 + 1e-9);
      const pico = tramo.reduce((m, q) => (m === null || q.sigma > m.sigma ? q : m), null);
      const despues = v.find((q) => q.eps > 15);
      const ultimo = tramo[tramo.length - 1];
      if (pico && (pico !== ultimo || !despues)) { r.qu = pico.sigma; r.epsF = pico.eps; }
      else if (ultimo && despues) {
        // El esfuerzo sigue creciendo hasta el 15 %: se interpola el esfuerzo al 15 % de deformación
        const f = (15 - ultimo.eps) / (despues.eps - ultimo.eps);
        const s15 = ultimo.sigma + f * (despues.sigma - ultimo.sigma);
        r.qu = Math.max(pico.sigma, s15); r.epsF = 15; r.al15 = true;
      } else if (!tramo.length) { r.qu = null; }
      if (v[v.length - 1].eps < 15 && pico === v[v.length - 1])
        r.avisos.push("La carga no disminuyó y no se alcanzó el 15 % de deformación: el ensayo debe continuar hasta la falla (numeral 6.3).");
    }
    r.su = r.qu !== null ? r.qu / 2 : null;
    r.velocidad = Calc.num(c.velocidad);
    if (r.velocidad !== null && (r.velocidad < 0.5 || r.velocidad > 2.5))
      r.avisos.push(`La velocidad de deformación (${F(r.velocidad, 2)} %/min) debe estar entre 0.5 y 2.5 %/min (numeral 6.2).`);
    r.tFalla = r.velocidad && r.epsF !== null ? r.epsF / r.velocidad : null;
    if (r.tFalla !== null && r.tFalla > 15) r.avisos.push(`El tiempo hasta la falla (${F(r.tFalla, 1)} min) excede 15 minutos (numeral 6.2).`);
    r.quRem = Calc.num(c.quRemoldeado);
    r.St = r.qu && r.quRem ? r.qu / r.quRem : null;                   // fórmula 152.5
    r.uCarga = c.unidadCarga || "kN";
    r.uDef = c.unidadDef === "div" ? "div" : "mm";
    return r;
  }

  function grafica(r) {
    const v = r.lect.filter((q) => q.sigma !== null && q.eps !== null).sort((a, b) => a.eps - b.eps);
    const series = [{ pts: v.map((q) => [q.eps, q.sigma]), color: AZUL, marcador: "circulo", etiqueta: "Esfuerzo – deformación" }];
    if (r.qu !== null) series.push({ pts: [[r.epsF, r.qu]], color: NARANJA, marcador: "rombo", linea: false,
      etiqueta: `qu = ${F(r.qu, 0)} kPa a ε = ${F(r.epsF, 1)} %` });
    return { titulo: "Esfuerzo – deformación axial", xlabel: "Deformación axial, ε (%)", ylabel: "Esfuerzo de compresión, σc (kPa)",
      xmin: 0, ymin: 0, series, leyenda: "abajo-der", lineasV: [{ x: 15, texto: "15 %" }] };
  }

  ENSAYOS.inconfinada = {
    id: "inconfinada",
    nombre: "Compresión inconfinada",
    descripcion: "Resistencia a la compresión inconfinada (qu) y al corte (su) de suelos cohesivos.",
    cuadro: "Compresión inconfinada",
    norma: "INV E-152-13",
    pie: "Compresión inconfinada en muestras de suelos (INV E-152-13)",
    lineaNorma: "Compresión inconfinada en muestras de suelos (INV E-152-13) · INVIAS",
    archivo: "Compresion_inconfinada",
    equipos: [
      ["prensa", "Aparato de compresión (prensa)"],
      ["anillo", "Anillo o celda de carga"],
      ["deformimetro", "Deformímetro (indicador de deformación)"],
      ["calibrador", "Calibrador (pie de rey)"],
      ["cronometro", "Cronómetro"],
      ["balanza", "Balanza"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
    ],
    nuevo() {
      const lect = Array.from({ length: 12 }, () => ({}));
      return { ci: { tipo: "inalterado", unidadCarga: "kN", kAnillo: "", unidadDef: "mm", kDef: "", velocidad: "1",
        wMomento: "despues", wOrigen: "completa", falla: "cizalla", angulo: "", gs: "", ll: "", lp: "", quRemoldeado: "",
        particulas: false, lecturas: lect } };
    },
    condicionesHTML: `
      <label>Tipo de espécimen
        <select data-k="ci.tipo"><option value="inalterado">Inalterado</option><option value="remoldeado">Remoldeado</option><option value="compactado">Compactado</option></select></label>
      <label>Velocidad de deformación (%/min)<input data-k="ci.velocidad" inputmode="decimal"></label>
      <label>Unidad de la carga
        <select data-k="ci.unidadCarga"><option value="kN">kN</option><option value="N">N</option><option value="kgf">kgf</option><option value="div">Divisiones del anillo</option></select></label>
      <label>Constante del anillo (N/div)<input data-k="ci.kAnillo" inputmode="decimal"></label>
      <label>Unidad de la deformación
        <select data-k="ci.unidadDef"><option value="mm">mm</option><option value="div">Divisiones del deformímetro</option></select></label>
      <label>Constante del deformímetro (mm/div)<input data-k="ci.kDef" inputmode="decimal"></label>
      <label>Contenido de agua tomado
        <select data-k="ci.wMomento"><option value="despues">Después del ensayo</option><option value="antes">Antes del ensayo</option></select></label>
      <label>Muestra para contenido de agua
        <select data-k="ci.wOrigen"><option value="completa">Espécimen completo</option><option value="recortes">Recortes</option></select></label>
      <label>Tipo de falla
        <select data-k="ci.falla">${Object.entries(FALLAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label>Ángulo del plano de falla (°), si aplica<input data-k="ci.angulo" inputmode="decimal"></label>
      <label>Gravedad específica, Gs (saturación)<input data-k="ci.gs" inputmode="decimal"></label>
      <label>qu de la muestra remoldeada (kPa), para sensibilidad<input data-k="ci.quRemoldeado" inputmode="decimal"></label>
      <label>Límite líquido (%), si se determinó<input data-k="ci.ll" inputmode="decimal"></label>
      <label>Límite plástico (%), si se determinó<input data-k="ci.lp" inputmode="decimal"></label>
      <label class="check ancho"><input type="checkbox" data-k="ci.particulas"> Se encontraron partículas mayores que las permitidas (numeral 5.1)</label>`,
    vistas: [
      { id: "v-ci-esp", boton: "Espécimen", html: `
        <div class="tarjeta">
          <h2>Espécimen – INV E-152-13</h2>
          <p class="ayuda">Diámetro mínimo 30 mm y relación altura/diámetro entre 2 y 2.5. Tres medidas de la altura (a 120°) y tres del
            diámetro (numeral 5.1).</p>
          <div class="rejilla">
            <label>Diámetro 1 (mm)<input data-k="ci.d1" inputmode="decimal"></label>
            <label>Altura 1 (mm)<input data-k="ci.h1" inputmode="decimal"></label>
            <label>Diámetro 2 (mm)<input data-k="ci.d2" inputmode="decimal"></label>
            <label>Altura 2 (mm)<input data-k="ci.h2" inputmode="decimal"></label>
            <label>Diámetro 3 (mm)<input data-k="ci.d3" inputmode="decimal"></label>
            <label>Altura 3 (mm)<input data-k="ci.h3" inputmode="decimal"></label>
            <label class="ancho">Masa del espécimen (g)<input data-k="ci.masa" inputmode="decimal"></label>
          </div>
          <p class="ayuda" id="ayuda-ci"></p>
        </div>
        <div class="tarjeta">
          <h2>Contenido de agua (INV E-122)</h2>
          <div class="rejilla">
            <label>M1 recipiente (g)<input data-k="ci.m1" inputmode="decimal"></label>
            <label>M2 recipiente + suelo húmedo (g)<input data-k="ci.m2" inputmode="decimal"></label>
            <label>M3 recipiente + suelo seco (g)<input data-k="ci.m3" inputmode="decimal"></label>
          </div>
        </div>` },
      { id: "v-ci-lect", boton: "Lecturas", html: `
        <div class="tarjeta">
          <h2>Lecturas de carga y deformación</h2>
          <p class="ayuda">De 10 a 15 lecturas suelen bastar (numeral 6.2). Se continúa hasta que la carga disminuya o hasta el 15 % de
            deformación (numeral 6.3).</p>
        </div>
        <div data-lista="ci.lecturas"></div>
        <div class="tarjeta"><div id="g-ci-mini" class="grafica"></div></div>` },
    ],
    listas: {
      "ci.lecturas": {
        titulo: "Lectura",
        compacto: true,
        campos: [{ k: "def", l: "Deformación", num: true }, { k: "carga", l: "Carga", num: true }],
        linea(R, i) {
          const q = R.lect.find((x) => x.id === i + 1);
          return !q || q.sigma === null ? "" : `ε = ${F(q.eps, 1)} % · A = ${F(q.A, 0)} mm² · σ = ${F(q.sigma, 0)} kPa`;
        },
      },
    },
    calcular,
    alActualizar(R) {
      const a = document.getElementById("ayuda-ci");
      if (a) a.textContent = R.D ? `D = ${F(R.D, 2)} mm · H = ${F(R.L0, 2)} mm · H/D = ${F(R.HD, 2)} · A0 = ${F(R.A0, 0)} mm² · ` +
        `ρ = ${F(R.rho, 3)} g/cm³` : "";
      const g = document.getElementById("g-ci-mini");
      if (g) g.innerHTML = svgXY(grafica(R));
    },
    resultadosHTML(R) {
      return cifras([["qu (kPa)", F(R.qu, 0)], ["su (kPa)", F(R.su, 0)], ["εf (%)", F(R.epsF, 1)]]) +
        `<div class="tarjeta"><div class="detalle">w = ${F(R.w, 1)} % · ρd = ${F(R.rhoD, 3)} g/cm³ · γd = ${F(R.gammaD, 2)} kN/m³` +
        `${R.S !== null ? ` · S = ${F(R.S, 1)} %` : ""}${R.St !== null ? ` · Sensibilidad St = ${F(R.St, 2)}` : ""}</div></div>` +
        `<div class="tarjeta"><div class="grafica">${svgXY(grafica(R))}</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const c = d.ci || {};
        return [
          ["Tipo de espécimen", TIPOS[c.tipo] || "—"],
          ["Velocidad de deformación (%/min)", F(r.velocidad, 2)],
          ["Contenido de agua", `Tomado ${c.wMomento === "antes" ? "antes" : "después"} del ensayo, ${c.wOrigen === "recortes" ? "de recortes" : "del espécimen completo"}`],
          ["Unidades de lectura", `Carga en ${r.uCarga === "div" ? `divisiones (${F(Calc.num(c.kAnillo), 3)} N/div)` : r.uCarga}; ` +
            `deformación en ${r.uDef === "div" ? `divisiones (${F(Calc.num(c.kDef), 4)} mm/div)` : "mm"}`],
          ["Partículas mayores que las permitidas (numeral 5.1)", c.particulas ? "Sí (ver observaciones)" : "No"],
        ];
      },
      cuerpo(inf, d, r) {
        const c = d.ci || {};
        inf.seccion("Espécimen", 120);
        inf.tabla([2, 1.5, 2, 1.5], [
          ["Diámetros (mm)", r.ds.map((x) => F(x)).join(" / ") || "—", "Diámetro promedio D (mm)", F(r.D)],
          ["Alturas (mm)", r.hs.map((x) => F(x)).join(" / ") || "—", "Altura promedio L0 (mm)", F(r.L0)],
          ["Relación altura/diámetro", F(r.HD, 2), "Área inicial A0 (mm²)", F(r.A0, 1)],
          ["Masa del espécimen (g)", F(r.M), "Volumen (cm³)", F(r.V)],
          ["Contenido de agua: M1* / M2* / M3* (g)", `${F(r.m1)} / ${F(r.m2)} / ${F(r.m3)}`, "Contenido de agua, w (%)", F(r.w, 1)],
          ["Densidad húmeda, ρ (g/cm³)", F(r.rho, 3), "Densidad seca, ρd (g/cm³)", F(r.rhoD, 3)],
          ["Peso unitario seco, γd (kN/m³)", F(r.gammaD, 2), "Grado de saturación, S (%)", r.S !== null ? F(r.S, 1) : "No calculado"],
        ], { nEnc: 0, size: 8, alinear: ["l", "c", "l", "c"], sinEspacio: true });
        PDF.notaMasas(inf, "INV E-122-13");
        inf.seccion("Lecturas y cálculos", 140);
        inf.tabla([0.6, 1, 1, 1, 1, 1, 1.1, 1.1], [["N°", `Deformación (${r.uDef})`, "ΔL (mm)", `Carga (${r.uCarga})`, "P (kN)",
          "ε (%)", "A (mm²)", "σc (kPa)"]].concat(r.lect.map((q) => [q.id, F(q.defLeida, 3), F(q.dL, 3), F(q.cargaLeida, 3), F(q.P, 4),
          F(q.eps, 1), F(q.A, 1), F(q.sigma, 0)])), { size: 7.5 });
        inf.parrafo("ε = ΔL / L0 × 100 (fórmula 152.2); A = A0 / (1 − ε/100) (152.3); σc = P / A (152.4). qu es el esfuerzo máximo o el " +
          "esfuerzo al 15 % de deformación, lo que ocurra primero (numeral 7.4); su = qu / 2.", { size: 8 });
        inf.figura((g, w, h) => graficaXY(g, w, h, grafica(r)), 520, 320, 290);
        inf.tabla([2, 2.6], [["Tipo de falla", FALLAS[c.falla] || "—"],
          ["Ángulo del plano de falla (°)", Calc.num(c.angulo) !== null ? F(Calc.num(c.angulo), 0) : "—"]],
          { nEnc: 0, size: 8.5, negritaCol0: true });
      },
      resumen(d, r) {
        const c = d.ci || {};
        const f = [["Resistencia a la compresión inconfinada, qu (kPa)", F(r.qu, 0)],
          ["Resistencia al corte, su = qu / 2 (kPa)", F(r.su, 0)],
          ["Deformación en el instante de la falla (%)", F(r.epsF, 1) + (r.al15 ? " (esfuerzo al 15 %)" : "")],
          ["Velocidad promedio de deformación (%/min)", F(r.velocidad, 2)],
          ["Altura y diámetro promedios (mm) / relación H/D", `${F(r.L0, 2)} / ${F(r.D, 2)} / ${F(r.HD, 2)}`],
          ["Densidad seca inicial (g/cm³) / contenido de agua (%)", `${F(r.rhoD, 3)} / ${F(r.w, 1)}`]];
        if (r.S !== null) f.push(["Grado de saturación (%)", F(r.S, 1)]);
        if (Calc.num(c.ll) !== null || Calc.num(c.lp) !== null) f.push(["Límite líquido / límite plástico (%)",
          `${F(Calc.num(c.ll), 0)} / ${F(Calc.num(c.lp), 0)}`]);
        if (r.St !== null) f.push(["Sensibilidad, St = qu inalterado / qu remoldeado", F(r.St, 2)]);
        return f;
      },
    },
    resumenCorto: (R) => (R.qu === null ? "Sin datos" : `qu = ${F(R.qu, 0)} kPa · su = ${F(R.su, 0)} kPa`),
  };
})();
