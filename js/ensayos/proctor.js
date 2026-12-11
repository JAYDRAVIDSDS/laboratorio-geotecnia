// Relaciones humedad – peso unitario seco, ensayo modificado de compactación: INV E-142-13,
// con la corrección por sobretamaños de la norma INV E-143-13.
"use strict";

(() => {
  const F = Calc.fmt, G = 9.80665;
  const GAMMA_W_SAT = 9.789;           // peso unitario del agua a 20 °C para la curva de saturación (numeral 8.4)
  const GAMMA_W_E143 = 9.802;          // peso unitario del agua en la corrección por sobretamaños (INV E-143)
  const RHO_W = GAMMA_W_SAT / G;
  const METODOS = {
    A: { d: 101.6, golpes: 25, mat: "pasa el tamiz de 4.75 mm (No. 4)" },
    B: { d: 101.6, golpes: 25, mat: "pasa el tamiz de 9.5 mm (3/8\")" },
    C: { d: 152.4, golpes: 56, mat: "pasa el tamiz de 19.0 mm (3/4\")" },
  };

  // Ajuste por mínimos cuadrados de un polinomio de grado n (ecuaciones normales con eliminación de Gauss)
  function polyfit(x, y, n) {
    const m = n + 1, A = Array.from({ length: m }, () => new Array(m + 1).fill(0));
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) A[i][j] = x.reduce((s, v) => s + Math.pow(v, i + j), 0);
      A[i][m] = x.reduce((s, v, k) => s + Math.pow(v, i) * y[k], 0);
    }
    for (let c = 0; c < m; c++) {
      let p = c;
      for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < m; r++) if (r !== c) {
        const f = A[r][c] / A[c][c];
        for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k];
      }
    }
    return A.map((fila, i) => fila[m] / fila[i]);          // coeficientes c0 + c1·x + c2·x² ...
  }
  const evaluar = (c, x) => c.reduce((s, ci, i) => s + ci * Math.pow(x, i), 0);

  function calcular(E) {
    const p = E.pm || {}, r = { avisos: [], metodo: p.metodo || "C" };
    const met = METODOS[r.metodo] || METODOS.C;
    r.met = met;
    r.d = Calc.num(p.diametro) || met.d;
    r.h = Calc.num(p.altura) || 116.43;
    r.V = Calc.num(p.volumen) || Math.PI * r.d * r.d / 4 * r.h / 1000;
    r.molde = Calc.num(p.masaMolde);
    r.gs = Calc.num(p.gs);
    if (r.metodo !== "C" && r.d > 120) r.avisos.push("El molde de 152.4 mm no se debe usar con los métodos A o B (numeral 1.3.1).");
    r.puntos = [];
    (p.puntos || []).forEach((t, i) => {
      const mt = Calc.num(t.mt), m1 = Calc.num(t.m1), m2 = Calc.num(t.m2), m3 = Calc.num(t.m3);
      if (mt === null && m1 === null && m2 === null && m3 === null) return;
      const q = { id: i + 1, recipiente: (t.recipiente || "").trim(), mt, m1, m2, m3, w: Calc.contenidoAgua(m1, m2, m3),
        mh: null, rhoH: null, rhoD: null, gammaD: null, S: null };
      if (mt !== null && r.molde !== null) {
        q.mh = mt - r.molde;
        q.rhoH = q.mh / r.V;                                          // fórmula 142.4
        if (q.w !== null) {
          q.rhoD = q.rhoH / (1 + q.w / 100);                          // fórmula 142.5
          q.gammaD = q.rhoD * G;                                      // fórmula 142.6
          if (r.gs) {
            const e = r.gs * RHO_W / q.rhoD - 1;
            q.S = e > 0 ? q.w * r.gs / e : null;
            if (q.S !== null && q.S > 100) Calc.errorDatos(r, `Punto ${q.id}: la saturación supera el 100 %; la curva de compactación no puede ` +
              "cortar la de saturación (nota 6): revise Gs, masas o contenidos de agua.");
          }
        }
      }
      r.puntos.push(q);
    });
    const val = r.puntos.filter((q) => q.w !== null && q.rhoD !== null).sort((a, b) => a.w - b.w);
    r.coef = r.wOpt = r.rhoMax = r.gammaMax = null;
    if (val.length >= 3) {
      const grado = Math.min(p.ajuste === "2" ? 2 : p.ajuste === "3" ? 3 : val.length >= 5 ? 3 : 2, val.length - 1);
      r.grado = grado;
      r.coef = polyfit(val.map((q) => q.w), val.map((q) => q.rhoD), grado);
      const w0 = val[0].w, w1 = val[val.length - 1].w;
      let mejor = -Infinity, wm = w0, im = 0;
      for (let k = 0; k <= 2000; k++) {
        const w = w0 + (w1 - w0) * k / 2000, y = evaluar(r.coef, w);
        if (y > mejor) { mejor = y; wm = w; im = k; }
      }
      r.wOpt = wm; r.rhoMax = mejor; r.gammaMax = mejor * G;
      if (im === 0 || im === 2000) r.avisos.push("El máximo de la curva queda en un extremo de los datos: faltan puntos en la rama seca o en la húmeda.");
      const secos = val.filter((q) => q.w < r.wOpt).length, humedos = val.filter((q) => q.w > r.wOpt).length;
      if (secos < 2 || humedos < 2) r.avisos.push(`La norma pide al menos dos puntos a cada lado de la humedad óptima (hay ${secos} en la ` +
        `rama seca y ${humedos} en la húmeda), numeral 7.2.1.`);
      if (val.length < 4) r.avisos.push("La norma pide al menos cuatro (preferiblemente cinco) puntos de compactación (numeral 7.2.1).");
    } else if (r.puntos.length) r.avisos.push("Se necesitan al menos tres puntos con densidad y contenido de agua para trazar la curva.");

    // Corrección por sobretamaños (INV E-143)
    r.pfg = Calc.num(p.pfg); r.gm = Calc.num(p.gm); r.wc = Calc.num(p.wc);
    r.pfe = r.pfg === null ? null : 100 - r.pfg;
    r.gammaCorr = r.rhoCorr = r.wCorr = null;
    if (r.pfg !== null) {
      if (r.pfg > 30) r.avisos.push("Más de 30 % de sobretamaños: el ensayo INV E-142 no es aplicable (numeral 1.2).");
      if (r.pfg > 5 && r.gm && r.gammaMax) {
        const gF = r.gammaMax;
        r.gammaCorr = 100 * gF * GAMMA_W_E143 * r.gm / (gF * r.pfg + r.gm * r.pfe * GAMMA_W_E143);   // fórmula 143.5
        r.rhoCorr = r.gammaCorr / G;
        r.wCorr = (r.wOpt * r.pfe + (r.wc || 0) * r.pfg) / 100;                                      // fórmula 143.4
      } else if (r.pfg > 5) r.avisos.push("Hay más de 5 % de sobretamaños: ingrese la gravedad específica de la fracción gruesa (GM) " +
        "para aplicar la corrección de la norma INV E-143 (numeral 1.4).");
    }
    return r;
  }

  function grafica(r) {
    const val = r.puntos.filter((q) => q.w !== null && q.rhoD !== null);
    const series = [{ pts: val.map((q) => [q.w, q.rhoD]), color: AZUL, marcador: "circulo", linea: false, etiqueta: "Puntos de compactación" }];
    if (r.coef) {
      const w0 = Math.min(...val.map((q) => q.w)), w1 = Math.max(...val.map((q) => q.w)), pts = [];
      for (let k = 0; k <= 60; k++) { const w = w0 + (w1 - w0) * k / 60; pts.push([w, evaluar(r.coef, w)]); }
      series.push({ pts, color: AZUL, ancho: 1.5, etiqueta: `Ajuste polinómico de grado ${r.grado}` });
      series.push({ pts: [[r.wOpt, r.rhoMax]], color: NARANJA, marcador: "rombo", linea: false,
        etiqueta: `ρd máx = ${F(r.rhoMax, 3)} g/cm³ · w ópt = ${F(r.wOpt, 1)} %` });
    }
    const ys = val.map((q) => q.rhoD), ws = val.map((q) => q.w);
    const o = { titulo: "Curva de compactación", xlabel: "Contenido de agua, w (%)", ylabel: "Densidad seca, ρd (g/cm³)", series,
      leyenda: "arriba-izq" };
    if (ys.length) {
      const my = Math.max(0.04, 0.3 * (Math.max(...ys) - Math.min(...ys)));
      o.ymin = Math.min(...ys) - my; o.ymax = Math.max(...ys) + my;
      o.xmin = Math.max(0, Math.min(...ws) - 1.5); o.xmax = Math.max(...ws) + 1.5;
      if (r.gs) [[100, null], [90, [4, 3]], [80, [1.5, 2]]].forEach(([s, dash]) => {
        const pts = [];
        for (let k = 0; k <= 40; k++) { const w = o.xmin + (o.xmax - o.xmin) * k / 40; pts.push([w, r.gs * RHO_W / (1 + w * r.gs / s)]); }
        series.push({ pts, color: GRIS, ancho: 1, dash, etiqueta: s === 100 ? `S = 100 % (Gs = ${F(r.gs, 2)})` : `S = ${s} %` });
      });
    }
    return o;
  }

  ENSAYOS.proctor = {
    id: "proctor",
    nombre: "Próctor modificado",
    descripcion: "Relación contenido de agua – densidad seca con energía modificada (2700 kN·m/m³).",
    cuadro: "Próctor modificado",
    norma: "INV E-142-13",
    pie: "Ensayo modificado de compactación (INV E-142-13)",
    lineaNorma: "Relaciones humedad – peso unitario seco en los suelos, ensayo modificado de compactación (INV E-142-13) · INVIAS",
    archivo: "Proctor_modificado",
    equipos: [
      ["molde", "Molde de compactación"],
      ["martillo", "Martillo de 44.48 N (caída de 457.2 mm)"],
      ["balanza", "Balanza"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["enrasador", "Regla metálica de enrase"],
      ["tamices", "Tamices (No. 4, 3/8\", 3/4\")"],
    ],
    nuevo() {
      return { pm: { metodo: "C", masaMolde: "", diametro: "152.4", altura: "116.43", volumen: "", gs: "", preparacion: "humeda",
        martillo: "manual", ajuste: "auto", pfg: "", gm: "", wc: "", puntos: [{}, {}, {}, {}, {}] } };
    },
    condicionesHTML: `
      <label>Método (Tabla 142-1)
        <select data-k="pm.metodo"><option value="A">A – molde de 101.6 mm, pasa No. 4, 25 golpes</option>
        <option value="B">B – molde de 101.6 mm, pasa 3/8", 25 golpes</option><option value="C">C – molde de 152.4 mm, pasa 3/4", 56 golpes</option></select></label>
      <label>Preparación de la muestra
        <select data-k="pm.preparacion"><option value="humeda">Vía húmeda</option><option value="seca">Vía seca</option></select></label>
      <label>Martillo
        <select data-k="pm.martillo"><option value="manual">Manual</option><option value="mecanico">Mecánico</option></select></label>
      <label>Masa del molde (g)<input data-k="pm.masaMolde" inputmode="decimal"></label>
      <label>Diámetro del molde (mm)<input data-k="pm.diametro" inputmode="decimal"></label>
      <label>Altura del molde (mm)<input data-k="pm.altura" inputmode="decimal"></label>
      <label>Volumen calibrado del molde (cm³), si lo tiene<input data-k="pm.volumen" inputmode="decimal"></label>
      <label>Gravedad específica, Gs (curva de saturación)<input data-k="pm.gs" inputmode="decimal"></label>
      <label>Ajuste de la curva
        <select data-k="pm.ajuste"><option value="auto">Automático (grado 3 con 5 o más puntos)</option><option value="2">Polinomio de grado 2</option><option value="3">Polinomio de grado 3</option></select></label>
      <label>Sobretamaños retirados, PFG (%)<input data-k="pm.pfg" inputmode="decimal"></label>
      <label>G de la fracción gruesa, GM (INV E-223)<input data-k="pm.gm" inputmode="decimal"></label>
      <label>Contenido de agua de la fracción gruesa (%)<input data-k="pm.wc" inputmode="decimal"></label>`,
    vistas: [
      { id: "v-pm", boton: "Ensayo", html: `
        <div class="tarjeta">
          <h2>Próctor modificado – INV E-142-13</h2>
          <p class="ayuda">Al menos cuatro (preferiblemente cinco) puntos, dos a cada lado de la humedad óptima. Contenido de agua con
            M1 (recipiente), M2 (recipiente + suelo húmedo) y M3 (recipiente + suelo seco).</p>
        </div>
        <div data-lista="pm.puntos"></div>
        <div class="tarjeta"><div id="g-proctor-mini" class="grafica"></div></div>` },
    ],
    listas: {
      "pm.puntos": {
        titulo: "Punto",
        campos: [{ k: "mt", l: "Masa molde + suelo (g)", num: true }, { k: "recipiente", l: "Recipiente N°" },
          { k: "m1", l: "M1 (g)", num: true }, { k: "m2", l: "M2 (g)", num: true }, { k: "m3", l: "M3 (g)", num: true }],
        linea(R, i) {
          const q = R.puntos.find((x) => x.id === i + 1);
          if (!q) return "—";
          return `w = <b>${F(q.w, 1)} %</b> · ρd = <b>${F(q.rhoD, 3)} g/cm³</b> · γd = ${F(q.gammaD, 2)} kN/m³`;
        },
      },
    },
    calcular,
    alActualizar(R) { const g = document.getElementById("g-proctor-mini"); if (g) g.innerHTML = svgXY(grafica(R)); },
    resultadosHTML(R) {
      return cifras([["w ópt (%)", F(R.wOpt, 1)], ["γd máx (kN/m³)", F(R.gammaMax, 2)], ["ρd máx (g/cm³)", F(R.rhoMax, 3)]]) +
        (R.gammaCorr ? `<div class="tarjeta"><div class="detalle">Corregido por sobretamaños (INV E-143): γd máx = ${F(R.gammaCorr, 2)} kN/m³ · ` +
          `w ópt = ${F(R.wCorr, 1)} %</div></div>` : "") +
        `<div class="tarjeta"><div class="grafica">${svgXY(grafica(R))}</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const p = d.pm || {};
        return [
          ["Método de compactación", `${r.metodo}: material que ${r.met.mat}; 5 capas, ${r.met.golpes} golpes por capa`],
          ["Molde: diámetro / altura / volumen", `${F(r.d, 1)} mm / ${F(r.h, 2)} mm / ${F(r.V, 1)} cm³`],
          ["Masa del molde (g)", F(r.molde, 1)],
          ["Preparación de la muestra", p.preparacion === "seca" ? "Vía seca" : "Vía húmeda"],
          ["Martillo", `${p.martillo === "mecanico" ? "Mecánico" : "Manual"}, 44.48 N, caída de 457.2 mm (2700 kN·m/m³)`],
          ["Gravedad específica, Gs", F(r.gs, 2)],
        ];
      },
      cuerpo(inf, d, r) {
        inf.seccion("Puntos de compactación (INV E-142-13)", 110);
        inf.tabla([0.6, 1, 1, 0.9, 0.8, 0.9, 0.9, 0.8, 0.9, 0.9, 0.9, 0.7], [["Punto", "Molde + suelo (g)", "Suelo húmedo (g)",
          "Recipiente", "M1* (g)", "M2* (g)", "M3* (g)", "w (%)", "ρh (g/cm³)", "ρd (g/cm³)", "γd (kN/m³)", "S (%)"]].concat(
          r.puntos.map((q) => [q.id, F(q.mt, 1), F(q.mh, 1), q.recipiente || "—", F(q.m1), F(q.m2), F(q.m3), F(q.w, 1),
            F(q.rhoH, 3), F(q.rhoD, 3), F(q.gammaD, 2), F(q.S, 1)])), { size: 6.8, sinEspacio: true });
        PDF.notaMasas(inf, "INV E-122-13");
        inf.parrafo("ρh = (masa molde + suelo − masa molde) / V (fórmula 142.4); ρd = ρh / (1 + w/100) (142.5); γd = 9.8066 · ρd " +
          `(142.6). Curva de compactación ajustada con un polinomio de grado ${r.grado || "—"}; curvas de saturación con γw = 9.789 kN/m³ (142.8).`,
          { size: 8 });
        inf.figura((g, w, h) => graficaXY(g, w, h, grafica(r)), 520, 330, 300);
        if (r.gammaCorr) {
          inf.seccion("Corrección por sobretamaños (INV E-143-13)", 90);
          inf.parrafo(`Cγd = 100 · γF · γw · GM / (γF · PFG + GM · PFE · γw) (fórmula 143.5), con γF = ${F(r.gammaMax, 2)} kN/m³, ` +
            `γw = 9.802 kN/m³, GM = ${F(r.gm, 2)}, PFG = ${F(r.pfg, 0)} % y PFE = ${F(r.pfe, 0)} %; Cw = (wF · PFE + wC · PFG) / 100 ` +
            `(fórmula 143.4) con wC = ${F(r.wc || 0, 1)} %.`, { size: 8 });
        }
      },
      resumen(d, r) {
        const f = [["Humedad óptima, w ópt (%)", F(r.wOpt, 1)], ["Peso unitario seco máximo, γd máx (kN/m³)", F(r.gammaMax, 2)],
          ["Densidad seca máxima, ρd máx (g/cm³)", F(r.rhoMax, 3)]];
        if (r.pfg !== null) f.push(["Fracción gruesa PFG / fracción de ensayo PFE (%)", `${F(r.pfg, 0)} / ${F(r.pfe, 0)}`]);
        if (r.gammaCorr) f.push(["γd máx corregido por sobretamaños, INV E-143 (kN/m³)", F(r.gammaCorr, 2)],
          ["w ópt corregida por sobretamaños (%)", F(r.wCorr, 1)]);
        return f;
      },
    },
    resumenCorto: (R) => (R.gammaMax === null ? "Sin datos" : `γd máx = ${F(R.gammaMax, 2)} kN/m³ · w ópt = ${F(R.wOpt, 1)} %`),
  };
})();
