// Ensayo de compresión triaxial sobre suelos cohesivos: no consolidado no drenado (UU) y consolidado no drenado (CU),
// INV E-153-13.
"use strict";

(() => {
  const F = Calc.fmt, G = 9.80665, RHO_W = 0.9982;
  const COLORES = ["#0072B2", "#D55E00", "#009E73", "#CC79A7", "#E69F00"];
  const CARGA = { kN: 1, N: 0.001, kgf: G / 1000 };
  const ESTRUCTURA = { inalterado: "Inalterado", reconstituido: "Reconstituido", compactado: "Compactado" };
  const NUEVO_ESP = () => ({ lect: Array.from({ length: 15 }, () => ({})) });
  const n2 = (x) => Number(x) || 3;

  function falla(v, criterio) {
    // v: lecturas ordenadas por ε (%), con dev (esfuerzo desviador corregido)
    if (!v.length) return null;
    if (criterio === "oblicuidad") {
      const ok = v.filter((p) => p.s3p > 0);
      if (ok.length) return { ...ok.reduce((m, p) => (p.s1p / p.s3p > m.s1p / m.s3p ? p : m), ok[0]), criterio: "oblicuidad" };
    }
    const tramo = v.filter((p) => p.eps <= 15 + 1e-9);
    if (!tramo.length) return null;
    const pico = tramo.reduce((m, p) => (p.dev > m.dev ? p : m), tramo[0]);
    const despues = v.find((p) => p.eps > 15), ultimo = tramo[tramo.length - 1];
    if (pico === ultimo && despues) {
      const f = (15 - ultimo.eps) / (despues.eps - ultimo.eps);
      const interp = (k) => (ultimo[k] === null || despues[k] === null ? null : ultimo[k] + f * (despues[k] - ultimo[k]));
      return { eps: 15, dev: interp("dev"), du: interp("du"), s3p: interp("s3p"), s1p: interp("s1p"), criterio: "15 %" };
    }
    return { ...pico, criterio: "máximo" };
  }

  function calcEsp(c, e, k, r) {
    const n = (x) => Calc.num(x), CU = r.tipo === "CU";
    const q = { id: k + 1, nombre: (e.nombre || "").trim() || `T-${k + 1}` };
    const ds = ["d1", "d2", "d3"].map((x) => n(e[x])).filter((x) => x !== null), hs = ["h1", "h2", "h3"].map((x) => n(e[x])).filter((x) => x !== null);
    q.D = Calc.promedio(ds); q.H0 = Calc.promedio(hs);
    q.A0 = q.D ? Math.PI * q.D * q.D / 4 : null;                                   // mm²
    q.V0 = q.A0 && q.H0 ? q.A0 * q.H0 / 1000 : null;                               // cm³
    q.HD = q.D && q.H0 ? q.H0 / q.D : null;
    if (q.D !== null && q.D < 33) r.avisos.push(`${q.nombre}: el diámetro (${F(q.D, 1)} mm) es menor que el mínimo de 33 mm (numeral 5.1).`);
    if (q.HD !== null && (q.HD < 2 || q.HD > 2.5)) r.avisos.push(`${q.nombre}: la relación altura/diámetro (${F(q.HD, 2)}) debe estar entre 2 y 2.5 (numeral 5.1).`);
    q.M = n(e.masa);
    q.w0 = Calc.contenidoAgua(e.w1, e.w2, e.w3);
    q.Md = q.M !== null && q.w0 !== null ? q.M / (1 + q.w0 / 100) : null;
    q.rhoD = q.Md && q.V0 ? q.Md / q.V0 : null;
    q.gammaD = q.rhoD ? q.rhoD * G : null;
    q.Vs = q.Md && r.gs ? q.Md / (r.gs * RHO_W) : null;                           // fórmula 153.13
    q.e0 = q.Vs && q.V0 ? (q.V0 - q.Vs) / q.Vs : null;
    q.S0 = q.e0 && q.Md && q.w0 !== null ? (q.Md * q.w0 / 100 / RHO_W) / (q.V0 - q.Vs) * 100 : null;
    q.camara = n(e.camara);
    q.contra = CU ? (n(e.contra) || 0) : 0;
    q.B = n(e.B);
    if (CU && q.B !== null && q.B < 0.95) r.avisos.push(`${q.nombre}: B = ${F(q.B, 2)} < 0.95; la saturación no se considera completa salvo que B permanezca constante (numeral 7.2.2).`);
    q.s3 = q.camara !== null ? q.camara - q.contra : null;                          // esfuerzo efectivo de consolidación (CU) / presión de cámara (UU)
    // Estado después de la consolidación (CU, numeral 9.3.2)
    q.Hc = q.H0; q.Ac = q.A0;
    if (CU) {
      q.dHs = n(e.dHs) || 0; q.dH0 = n(e.dH0) || 0; q.dVc = n(e.dVc);
      q.Hc = q.H0 !== null ? q.H0 - q.dH0 : null;                                 // 153.9
      q.wf = Calc.contenidoAgua(e.wf1, e.wf2, e.wf3);
      q.dVsat = q.V0 && q.H0 ? 3 * q.V0 * q.dHs / q.H0 : 0;                       // 153.11
      const AcA = q.V0 && q.Hc && q.dVc !== null ? (q.V0 - q.dVsat - q.dVc) / (q.Hc / 10) * 100 : null;      // 153.10 (mm²)
      const AcB = q.Md && q.wf !== null && q.Vs && q.Hc ? ((q.Md * q.wf / 100) / RHO_W + q.Vs) / (q.Hc / 10) * 100 : null;  // 153.12
      q.AcA = AcA; q.AcB = AcB;
      q.Ac = c.metodoArea === "B" ? AcB : c.metodoArea === "prom" && AcA && AcB ? (AcA + AcB) / 2 : AcA || AcB;
      if (!q.Ac) { q.Ac = q.A0; r.avisos.push(`${q.nombre}: faltan datos para el área después de la consolidación; se usa el área inicial.`); }
      q.Vc = q.Ac && q.Hc ? q.Ac * q.Hc / 1000 : null;
      q.rhoDc = q.Md && q.Vc ? q.Md / q.Vc : null;
      q.ec = q.Vs && q.Vc ? (q.Vc - q.Vs) / q.Vs : null;
      q.Sc = q.ec && q.wf !== null ? (q.Md * q.wf / 100 / RHO_W) / (q.Vc - q.Vs) * 100 : null;
      q.t50 = n(e.t50);
      q.velMax = q.t50 ? 4 / (10 * q.t50) : null;                                  // fórmula 153.3, %/min
    }
    q.vel = n(e.velocidad);
    if (!CU && q.vel !== null && (q.vel < 0.25 || q.vel > 1.2))
      r.avisos.push(`${q.nombre}: la velocidad de deformación (${F(q.vel, 2)} %/min) se aleja de 1 %/min (plásticos) o 0.3 %/min (frágiles), numeral 7.1.3.`);
    if (CU && q.vel && q.velMax && q.vel > q.velMax * 1.0001)
      r.avisos.push(`${q.nombre}: la velocidad de deformación supera 4 % / (10 t50) = ${F(q.velMax, 3)} %/min (fórmula 153.3).`);
    // Lecturas de corte
    const fC = c.unidadCarga === "div" ? (n(c.kAnillo) || 0) / 1000 : CARGA[c.unidadCarga] || 1;
    const fD = c.unidadDef === "div" ? n(c.kDef) : 1;
    const Em = n(c.em), tm = n(c.tm), Kfp = n(c.kfp), Pfp = n(c.pfp);
    q.lect = [];
    (e.lect || []).forEach((t, i) => {
      const dL = n(t.def), pL = n(t.carga);
      if (dL === null && pL === null) return;
      const p = { id: i + 1, defL: dL, cargaL: pL, uL: n(t.u) };
      p.dH = dL !== null && fD ? dL * fD : null;
      p.P = pL !== null && fC ? pL * fC : null;                                    // kN
      p.eps = p.dH !== null && q.Hc ? p.dH / q.Hc * 100 : null;                    // 153.4 / 153.14
      p.A = p.eps !== null && q.Ac ? q.Ac / (1 - p.eps / 100) : null;              // 153.5 / 153.15
      p.devM = p.P !== null && p.A ? p.P * 1e6 / p.A : null;                       // 153.6 / 153.16, kPa
      p.cMem = c.corrMembrana && Em && tm && p.eps !== null && q.Ac ? 4 * Em * tm * (p.eps / 100) / Math.sqrt(4 * q.Ac / Math.PI) : 0;   // 153.7 / 153.19
      p.cFp = CU && c.corrPapel && Kfp && Pfp && q.Ac && p.eps !== null
        ? (p.eps > 2 ? Kfp * Pfp / (q.Ac / 1e6) : 50 * (p.eps / 100) * Kfp * Pfp / (q.Ac / 1e6)) : 0;        // 153.17 / 153.18
      p.dev = p.devM !== null ? p.devM - p.cMem - p.cFp : null;                    // 153.21
      p.du = CU && p.uL !== null ? p.uL - q.contra - (q.u0 || 0) : null;
      p.s3p = CU && q.s3 !== null && p.du !== null ? q.s3 - p.du : null;           // 153.22
      p.s1p = p.s3p !== null && p.dev !== null ? p.dev + p.s3p : null;
      p.pp = p.s3p !== null && p.dev !== null ? (p.dev + 2 * p.s3p) / 2 : null;    // 153.23
      p.q = p.dev !== null ? p.dev / 2 : null;                                     // 153.24
      q.lect.push(p);
    });
    const v = q.lect.filter((p) => p.eps !== null && p.dev !== null).sort((a, b) => a.eps - b.eps);
    q.f = falla(v, CU ? c.criterio : "maximo");
    if (q.f) {
      q.s3f = q.s3; q.s1f = q.f.dev + q.s3;                                          // 153.25
      if (CU && q.f.du !== null && q.f.du !== undefined) { q.s3pf = q.s3 - q.f.du; q.s1pf = q.f.dev + q.s3pf; }   // 153.26, 153.27
      const ult = v[v.length - 1], picoDev = Math.max(...v.map((p) => p.dev));
      if (ult.eps < 15 && ult.dev > 0.8 * picoDev) r.avisos.push(`${q.nombre}: la carga se detuvo a ${F(ult.eps, 1)} %; la norma pide continuar ` +
        "hasta el 15 % de deformación o hasta que el esfuerzo desviador caiga 20 % después del pico (numeral 7.1.3).");
    }
    return q;
  }

  // Envolvente por regresión lineal en el diagrama p-q en la falla: q = a + p tan α → φ = asen(tan α), c = a / cos φ
  function envolvente(pares) {
    if (pares.length < 2) return null;
    const x = pares.map((p) => p[0]), y = pares.map((p) => p[1]), mx = Calc.promedio(x), my = Calc.promedio(y);
    const sxx = x.reduce((s, xi) => s + (xi - mx) ** 2, 0);
    if (!sxx) return null;
    const m = x.reduce((s, xi, i) => s + (xi - mx) * (y[i] - my), 0) / sxx, a = my - m * mx;
    if (Math.abs(m) >= 1) return null;
    const phi = Math.asin(m), cc = a / Math.cos(phi);
    return { phi: phi * 180 / Math.PI, c: cc, m: Math.tan(phi) };
  }

  function calcular(E) {
    const c = E.tx || {}, r = { avisos: [], tipo: c.tipo === "CU" ? "CU" : "UU", gs: Calc.num(c.gs) };
    r.esp = (c.esp || []).slice(0, n2(c.n)).map((e, k) => calcEsp(c, e || {}, k, r));
    if (!r.gs) r.avisos.push("Ingrese la gravedad específica (INV E-128) para calcular la relación de vacíos y la saturación (nota 35).");
    const conF = r.esp.filter((q) => q.f && q.s3 !== null);
    r.tot = envolvente(conF.map((q) => [(q.s1f + q.s3f) / 2, (q.s1f - q.s3f) / 2]));
    r.efe = r.tipo === "CU" ? envolvente(conF.filter((q) => q.s3pf !== undefined).map((q) => [(q.s1pf + q.s3pf) / 2, (q.s1pf - q.s3pf) / 2])) : null;
    r.su = r.tipo === "UU" && conF.length ? Calc.promedio(conF.map((q) => q.f.dev / 2)) : null;
    return r;
  }

  function grafDev(r) {
    return { titulo: "Esfuerzo desviador – deformación unitaria axial", xlabel: "Deformación unitaria axial, ε (%)",
      ylabel: "Esfuerzo desviador, σ1 − σ3 (kPa)", xmin: 0, ymin: 0, leyenda: "abajo-der",
      series: r.esp.map((q, k) => ({ pts: q.lect.filter((p) => p.eps !== null && p.dev !== null).map((p) => [p.eps, p.dev]), color: COLORES[k],
        marcador: "circulo", etiqueta: `${q.nombre}: σ3 = ${F(q.s3, 0)} kPa` })) };
  }
  function grafU(r) {
    return { titulo: "Presión de poros inducida – deformación unitaria axial", xlabel: "Deformación unitaria axial, ε (%)",
      ylabel: "Presión de poros inducida, Δu (kPa)", xmin: 0, leyenda: "abajo-der",
      series: r.esp.map((q, k) => ({ pts: q.lect.filter((p) => p.eps !== null && p.du !== null).map((p) => [p.eps, p.du]), color: COLORES[k],
        marcador: "circulo", etiqueta: q.nombre })) };
  }
  function grafPQ(r) {
    const pts = r.esp.flatMap((q) => q.lect.filter((p) => p.pp !== null).map((p) => [p.pp, p.q]));
    const lim = Math.max(10, ...pts.flat()) * 1.1;
    const series = r.esp.map((q, k) => ({ pts: q.lect.filter((p) => p.pp !== null).map((p) => [p.pp, p.q]), color: COLORES[k], ancho: 1.3,
      etiqueta: q.nombre }));
    if (r.efe) series.push({ pts: [[0, r.efe.c * Math.cos(r.efe.phi * Math.PI / 180)], [lim, r.efe.c * Math.cos(r.efe.phi * Math.PI / 180) +
      lim * Math.sin(r.efe.phi * Math.PI / 180)]], color: "#555555", dash: [4, 3], etiqueta: `Envolvente: c' = ${F(r.efe.c, 1)} kPa, φ' = ${F(r.efe.phi, 1)}°` });
    return { titulo: "Diagrama p' – q", xlabel: "p' (kPa)", ylabel: "q (kPa)", xmin: 0, xmax: lim, ymin: 0, ymax: lim * 0.533,
      series, leyenda: "arriba-izq" };
  }
  function grafMohr(r, efectivos) {
    const conF = r.esp.filter((q) => q.f && (efectivos ? q.s3pf !== undefined : q.s3 !== null));
    const lim = Math.max(10, ...conF.map((q) => (efectivos ? q.s1pf : q.s1f))) * 1.1;
    const series = conF.map((q) => {
      const s1 = efectivos ? q.s1pf : q.s1f, s3 = efectivos ? q.s3pf : q.s3f, cx = (s1 + s3) / 2, rr = (s1 - s3) / 2;
      return { pts: Array.from({ length: 61 }, (_, i) => [cx + rr * Math.cos(Math.PI * i / 60), rr * Math.sin(Math.PI * i / 60)]),
        color: COLORES[q.id - 1], ancho: 1.3, etiqueta: `${q.nombre}: σ3${efectivos ? "'" : ""} = ${F(s3, 0)}, σ1${efectivos ? "'" : ""} = ${F(s1, 0)} kPa` };
    });
    const env = efectivos ? r.efe : r.tot;
    if (env) series.push({ pts: [[0, env.c], [lim, env.c + lim * env.m]], color: "#555555", dash: [4, 3],
      etiqueta: `c${efectivos ? "'" : ""} = ${F(env.c, 1)} kPa · φ${efectivos ? "'" : ""} = ${F(env.phi, 1)}°` });
    return { titulo: `Círculos de Mohr en la falla – esfuerzos ${efectivos ? "efectivos" : "totales"}`, xlabel: `Esfuerzo normal${efectivos ? " efectivo" : ""} (kPa)`,
      ylabel: "Esfuerzo cortante (kPa)", xmin: 0, xmax: lim, ymin: 0, ymax: lim * 0.533, series, leyenda: "arriba-izq" };
  }

  ENSAYOS.triaxial = {
    id: "triaxial",
    nombre: "Compresión triaxial (UU / CU)",
    descripcion: "Triaxial no consolidado no drenado (UU) o consolidado no drenado (CU) sobre suelos cohesivos.",
    cuadro: "Compresión triaxial",
    norma: "INV E-153-13",
    pie: "Ensayo de compresión triaxial sobre suelos cohesivos (INV E-153-13)",
    lineaNorma: "Ensayo de compresión triaxial sobre suelos cohesivos (INV E-153-13) · INVIAS",
    archivo: "Triaxial",
    equipos: [
      ["prensa", "Prensa de carga axial"],
      ["camara", "Cámara triaxial"],
      ["celda", "Anillo o celda de carga"],
      ["deformimetro", "Deformímetro"],
      ["presion", "Sistema de presión de cámara y contrapresión"],
      ["transductor", "Transductor de presión de poros"],
      ["balanza", "Balanza"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
    ],
    nuevo() {
      return { tx: { tipo: "UU", n: "3", estructura: "inalterado", gs: "", unidadCarga: "kN", kAnillo: "", unidadDef: "mm", kDef: "",
        criterio: "maximo", metodoArea: "A", saturacion: "Método húmedo", corrMembrana: false, em: "1400", tm: "0.25", corrPapel: false,
        kfp: "0.00019", pfp: "", esp: [NUEVO_ESP(), NUEVO_ESP(), NUEVO_ESP()] } };
    },
    preparar(E) { const c = E.tx = E.tx || {}; c.esp = c.esp || []; while (c.esp.length < n2(c.n)) c.esp.push(NUEVO_ESP()); },
    condicionesHTML: `
      <label>Tipo de ensayo
        <select data-k="tx.tipo" data-relistar><option value="UU">UU – no consolidado no drenado</option><option value="CU">CU – consolidado no drenado</option></select></label>
      <label>Número de especímenes
        <select data-k="tx.n" data-relistar><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
      <label>Tipo de muestra
        <select data-k="tx.estructura">${Object.entries(ESTRUCTURA).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label>Gravedad específica, Gs (INV E-128)<input data-k="tx.gs" inputmode="decimal"></label>
      <label>Unidad de la carga axial
        <select data-k="tx.unidadCarga"><option value="kN">kN</option><option value="N">N</option><option value="kgf">kgf</option><option value="div">Divisiones del anillo</option></select></label>
      <label>Constante del anillo (N/div)<input data-k="tx.kAnillo" inputmode="decimal"></label>
      <label>Unidad de la deformación
        <select data-k="tx.unidadDef"><option value="mm">mm</option><option value="div">Divisiones del deformímetro</option></select></label>
      <label>Constante del deformímetro (mm/div)<input data-k="tx.kDef" inputmode="decimal"></label>
      <label>Criterio de falla (CU)
        <select data-k="tx.criterio"><option value="maximo">Esfuerzo desviador máximo o al 15 %</option><option value="oblicuidad">Oblicuidad máxima σ1'/σ3'</option></select></label>
      <label>Área después de la consolidación (CU)
        <select data-k="tx.metodoArea"><option value="A">Método A – bureta</option><option value="B">Método B – humedad final</option><option value="prom">Promedio de A y B</option></select></label>
      <label>Método de saturación (CU)<input data-k="tx.saturacion"></label>
      <label class="check ancho"><input type="checkbox" data-k="tx.corrMembrana"> Corregir por la membrana (153.7 / 153.19)</label>
      <label>Módulo de la membrana Em (kPa)<input data-k="tx.em" inputmode="decimal"></label>
      <label>Espesor de la membrana tm (mm)<input data-k="tx.tm" inputmode="decimal"></label>
      <label class="check ancho"><input type="checkbox" data-k="tx.corrPapel"> Corregir por las tiras de papel filtro (CU, 153.17 / 153.18)</label>
      <label>Kfp (kN/mm)<input data-k="tx.kfp" inputmode="decimal"></label>
      <label>Perímetro cubierto por el papel Pfp (mm)<input data-k="tx.pfp" inputmode="decimal"></label>`,
    vistas: [
      { id: "v-tx-esp", boton: "Especímenes", html: (E) => {
        const c = E.tx || {}, CU = c.tipo === "CU";
        return `<div class="tarjeta"><h2>Especímenes – INV E-153-13</h2><p class="ayuda">Diámetro mínimo 33 mm, relación altura/diámetro entre
          2 y 2.5 (numeral 5.1). ${CU ? "σ3 es la presión de cámara; el esfuerzo efectivo de consolidación es la presión de cámara menos la " +
          "contrapresión." : "σ3 es la presión de cámara."}</p></div>` +
          Array.from({ length: n2(c.n) }, (_, k) => `<div class="tarjeta"><h2>Espécimen ${k + 1}</h2><div class="rejilla">
            <label>Identificación<input data-k="tx.esp.${k}.nombre"></label>
            <label>Presión de cámara σ3 (kPa)<input data-k="tx.esp.${k}.camara" inputmode="decimal"></label>
            ${["1", "2", "3"].map((i) => `<label>Diámetro ${i} (mm)<input data-k="tx.esp.${k}.d${i}" inputmode="decimal"></label>
              <label>Altura ${i} (mm)<input data-k="tx.esp.${k}.h${i}" inputmode="decimal"></label>`).join("")}
            <label>Masa inicial (g)<input data-k="tx.esp.${k}.masa" inputmode="decimal"></label>
            <label>Velocidad de deformación (%/min)<input data-k="tx.esp.${k}.velocidad" inputmode="decimal"></label>
            <label>w inicial: M1 (g)<input data-k="tx.esp.${k}.w1" inputmode="decimal"></label>
            <label>w inicial: M2 (g)<input data-k="tx.esp.${k}.w2" inputmode="decimal"></label>
            <label>w inicial: M3 (g)<input data-k="tx.esp.${k}.w3" inputmode="decimal"></label>
            ${CU ? `<label>Contrapresión (kPa)<input data-k="tx.esp.${k}.contra" inputmode="decimal"></label>
            <label>Parámetro B al final de la saturación<input data-k="tx.esp.${k}.B" inputmode="decimal"></label>
            <label>Cambio de altura en la saturación ΔHs (mm)<input data-k="tx.esp.${k}.dHs" inputmode="decimal"></label>
            <label>Cambio de altura en la consolidación ΔH0 (mm)<input data-k="tx.esp.${k}.dH0" inputmode="decimal"></label>
            <label>Cambio de volumen en la consolidación ΔVc (cm³)<input data-k="tx.esp.${k}.dVc" inputmode="decimal"></label>
            <label>t50 de la consolidación (min)<input data-k="tx.esp.${k}.t50" inputmode="decimal"></label>
            <label>w final: M1 (g)<input data-k="tx.esp.${k}.wf1" inputmode="decimal"></label>
            <label>w final: M2 (g)<input data-k="tx.esp.${k}.wf2" inputmode="decimal"></label>
            <label>w final: M3 (g)<input data-k="tx.esp.${k}.wf3" inputmode="decimal"></label>` : ""}
            <label class="ancho">Tipo y ángulo de la superficie de falla<input data-k="tx.esp.${k}.superficie"></label>
          </div><p class="ayuda" id="ayuda-tx-${k}"></p></div>`).join("");
      } },
      { id: "v-tx-lect", boton: "Lecturas", html: (E) => {
        const c = E.tx || {};
        return `<div class="tarjeta"><h2>Lecturas de carga</h2><p class="ayuda">Deformación axial y carga${c.tipo === "CU" ? " y presión de poros " +
          "total (kPa)" : ""}. Se continúa hasta el 15 % de deformación o hasta que el esfuerzo desviador caiga 20 % después del pico (numeral 7.1.3).</p></div>` +
          Array.from({ length: n2(c.n) }, (_, k) => `<details class="tarjeta" ${k === 0 ? "open" : ""}><summary><b>Espécimen ${k + 1}</b></summary>
            <div data-lista="tx.esp.${k}.lect"></div></details>`).join("") + `<div class="tarjeta"><div id="g-tx-mini" class="grafica"></div></div>`;
      } },
    ],
    listas: {
      "tx.esp.*.lect": {
        titulo: "Lectura",
        compacto: true,
        campos: (E) => [{ k: "def", l: "Deformación", num: true }, { k: "carga", l: "Carga", num: true }]
          .concat((E.tx || {}).tipo === "CU" ? [{ k: "u", l: "Presión de poros (kPa)", num: true }] : []),
        linea(R, i, ruta) {
          const q = R.esp[Number(ruta.split(".")[2])], p = q && q.lect.find((x) => x.id === i + 1);
          return !p || p.dev === null ? "" : `ε = ${F(p.eps, 2)} % · σ1 − σ3 = ${F(p.dev, 1)} kPa` + (p.du !== null ? ` · Δu = ${F(p.du, 1)} kPa` : "");
        },
      },
    },
    calcular,
    alActualizar(R) {
      R.esp.forEach((q, k) => {
        const a = document.getElementById(`ayuda-tx-${k}`);
        if (a) a.textContent = q.D ? `D = ${F(q.D, 2)} mm · H = ${F(q.H0, 2)} mm · H/D = ${F(q.HD, 2)} · w0 = ${F(q.w0, 1)} % · ` +
          `ρd = ${F(q.rhoD, 3)} g/cm³ · e0 = ${F(q.e0, 3)} · S0 = ${F(q.S0, 1)} %` + (R.tipo === "CU" ? ` · Ac = ${F(q.Ac, 0)} mm²` : "") : "";
      });
      const g = document.getElementById("g-tx-mini");
      if (g) g.innerHTML = svgXY(grafDev(R));
    },
    resultadosHTML(R) {
      const cif = R.tipo === "UU" ? [["su promedio (kPa)", F(R.su, 1)], ["c (kPa)", F(R.tot && R.tot.c, 1)], ["φ (°)", F(R.tot && R.tot.phi, 1)]]
        : [["c' (kPa)", F(R.efe && R.efe.c, 1)], ["φ' (°)", F(R.efe && R.efe.phi, 1)], ["φ total (°)", F(R.tot && R.tot.phi, 1)]];
      return cifras(cif) + `<div class="tarjeta"><ul class="lista-simple">${R.esp.map((q) => `<li>${esc(q.nombre)}: σ3 = ${F(q.s3, 0)} kPa → ` +
        `<b>(σ1 − σ3)f = ${F(q.f && q.f.dev, 1)} kPa</b> a ε = ${F(q.f && q.f.eps, 1)} %</li>`).join("")}</ul></div>` +
        `<div class="tarjeta"><div class="grafica">${svgXY(grafDev(R))}</div></div>` +
        (R.tipo === "CU" ? `<div class="tarjeta"><div class="grafica">${svgXY(grafPQ(R))}</div></div>` : "") +
        `<div class="tarjeta"><div class="grafica">${svgXY(grafMohr(R, R.tipo === "CU"))}</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const c = d.tx || {};
        const f = [["Tipo de ensayo", r.tipo === "CU" ? "Consolidado no drenado (CU)" : "No consolidado no drenado (UU)"],
          ["Tipo de muestra", ESTRUCTURA[c.estructura] || "—"],
          ["Gravedad específica de sólidos, Gs", F(r.gs, 3)],
          ["Criterio de falla", r.tipo === "CU" && c.criterio === "oblicuidad" ? "Oblicuidad máxima σ1'/σ3'" :
            "Esfuerzo desviador máximo o esfuerzo desviador al 15 % de deformación, lo que ocurra primero (numeral 2.1.1)"],
          ["Correcciones aplicadas", [c.corrMembrana ? `membrana (Em = ${c.em} kPa, tm = ${c.tm} mm)` : "",
            r.tipo === "CU" && c.corrPapel ? `papel filtro (Kfp = ${c.kfp} kN/mm, Pfp = ${c.pfp} mm)` : ""].filter(Boolean).join("; ") || "Ninguna"]];
        if (r.tipo === "CU") f.push(["Método de saturación / área después de la consolidación", `${(c.saturacion || "—").trim()} / ` +
          `${c.metodoArea === "B" ? "Método B (humedad final)" : c.metodoArea === "prom" ? "Promedio de los métodos A y B" : "Método A (bureta)"}`]);
        return f;
      },
      cuerpo(inf, d, r) {
        const CU = r.tipo === "CU";
        const filas = [
          ["Diámetro / altura iniciales (mm) / relación H/D", (q) => `${F(q.D, 2)} / ${F(q.H0, 2)} / ${F(q.HD, 2)}`],
          ["Masa inicial (g) / contenido de agua inicial (%)", (q) => `${F(q.M)} / ${F(q.w0, 1)}`],
          ["Densidad seca (g/cm³) / peso unitario seco (kN/m³)", (q) => `${F(q.rhoD, 3)} / ${F(q.gammaD, 2)}`],
          ["Relación de vacíos inicial / saturación inicial (%)", (q) => `${F(q.e0, 3)} / ${F(q.S0, 1)}`],
          [CU ? "Presión de cámara / contrapresión (kPa)" : "Presión de cámara σ3 (kPa)", (q) => (CU ? `${F(q.camara, 0)} / ${F(q.contra, 0)}` : F(q.camara, 0))],
        ];
        if (CU) filas.push(["Parámetro B / esfuerzo efectivo de consolidación (kPa)", (q) => `${F(q.B, 2)} / ${F(q.s3, 0)}`],
          ["t50 (min) / velocidad máxima 4 %/(10 t50) (%/min)", (q) => `${F(q.t50, 1)} / ${F(q.velMax, 3)}`],
          ["Altura Hc (mm) / área Ac (mm²) después de consolidar", (q) => `${F(q.Hc, 2)} / ${F(q.Ac, 0)}`],
          ["Después de consolidar: ρd (g/cm³) / e / w (%) / S (%)", (q) => `${F(q.rhoDc, 3)} / ${F(q.ec, 3)} / ${F(q.wf, 1)} / ${F(q.Sc, 1)}`]);
        filas.push(["Velocidad de deformación (%/min)", (q) => F(q.vel, 2)],
          ["Superficie de falla", (q) => ((d.tx.esp[q.id - 1] || {}).superficie || "—")]);
        inf.seccion("Especímenes", 170);
        inf.tabla([2].concat(r.esp.map(() => 1)), [["Parámetro"].concat(r.esp.map((q) => q.nombre))].concat(
          filas.map(([t, f]) => [t].concat(r.esp.map(f)))), { size: 7.3 });
        r.esp.forEach((q) => {
          inf.seccion(`Lecturas – ${q.nombre} (σ3 = ${F(q.s3, 0)} kPa)`, 130);
          const enc = ["ΔH (mm)", "Carga P (kN)", "ε (%)", "A (mm²)", "P/A (kPa)", "Correcciones (kPa)", "σ1 − σ3 (kPa)"].concat(CU ? ["Δu (kPa)", "σ3' (kPa)", "p' (kPa)", "q (kPa)"] : []);
          inf.tabla(enc.map(() => 1), [enc].concat(q.lect.map((p) => [F(p.dH, 3), F(p.P, 4), F(p.eps, 2), F(p.A, 0), F(p.devM, 1),
            F((p.cMem || 0) + (p.cFp || 0), 1), F(p.dev, 1)].concat(CU ? [F(p.du, 1), F(p.s3p, 1), F(p.pp, 1), F(p.q, 1)] : []))), { size: CU ? 6.6 : 7.3 });
        });
        inf.parrafo((CU ? "ε1 = ΔH / Hc (153.14); A = Ac / (1 − ε1) (153.15); σ1 − σ3 = P/A menos correcciones (153.21); σ3' = σ3 − Δu (153.22); " +
          "p' = (σ1 − σ3 + 2σ3') / 2 (153.23); q = (σ1 − σ3) / 2 (153.24)." : "ε = ΔH / H0 (153.4); A = A0 / (1 − ε) (153.5); σ1 − σ3 = P/A (153.6).") +
          " Esfuerzos en kPa.", { size: 8 });
        inf.seccion("Gráficas", 320);
        inf.figura((g, w, h) => graficaXY(g, w, h, grafDev(r)), 520, 290, 260);
        if (CU) { inf.figura((g, w, h) => graficaXY(g, w, h, grafU(r)), 520, 260, 230); inf.figura((g, w, h) => graficaXY(g, w, h, grafPQ(r)), 520, 300, 270); }
        inf.figura((g, w, h) => graficaXY(g, w, h, grafMohr(r, false)), 520, 300, 270);
        if (CU) inf.figura((g, w, h) => graficaXY(g, w, h, grafMohr(r, true)), 520, 300, 270);
      },
      resumen(d, r) {
        const CU = r.tipo === "CU";
        const f = r.esp.map((q) => [`${q.nombre}: (σ1 − σ3)f (kPa) a εf (%) — criterio`, `${F(q.f && q.f.dev, 1)} a ${F(q.f && q.f.eps, 1)} — ${(q.f && q.f.criterio) || "—"}`]);
        r.esp.forEach((q) => f.push([`${q.nombre}: σ1f / σ3f totales (kPa)${CU ? " · σ'1f / σ'3f efectivos" : ""}`,
          `${F(q.s1f, 1)} / ${F(q.s3f, 1)}${CU ? ` · ${F(q.s1pf, 1)} / ${F(q.s3pf, 1)}` : ""}`]));
        if (!CU) f.push(["Resistencia al corte no drenada promedio, su = (σ1 − σ3)f / 2 (kPa)", F(r.su, 1)]);
        if (r.tot) f.push(["Envolvente en esfuerzos totales: c (kPa) / φ (°)", `${F(r.tot.c, 1)} / ${F(r.tot.phi, 1)}`]);
        if (r.efe) f.push(["Envolvente en esfuerzos efectivos: c' (kPa) / φ' (°)", `${F(r.efe.c, 1)} / ${F(r.efe.phi, 1)}`]);
        return f;
      },
    },
    resumenCorto: (R) => (R.tipo === "UU" ? `UU · su = ${F(R.su, 1)} kPa` : `CU · c' = ${F(R.efe && R.efe.c, 1)} kPa · φ' = ${F(R.efe && R.efe.phi, 1)}°`),
  };
})();
