// Consolidación unidimensional de suelos (carga y descarga): INV E-151-13.
"use strict";

(() => {
  const F = Calc.fmt, G = 9.81;
  const LABRADO = { giratoria: "Recortada con plataforma giratoria", zapata: "Recortada con zapata de corte", anillo: "Ensayada directamente del anillo del tomamuestras" };
  const T50 = 0.197, T90 = 0.848;
  const NUEVA_LECT = () => ["0", "0.1", "0.25", "0.5", "1", "2", "4", "8", "15", "30", "60", "120", "240", "480", "1440"].map((t) => ({ t }));
  const NUEVO_INC = () => ({ lect: NUEVA_LECT() });

  // Interpolación de la deformación en escala logarítmica del tiempo
  function dEnT(pts, t) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [t1, d1] = pts[i], [t2, d2] = pts[i + 1];
      if (t >= t1 && t <= t2) return t1 === t2 ? d1 : d1 + (Math.log10(t) - Math.log10(t1)) / (Math.log10(t2) - Math.log10(t1)) * (d2 - d1);
    }
    return null;
  }
  // Primer instante en que la curva alcanza la deformación d (interpolación logarítmica)
  function tEnD(pts, d) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [t1, d1] = pts[i], [t2, d2] = pts[i + 1];
      if ((d - d1) * (d - d2) <= 0 && d1 !== d2) return Math.pow(10, Math.log10(t1) + (d - d1) / (d2 - d1) * (Math.log10(t2) - Math.log10(t1)));
    }
    return null;
  }
  function recta(xs, ys) {
    const mx = Calc.promedio(xs), my = Calc.promedio(ys);
    const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    const m = sxx ? xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx : 0;
    return { m, b: my - m * mx };
  }

  // Procedimiento 1: deformación contra logaritmo del tiempo (numeral 11.5.1)
  function procLog(lect) {
    const pts = lect.filter((p) => p.t > 0).map((p) => [p.t, p.eps]);
    if (pts.length < 6) return null;
    const x = pts.map((p) => Math.log10(p[0])), y = pts.map((p) => p[1]);
    let im = 0, mmax = -Infinity;
    for (let i = 0; i < pts.length - 1; i++) { const m = (y[i + 1] - y[i]) / (x[i + 1] - x[i]); if (m > mmax) { mmax = m; im = i; } }
    const tang = { m: mmax, b: y[im] - mmax * x[im] };                                             // línea D
    const fin = recta(x.slice(-3), y.slice(-3));                                                   // línea C
    if (tang.m - fin.m <= 0) return null;
    const x100 = (fin.b - tang.b) / (tang.m - fin.m);
    const e100 = tang.m * x100 + tang.b, t100 = Math.pow(10, x100);
    if (!(t100 > pts[0][0] && t100 < pts[pts.length - 1][0])) return null;
    // 0 %: dos tiempos en relación 1:4 con incremento entre 1/4 y 1/2 del total (numeral 11.5.1.2)
    const eIni = lect.find((p) => p.t === 0) ? lect.find((p) => p.t === 0).eps : y[0];
    const total = y[y.length - 1] - eIni;
    let t1 = pts[0][0];
    for (const [t] of pts) {
      if (4 * t > pts[pts.length - 1][0]) break;
      const inc = dEnT(pts, 4 * t) - eIni;
      if (inc >= total / 4 && inc <= total / 2) { t1 = t; break; }
    }
    const e0 = dEnT(pts, t1) - (dEnT(pts, 4 * t1) - dEnT(pts, t1));
    const e50 = (e0 + e100) / 2;
    return { e0, e100, t100, e50, t50: tEnD(pts, e50), t1 };
  }
  // Procedimiento 2: deformación contra raíz cuadrada del tiempo (numeral 11.5.2)
  function procRaiz(lect) {
    const pts = lect.filter((p) => p.t >= 0).map((p) => [Math.sqrt(p.t), p.eps]);
    if (pts.length < 6) return null;
    const ini = pts.filter((p) => p[0] > 0).slice(0, 4);
    const l1 = recta(ini.map((p) => p[0]), ini.map((p) => p[1]));
    if (l1.m <= 0) return null;
    const e0 = l1.b, m2 = l1.m / 1.15;
    for (let i = 0; i < pts.length - 1; i++) {
      const f1 = pts[i][1] - (e0 + m2 * pts[i][0]), f2 = pts[i + 1][1] - (e0 + m2 * pts[i + 1][0]);
      if (pts[i][0] > 0 && f1 >= 0 && f2 < 0) {
        const s = pts[i][0] + f1 / (f1 - f2) * (pts[i + 1][0] - pts[i][0]);
        const e90 = e0 + m2 * s, t90 = s * s;
        const e100 = e0 + (e90 - e0) * 10 / 9, e50 = e0 + (e90 - e0) * 5 / 9;
        const tp = lect.filter((p) => p.t > 0).map((p) => [p.t, p.eps]);
        return { e0, e90, t90, e100, e50, t50: tEnD(tp, e50), t100: tEnD(tp, e100) };
      }
    }
    return null;
  }

  function calcular(E) {
    const c = E.co || {}, r = { avisos: [] };
    const n = (x) => Calc.num(x);
    r.D = n(c.diametro); r.H0 = n(c.altura); r.gs = n(c.gs);
    r.A = r.D ? Math.PI * (r.D / 10) ** 2 / 4 : null;                                  // cm²
    r.V0 = r.A && r.H0 ? r.A * r.H0 / 10 : null;                                       // cm³
    const ag = Calc.agua(c.tempAgua);
    r.rhoW = ag ? ag.rho : 0.99821;
    r.MT0 = n(c.mt0); r.MTf = n(c.mtf);
    r.wfp = Calc.contenidoAgua(c.wf1, c.wf2, c.wf3);
    r.wRecortes = Calc.contenidoAgua(c.wr1, c.wr2, c.wr3);
    r.Md = r.MTf !== null && r.wfp !== null ? r.MTf / (1 + r.wfp / 100) : null;       // 151.1
    r.w0 = r.Md && r.MT0 !== null ? (r.MT0 - r.Md) / r.Md * 100 : null;              // 151.2
    r.wf = r.Md && r.MTf !== null ? (r.MTf - r.Md) / r.Md * 100 : null;              // 151.3
    r.rhoD = r.Md && r.V0 ? r.Md / r.V0 : null;                                       // 151.4
    r.Vs = r.Md && r.gs ? r.Md / (r.gs * r.rhoW) : null;                              // 151.5
    r.Hs = r.Vs && r.A ? r.Vs / r.A * 10 : null;                                      // 151.6, en mm
    r.e0 = r.Hs ? (r.H0 - r.Hs) / r.Hs : null;                                       // 151.7
    r.S0 = r.Md && r.A && r.Hs ? (r.MT0 - r.Md) / (r.A * r.rhoW * (r.H0 - r.Hs) / 10) * 100 : null;   // 151.9
    if (!r.gs) r.avisos.push("Ingrese la gravedad específica de los sólidos (INV E-128) para calcular las relaciones de vacíos.");
    const fD = c.unidadDef === "div" ? n(c.kDef) : 1;
    const d0 = n(c.d0) !== null && fD ? n(c.d0) * fD : null;
    r.d0 = d0;
    if (d0 === null) r.avisos.push("Ingrese la lectura inicial del deformímetro, d0.");
    const relacion = n(c.brazo) || 1, Ma = n(c.ma) || 0, fP = c.unidadCarga === "kgf" ? G : 1;
    const drenajeDoble = c.drenaje !== "una";
    // Incrementos de carga
    r.inc = [];
    let sMax = -Infinity;
    (c.inc || []).forEach((t, k) => {
      const P = n(t.p);
      if (P === null) return;
      const q = { id: k + 1, P, dur: n(t.dur), da: (n(t.da) || 0) };
      q.sigma = r.A ? (P * fP * relacion + Ma * G) / r.A * 10 : null;                 // 151.16, kPa
      q.descarga = q.sigma !== null && q.sigma < sMax;                                 // rebote: no se interpreta cv
      if (q.sigma !== null) sMax = Math.max(sMax, q.sigma);
      q.lect = (t.lect || []).map((l) => ({ t: n(l.t), dL: n(l.d) })).filter((l) => l.t !== null && l.dL !== null)
        .map((l) => ({ t: l.t, d: l.dL * fD })).sort((a, b) => a.t - b.t);
      const dFin = n(t.dFinal) !== null ? n(t.dFinal) * fD : q.lect.length ? q.lect[q.lect.length - 1].d : null;
      q.dFin = dFin;
      if (dFin !== null && d0 !== null) {
        q.dH = dFin - d0 - q.da;                                                        // 151.11
        q.H = r.H0 - q.dH;                                                              // 151.12
        q.eps = q.dH / r.H0 * 100;                                                      // 151.14
        q.e = r.Hs ? (q.H - r.Hs) / r.Hs : null;                                        // 151.13
      }
      q.lect.forEach((l) => { l.eps = d0 !== null ? (l.d - d0 - q.da) / r.H0 * 100 : null; });
      // Interpretación tiempo-deformación (numeral 11.5)
      const lect = q.lect.filter((l) => l.eps !== null);
      q.p1 = !q.descarga && c.interp !== "2" && lect.length >= 6 ? procLog(lect) : null;
      q.p2 = !q.descarga && c.interp !== "1" && lect.length >= 6 ? procRaiz(lect) : null;
      const t50m = n(t.t50), t90m = n(t.t90);
      if (t50m) q.p1 = { ...(q.p1 || {}), t50: t50m, manual: true };
      if (t90m) q.p2 = { ...(q.p2 || {}), t90: t90m, manual: true };
      const altura = (eps) => (eps === undefined || eps === null ? (q.H || r.H0) : r.H0 * (1 - eps / 100));
      const HD = (eps) => (drenajeDoble ? altura(eps) / 2 : altura(eps)) / 10;                                 // cm
      if (q.p1 && q.p1.t50) q.cv1 = T50 * HD(q.p1.e50) ** 2 / (q.p1.t50 * 60);                                 // 151.17
      if (q.p2 && q.p2.t90) q.cv2 = T90 * HD(q.p2.e50) ** 2 / (q.p2.t90 * 60);
      if (!q.descarga && lect.length && !q.p1 && !q.p2 && c.metodo === "B")
        r.avisos.push(`Incremento ${q.id}: no fue posible interpretar automáticamente la curva tiempo-deformación; ingrese t50 o t90.`);
      r.inc.push(q);
    });
    if (r.inc.length && r.inc.every((q) => !q.lect.length)) r.avisos.push("No hay lecturas tiempo-deformación: el método A pide registrarlas al menos en dos incrementos (numeral 1.1.1).");
    // Estado final
    const ult = r.inc[r.inc.length - 1];
    r.Hf = ult && ult.H !== undefined ? ult.H : null;
    r.ef = r.Hf !== null && r.Hs ? (r.Hf - r.Hs) / r.Hs : null;                                                // 151.8
    r.Sf = r.Md && r.A && r.Hs && r.Hf !== null ? (r.MTf - r.Md) / (r.A * r.rhoW * (r.Hf - r.Hs) / 10) * 100 : null;  // 151.10
    r.Het = n(c.het);
    r.Hd = r.Hf !== null && r.Het !== null ? r.Hf - r.Het : null;                                             // 151.15
    // Curva de compresión: rama de carga (esfuerzos crecientes) y de descarga
    const conE = r.inc.filter((q) => q.sigma > 0 && q.e !== undefined && q.e !== null);
    let maxS = -Infinity;
    conE.forEach((q) => { q.carga = q.sigma >= maxS; if (q.carga) maxS = q.sigma; });
    const carga = conE.filter((q) => q.carga), descarga = conE.filter((q, i) => !q.carga);
    r.carga = carga; r.descarga = descarga;
    // Índices de compresión y recompresión (pendientes en escala logarítmica)
    r.Cc = r.Cr = null;
    if (carga.length >= 3) {
      let mx = 0;
      for (let i = 0; i < carga.length - 1; i++) {
        const s = -(carga[i + 1].e - carga[i].e) / (Math.log10(carga[i + 1].sigma) - Math.log10(carga[i].sigma));
        if (s > mx) { mx = s; r.iCc = i; }
      }
      r.Cc = mx;
    }
    if (descarga.length >= 1 && carga.length) {
      const a = carga[carga.length - 1], b = descarga[descarga.length - 1];
      r.Cr = (b.e - a.e) / (Math.log10(a.sigma) - Math.log10(b.sigma));
    }
    // Esfuerzo de preconsolidación por el método de Casagrande (numeral 11.6.3), en coordenadas del gráfico
    r.sigmaP = null;
    if (carga.length >= 4 && r.iCc !== undefined) {
      const X = carga.map((q) => Math.log10(q.sigma)), Y = carga.map((q) => q.e);
      const ex = (Math.max(...X) - Math.min(...X)) || 1, ey = (Math.max(...Y) - Math.min(...Y)) || 1;
      const u = X.map((x) => (x - Math.min(...X)) / ex), v = Y.map((y) => (y - Math.min(...Y)) / ey);
      // Punto de máxima curvatura (B): mayor cambio de dirección entre tramos, antes del tramo virgen
      let iB = 1, best = -Infinity;
      for (let i = 1; i < carga.length - 1 && i <= r.iCc; i++) {
        const a1 = Math.atan2(v[i] - v[i - 1], u[i] - u[i - 1]), a2 = Math.atan2(v[i + 1] - v[i], u[i + 1] - u[i]);
        const giro = Math.abs(a2 - a1);
        if (giro > best) { best = giro; iB = i; }
      }
      const mB = ((v[iB + 1] - v[iB - 1]) / (u[iB + 1] - u[iB - 1]));                 // tangente C (pendiente en coordenadas normalizadas)
      const ang = Math.atan(mB) / 2, mE = Math.tan(ang);                               // bisectriz E entre C y la horizontal D
      const i = r.iCc, mF = (v[i + 1] - v[i]) / (u[i + 1] - u[i]);                      // tangente F al tramo virgen
      if (mF !== mE) {
        const uG = (v[i] - mF * u[i] - (v[iB] - mE * u[iB])) / (mE - mF);
        const sG = Math.pow(10, Math.min(...X) + uG * ex);
        if (sG > carga[0].sigma && sG < carga[carga.length - 1].sigma) { r.sigmaP = sG; r.puntoB = carga[iB]; }
      }
    }
    r.sigmaPManual = n(c.sigmaP);
    r.sigmaPAdoptado = r.sigmaPManual || r.sigmaP;
    return r;
  }

  function grafCompresion(r) {
    const series = [{ pts: r.carga.map((q) => [q.sigma, q.e]), color: AZUL, marcador: "circulo", etiqueta: "Carga" }];
    if (r.descarga.length) series.push({ pts: [r.carga[r.carga.length - 1]].concat(r.descarga).map((q) => [q.sigma, q.e]),
      color: NARANJA, marcador: "circulo", dash: [4, 3], etiqueta: "Descarga" });
    const lv = r.sigmaPAdoptado ? [{ x: r.sigmaPAdoptado, texto: `σ'p = ${F(r.sigmaPAdoptado, 0)} kPa` }] : [];
    return { titulo: "Curva de compresión", xlabel: "Esfuerzo axial, σa (kPa, escala logarítmica)", ylabel: "Relación de vacíos, e",
      xlog: true, series, lineasV: lv, leyenda: "abajo-izq" };
  }
  function grafCv(r) {
    const pts = r.inc.filter((q) => q.cv1 || q.cv2).map((q, k, arr) => {
      const prev = r.inc[r.inc.indexOf(q) - 1];
      const s = prev && prev.sigma ? Math.sqrt(prev.sigma * q.sigma) : q.sigma;
      return [s, q.cv1 || q.cv2];
    });
    return { titulo: "Coeficiente de consolidación", xlabel: "Esfuerzo axial promedio del incremento (kPa, escala logarítmica)",
      ylabel: "cv (cm²/s)", xlog: true, ymin: 0, series: [{ pts, color: AZUL, marcador: "circulo", etiqueta: "cv" }], leyenda: "arriba-der" };
  }
  function grafTiempo(q, modo) {
    const lect = q.lect.filter((l) => l.eps !== null && (modo === "raiz" ? l.t >= 0 : l.t > 0));
    const series = [{ pts: lect.map((l) => [modo === "raiz" ? Math.sqrt(l.t) : l.t, l.eps]), color: AZUL, marcador: "circulo",
      etiqueta: `Incremento ${q.id}: σa = ${F(q.sigma, 0)} kPa` }];
    const p = modo === "raiz" ? q.p2 : q.p1;
    if (p && p.t50 && p.e50 !== undefined) series.push({ pts: [[modo === "raiz" ? Math.sqrt(p.t50) : p.t50, p.e50]], color: NARANJA,
      marcador: "rombo", linea: false, etiqueta: `t50 = ${F(p.t50, 2)} min` });
    if (modo === "raiz" && p && p.t90 && p.e90 !== undefined) series.push({ pts: [[Math.sqrt(p.t90), p.e90]], color: "#009E73",
      marcador: "rombo", linea: false, etiqueta: `t90 = ${F(p.t90, 2)} min` });
    return { titulo: modo === "raiz" ? "Deformación – raíz cuadrada del tiempo" : "Deformación – logaritmo del tiempo",
      xlabel: modo === "raiz" ? "Raíz cuadrada del tiempo (min^0.5)" : "Tiempo (min, escala logarítmica)", ylabel: "Deformación unitaria axial, ε (%)",
      xlog: modo !== "raiz", xmin: modo === "raiz" ? 0 : undefined, invertirY: true, series, leyenda: "abajo-izq" };
  }

  const nInc = (E) => ((E.co || {}).inc || []).length;
  ENSAYOS.consolidacion = {
    id: "consolidacion",
    nombre: "Consolidación unidimensional",
    descripcion: "Curva de compresión con carga y descarga, cv, Cc, Cr y esfuerzo de preconsolidación.",
    cuadro: "Consolidación",
    norma: "INV E-151-13",
    pie: "Consolidación unidimensional de suelos (INV E-151-13)",
    lineaNorma: "Consolidación unidimensional de suelos con etapas de carga y descarga (INV E-151-13) · INVIAS",
    archivo: "Consolidacion",
    equipos: [
      ["consolidometro", "Consolidómetro (anillo y piedras porosas)"],
      ["marco", "Marco de carga"],
      ["deformimetro", "Deformímetro"],
      ["balanza", "Balanza"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["cronometro", "Cronómetro"],
    ],
    nuevo() {
      const cargas = ["", "", "", "", "", "", "", ""];
      return { co: { metodo: "B", interp: "1", drenaje: "doble", labrado: "giratoria", condicion: "inundado", esfuerzoInundacion: "",
        aguaEnsayo: "Agua potable", gs: "", diametro: "", altura: "", mt0: "", mtf: "", het: "", d0: "", unidadDef: "mm", kDef: "",
        unidadCarga: "N", brazo: "1", ma: "", tempAgua: "", sigmaP: "", particulas: "", inc: cargas.map(NUEVO_INC) } };
    },
    preparar(E) { const c = E.co = E.co || {}; c.inc = c.inc || []; c.inc.forEach((i) => { if (!i.lect) i.lect = NUEVA_LECT(); }); },
    condicionesHTML: `
      <label>Método
        <select data-k="co.metodo"><option value="A">A – incrementos de 24 h</option><option value="B">B – lecturas en todos los incrementos</option></select></label>
      <label>Interpretación tiempo-deformación
        <select data-k="co.interp"><option value="1">Procedimiento 1 – logaritmo del tiempo</option><option value="2">Procedimiento 2 – raíz del tiempo</option><option value="ambos">Ambos</option></select></label>
      <label>Drenaje
        <select data-k="co.drenaje"><option value="doble">Por las dos caras</option><option value="una">Por una sola cara</option></select></label>
      <label>Preparación del espécimen
        <select data-k="co.labrado">${Object.entries(LABRADO).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label>Condición del ensayo
        <select data-k="co.condicion"><option value="inundado">Inundado</option><option value="natural">A humedad natural</option></select></label>
      <label>Esfuerzo al inundar (kPa)<input data-k="co.esfuerzoInundacion" inputmode="decimal"></label>
      <label>Agua de ensayo<input data-k="co.aguaEnsayo"></label>
      <label>Temperatura del agua (°C), para ρw<input data-k="co.tempAgua" inputmode="decimal"></label>
      <label>Gravedad específica, Gs (INV E-128)<input data-k="co.gs" inputmode="decimal"></label>
      <label>Unidad de la carga aplicada
        <select data-k="co.unidadCarga"><option value="N">N</option><option value="kgf">kgf (masa en el colgador)</option></select></label>
      <label>Relación del brazo de palanca<input data-k="co.brazo" inputmode="decimal"></label>
      <label>Masa del aparato sobre el espécimen, Ma (kg)<input data-k="co.ma" inputmode="decimal"></label>
      <label>Unidad del deformímetro
        <select data-k="co.unidadDef"><option value="mm">mm</option><option value="div">Divisiones</option></select></label>
      <label>Constante del deformímetro (mm/div)<input data-k="co.kDef" inputmode="decimal"></label>
      <label>σ'p adoptado por el ingeniero (kPa), opcional<input data-k="co.sigmaP" inputmode="decimal"></label>
      <label class="ancho">Partículas aisladas de gran tamaño halladas (tamaño), si las hubo<input data-k="co.particulas"></label>`,
    vistas: [
      { id: "v-co-esp", boton: "Espécimen", html: `
        <div class="tarjeta"><h2>Espécimen – INV E-151-13</h2><div class="rejilla">
          <label>Diámetro (mm)<input data-k="co.diametro" inputmode="decimal"></label>
          <label>Altura inicial H0 (mm)<input data-k="co.altura" inputmode="decimal"></label>
          <label>Masa total inicial MT0 (g)<input data-k="co.mt0" inputmode="decimal"></label>
          <label>Masa total final MTf (g)<input data-k="co.mtf" inputmode="decimal"></label>
          <label>Altura final medida Het (mm)<input data-k="co.het" inputmode="decimal"></label>
          <label>Lectura inicial del deformímetro d0<input data-k="co.d0" inputmode="decimal"></label>
          <label>Cuña final: M1 (g)<input data-k="co.wf1" inputmode="decimal"></label>
          <label>Cuña final: M2 (g)<input data-k="co.wf2" inputmode="decimal"></label>
          <label>Cuña final: M3 (g)<input data-k="co.wf3" inputmode="decimal"></label>
          <label>Recortes: M1 (g)<input data-k="co.wr1" inputmode="decimal"></label>
          <label>Recortes: M2 (g)<input data-k="co.wr2" inputmode="decimal"></label>
          <label>Recortes: M3 (g)<input data-k="co.wr3" inputmode="decimal"></label>
        </div><p class="ayuda" id="ayuda-co"></p></div>` },
      { id: "v-co-inc", boton: "Cargas", html: `
        <div class="tarjeta"><h2>Incrementos de carga y descarga</h2><p class="ayuda">Carga aplicada en el colgador o fuerza (según la unidad),
          corrección por deformación del aparato da (mm), duración (h) y lectura final del deformímetro (si la deja vacía se usa la última
          lectura de tiempo). Para descargar, ingrese cargas menores que la anterior.</p></div>
        <div data-lista="co.inc"></div>` },
      { id: "v-co-t", boton: "Tiempo", html: (E) => `<div class="tarjeta"><h2>Lecturas tiempo – deformación</h2><p class="ayuda">Por incremento:
          tiempo (min) y lectura del deformímetro. t50 o t90 escritos a mano reemplazan la interpretación automática.</p></div>` +
        ((E.co || {}).inc || []).map((x, k) => `<details class="tarjeta"><summary><b>Incremento ${k + 1}</b></summary>
          <div class="rejilla"><label>t50 manual (min)<input data-k="co.inc.${k}.t50" inputmode="decimal"></label>
          <label>t90 manual (min)<input data-k="co.inc.${k}.t90" inputmode="decimal"></label></div>
          <div data-lista="co.inc.${k}.lect"></div></details>`).join("") },
    ],
    listas: {
      "co.inc": {
        titulo: "Incremento",
        compacto: true,
        nuevo: () => NUEVO_INC(),
        campos: [{ k: "p", l: "Carga", num: true }, { k: "da", l: "da (mm)", num: true }, { k: "dur", l: "Duración (h)", num: true },
          { k: "dFinal", l: "Lectura final", num: true }],
        linea(R, i) {
          const q = R.inc.find((x) => x.id === i + 1);
          return !q ? "" : `σa = ${F(q.sigma, 0)} kPa · ε = ${F(q.eps, 2)} % · e = ${F(q.e, 3)}` +
            (q.cv1 || q.cv2 ? ` · cv = ${(q.cv1 || q.cv2).toExponential(2)} cm²/s` : "");
        },
      },
      "co.inc.*.lect": {
        titulo: "Lectura",
        compacto: true,
        campos: [{ k: "t", l: "Tiempo (min)", num: true }, { k: "d", l: "Lectura", num: true }],
      },
    },
    calcular,
    alActualizar(R) {
      const a = document.getElementById("ayuda-co");
      if (a) a.textContent = R.A ? `A = ${F(R.A, 2)} cm² · V0 = ${F(R.V0, 2)} cm³ · Md = ${F(R.Md, 2)} g · w0 = ${F(R.w0, 2)} % · ` +
        `ρd = ${F(R.rhoD, 3)} g/cm³ · e0 = ${F(R.e0, 3)} · S0 = ${F(R.S0, 1)} %` : "";
    },
    resultadosHTML(R) {
      return cifras([["e0", F(R.e0, 3)], ["Cc", F(R.Cc, 3)], ["σ'p (kPa)", F(R.sigmaPAdoptado, 0)]]) +
        `<div class="tarjeta"><div class="detalle">Cr = ${F(R.Cr, 3)} · w0 = ${F(R.w0, 2)} % · wf = ${F(R.wf, 2)} % · ef = ${F(R.ef, 3)} · ` +
        `Sf = ${F(R.Sf, 1)} %</div></div><div class="tarjeta"><div class="grafica">${svgXY(grafCompresion(R))}</div></div>` +
        (R.inc.some((q) => q.cv1 || q.cv2) ? `<div class="tarjeta"><div class="grafica">${svgXY(grafCv(R))}</div></div>` : "");
    },
    pdf: {
      condiciones: (d, r) => {
        const c = d.co || {};
        return [
          ["Método de ensayo / interpretación", `${c.metodo === "A" ? "A" : "B"} / ${c.interp === "2" ? "Procedimiento 2 (raíz del tiempo)" :
            c.interp === "ambos" ? "Procedimientos 1 y 2" : "Procedimiento 1 (logaritmo del tiempo)"}`],
          ["Preparación del espécimen", LABRADO[c.labrado] || "—"],
          ["Condición del ensayo", c.condicion === "natural" ? "A humedad natural" :
            `Inundado${Calc.num(c.esfuerzoInundacion) !== null ? ` a ${F(Calc.num(c.esfuerzoInundacion), 0)} kPa` : ""}, agua: ${(c.aguaEnsayo || "—").trim()}`],
          ["Drenaje", c.drenaje === "una" ? "Por una sola cara" : "Por las dos caras"],
          ["Gravedad específica, Gs / densidad del agua ρw (g/cm³)", `${F(r.gs, 3)} / ${F(r.rhoW, 4)}`],
          ["Partículas aisladas de gran tamaño", (c.particulas || "").trim() || "No se hallaron"],
        ];
      },
      cuerpo(inf, d, r) {
        inf.seccion("Propiedades del espécimen (numeral 11.2)", 170);
        inf.tabla([2.2, 1.2, 2.2, 1.2], [
          ["Diámetro (mm) / área (cm²)", `${F(r.D)} / ${F(r.A)}`, "Altura inicial H0 (mm) / volumen V0 (cm³)", `${F(r.H0)} / ${F(r.V0)}`],
          ["Masa total inicial MT0 / final MTf (g)", `${F(r.MT0)} / ${F(r.MTf)}`, "Contenido de agua de la cuña final (%)", F(r.wfp, 2)],
          ["Masa seca Md (g) (151.1)", F(r.Md), "Contenido de agua de los recortes (%)", F(r.wRecortes, 2)],
          ["Contenido de agua inicial w0 / final wf (%)", `${F(r.w0, 2)} / ${F(r.wf, 2)}`, "Densidad seca inicial ρd (g/cm³)", F(r.rhoD, 3)],
          ["Volumen de sólidos Vs (cm³) / altura de sólidos Hs (mm)", `${F(r.Vs)} / ${F(r.Hs, 3)}`, "Relación de vacíos inicial e0 / final ef", `${F(r.e0, 2)} / ${F(r.ef, 2)}`],
          ["Grado de saturación inicial S0 / final Sf (%)", `${F(r.S0, 1)} / ${F(r.Sf, 1)}`, "Diferencia final de altura Hd = Hf − Het (mm)", F(r.Hd, 3)],
        ], { nEnc: 0, size: 7.6, alinear: ["l", "c", "l", "c"] });
        inf.seccion("Incrementos de carga (Tabla 151-1)", 140);
        inf.tabla([0.6, 0.9, 0.9, 0.8, 0.9, 0.9, 0.8, 0.8, 0.9, 1.1], [["N°", "σa (kPa)", "Duración (h)", "Lectura final", "ΔH (mm)",
          "ε (%)", "e", "t50 (min)", "t90 (min)", "cv (cm²/s)"]].concat(r.inc.map((q) => [q.id, F(q.sigma, 0), F(q.dur, 1), F(q.dFin, 3),
          F(q.dH, 3), F(q.eps, 2), F(q.e, 3), q.p1 && q.p1.t50 ? F(q.p1.t50, 2) : "—", q.p2 && q.p2.t90 ? F(q.p2.t90, 2) : "—",
          q.cv1 || q.cv2 ? (q.cv1 || q.cv2).toExponential(2) : "—"])), { size: 7.3 });
        inf.parrafo("σa = (P + Ma·g) / A × 10 (fórmula 151.16); ΔH = d − d0 − da (151.11); e = (H − Hs) / Hs (151.13); ε = ΔH / H0 × 100 " +
          "(151.14); cv = T · HD50² / t (151.17) con T50 = 0.197 (procedimiento 1) o T90 = 0.848 (procedimiento 2) y HD50 = mitad de la " +
          "altura del espécimen para drenaje doble.", { size: 8 });
        inf.seccion("Curva de compresión y preconsolidación (numeral 11.6)", 330);
        inf.figura((g, w, h) => graficaXY(g, w, h, grafCompresion(r)), 520, 300, 280);
        inf.parrafo(`σ'p estimado por el método de Casagrande (numeral 11.6.3, construcción automática sobre la curva): ${F(r.sigmaP, 0)} kPa` +
          (r.sigmaPManual ? `; σ'p adoptado por el ingeniero: ${F(r.sigmaPManual, 0)} kPa` : "") +
          `. Cc = ${F(r.Cc, 3)} (tramo de mayor pendiente de la rama de carga)` + (r.Cr !== null ? `; Cr = ${F(r.Cr, 3)} (descarga)` : "") +
          ". Según el numeral 11.6.4, esta evaluación tiene carácter informativo.", { size: 8 });
        if (r.inc.some((q) => q.cv1 || q.cv2)) inf.figura((g, w, h) => graficaXY(g, w, h, grafCv(r)), 520, 260, 230);
        const conLect = r.inc.filter((q) => !q.descarga && q.lect.filter((l) => l.eps !== null).length >= 3);
        if (conLect.length) {
          inf.seccion("Curvas tiempo – deformación (numeral 11.5)", 260);
          const modo = (d.co || {}).interp === "2" ? "raiz" : "log";
          conLect.forEach((q) => {
            inf.figura((g, w, h) => graficaXY(g, w, h, grafTiempo(q, modo)), 520, 230, 190);
            if ((d.co || {}).interp === "ambos") inf.figura((g, w, h) => graficaXY(g, w, h, grafTiempo(q, "raiz")), 520, 230, 190);
          });
        }
      },
      resumen(d, r) {
        return [["Contenido de agua de los recortes (%)", F(r.wRecortes, 2)],
          ["Contenido de agua inicial / final del espécimen (%)", `${F(r.w0, 2)} / ${F(r.wf, 2)}`],
          ["Densidad seca inicial (g/cm³)", F(r.rhoD, 3)],
          ["Relación de vacíos inicial / final", `${F(r.e0, 2)} / ${F(r.ef, 2)}`],
          ["Grado de saturación inicial / final (%)", `${F(r.S0, 1)} / ${F(r.Sf, 1)}`],
          ["Diferencia final de altura (mm)", F(r.Hd, 3)],
          ["Esfuerzo de preconsolidación estimado, σ'p (kPa)", F(r.sigmaPAdoptado, 0) + (r.sigmaPManual ? " (adoptado)" : " (Casagrande)")],
          ["Índice de compresión, Cc / índice de recompresión, Cr", `${F(r.Cc, 3)} / ${F(r.Cr, 3)}`]];
      },
    },
    resumenCorto: (R) => (R.e0 === null ? `${R.inc.length} incrementos` : `e0 = ${F(R.e0, 2)} · Cc = ${F(R.Cc, 3)} · σ'p = ${F(R.sigmaPAdoptado, 0)} kPa`),
  };
})();
