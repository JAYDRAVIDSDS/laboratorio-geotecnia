// Ensayo de corte directo en condición consolidada drenada (CD): INV E-154-13.
"use strict";

(() => {
  const F = Calc.fmt, G = 9.80665;
  const COLORES = ["#0072B2", "#D55E00", "#009E73", "#CC79A7", "#E69F00"];
  const CARGA = { kN: 1, N: 0.001, kgf: G / 1000 };
  const ESTRUCTURA = { inalterado: "Inalterado", remoldeado: "Remoldeado", compactado: "Compactado", reconstituido: "Reconstituido" };
  // Tiempo mínimo hasta la falla por defecto según la clasificación USCS (numeral 8.10.3)
  const TF_DEFECTO = { a: ["SW, SP", 10], b: ["SW-SM, SP-SM, SM", 60], c: ["SC, ML, CL, SP-SC", 200], d: ["MH, CH", 1440] };
  const NUEVO_ESP = () => ({ nombre: "", lect: Array.from({ length: 15 }, () => ({})) });

  function calcEspecimen(c, e, k, r) {
    const n = (x) => Calc.num(x);
    const fC = c.unidadCarga === "div" ? (n(c.kAnillo) || 0) / 1000 : CARGA[c.unidadCarga] || 1;
    const fH = c.unidadDesp === "div" ? n(c.kH) : 1, fV = c.unidadDesp === "div" ? n(c.kV) : 1;
    const q = { id: k + 1, nombre: (e.nombre || "").trim() || `E-${k + 1}`, D: n(e.lado), H0: n(e.espesor), Fn: n(e.fn) };
    q.A = q.D ? (c.forma === "cuadrada" ? q.D * q.D : Math.PI * q.D * q.D / 4) : null;            // mm²
    q.sigma = q.Fn !== null && q.A ? q.Fn * 1e6 / q.A : null;                                     // fórmula 154.5, kPa
    if (q.D !== null && q.D < 50) r.avisos.push(`${q.nombre}: el ${c.forma === "cuadrada" ? "lado" : "diámetro"} (${F(q.D, 1)} mm) es menor que 50 mm (numeral 5.2.1).`);
    if (q.H0 !== null && q.H0 < 13) r.avisos.push(`${q.nombre}: el espesor (${F(q.H0, 1)} mm) es menor que 13 mm (numeral 5.2.2).`);
    if (q.D && q.H0 && q.D / q.H0 < 2) r.avisos.push(`${q.nombre}: la relación ${c.forma === "cuadrada" ? "lado" : "diámetro"}/espesor es menor que 2:1 (numeral 5.2.3).`);
    const tm = n(c.tamanoMax);
    if (tm && q.D && q.D < 10 * tm) r.avisos.push(`${q.nombre}: el ${c.forma === "cuadrada" ? "lado" : "diámetro"} debe ser al menos 10 veces el tamaño máximo de partícula (numeral 5.2.1).`);
    if (tm && q.H0 && q.H0 < 6 * tm) r.avisos.push(`${q.nombre}: el espesor debe ser al menos 6 veces el tamaño máximo de partícula (numeral 5.2.2).`);
    // Relaciones de fase iniciales y de precorte (numerales 9.5 y 9.6)
    q.M0 = n(e.masa);
    q.wi = Calc.contenidoAgua(e.wi1, e.wi2, e.wi3);
    q.wf = Calc.contenidoAgua(e.wf1, e.wf2, e.wf3);
    q.V0 = q.A && q.H0 ? q.A * q.H0 / 1000 : null;                                                // cm³
    q.rho0 = q.M0 && q.V0 ? q.M0 / q.V0 : null;
    q.rhoD0 = q.rho0 !== null && q.wi !== null ? q.rho0 / (1 + q.wi / 100) : null;
    q.Ms = q.M0 !== null && q.wi !== null ? q.M0 / (1 + q.wi / 100) : null;
    q.e0 = r.gs && q.rhoD0 ? r.gs / q.rhoD0 - 1 : null;
    q.S0 = q.e0 && q.wi !== null ? q.wi * r.gs / q.e0 : null;
    q.dvc = n(e.dvCons);
    q.Hc = q.H0 !== null && q.dvc !== null ? q.H0 - q.dvc : null;
    q.rhoDc = q.Ms && q.A && q.Hc ? q.Ms / (q.A * q.Hc / 1000) : null;
    q.ec = r.gs && q.rhoDc ? r.gs / q.rhoDc - 1 : null;
    q.tCons = n(e.tCons);
    q.t50 = n(e.t50); q.t90 = n(e.t90);
    q.tf = q.t50 ? 50 * q.t50 : q.t90 ? 11.6 * q.t90 : (TF_DEFECTO[c.uscs] || [])[1] || null;   // 154.1, 154.2, 8.10.3
    q.tfOrigen = q.t50 ? "tf = 50 · t50 (fórmula 154.1)" : q.t90 ? "tf = 11.6 · t90 (fórmula 154.2)" : q.tf ? "Tabla del numeral 8.10.3" : "—";
    q.df = c.df === "5" ? 5 : 10;
    q.RdMax = q.tf ? q.df / q.tf : null;                                                          // fórmula 154.3
    q.vel = n(e.velocidad);
    if (q.vel && q.RdMax && q.vel > q.RdMax * 1.0001) r.avisos.push(`${q.nombre}: la velocidad de corte (${F(q.vel, 4)} mm/min) supera la máxima ` +
      `recomendada Rd = df / tf = ${F(q.RdMax, 4)} mm/min (numerales 8.10.5 y 8.11).`);
    // Lecturas de corte
    q.lect = [];
    (e.lect || []).forEach((t, i) => {
      const dh = n(t.dh), fs = n(t.fs);
      if (dh === null && fs === null) return;
      const p = { id: i + 1, t: n(t.t), dhL: dh, dvL: n(t.dv), fsL: fs };
      p.dh = dh !== null && fH ? dh * fH : null;
      p.dv = p.dvL !== null && fV ? p.dvL * fV : null;
      p.Fs = fs !== null && fC ? fs * fC : null;
      p.tau = p.Fs !== null && q.A ? p.Fs * 1e6 / q.A : null;                                     // fórmula 154.4, kPa
      p.Pd = p.dh !== null && q.D ? p.dh / q.D * 100 : null;                                       // fórmula 154.7
      p.Rd = p.dh !== null && p.t ? p.dh / p.t : null;                                             // fórmula 154.6
      q.lect.push(p);
    });
    // Falla: esfuerzo cortante máximo o, sin pico, el esfuerzo al 10 % de desplazamiento lateral relativo (numeral 2.1.1)
    const v = q.lect.filter((p) => p.tau !== null && p.Pd !== null).sort((a, b) => a.Pd - b.Pd);
    q.tauF = q.PdF = q.dhF = null; q.sinPico = false;
    if (v.length) {
      const pico = v.reduce((m, p) => (p.tau > m.tau ? p : m), v[0]);
      const ultimo = v[v.length - 1];
      if (pico === ultimo && ultimo.Pd >= 10) {
        const i = v.findIndex((p) => p.Pd >= 10), a = v[Math.max(0, i - 1)], b = v[i];
        q.tauF = b.Pd === a.Pd ? b.tau : a.tau + (10 - a.Pd) / (b.Pd - a.Pd) * (b.tau - a.tau);
        q.PdF = 10; q.dhF = q.D / 10; q.sinPico = true;
      } else { q.tauF = pico.tau; q.PdF = pico.Pd; q.dhF = pico.dh; }
      if (ultimo.Pd < 10) r.avisos.push(`${q.nombre}: el corte llegó a ${F(ultimo.Pd, 1)} % de desplazamiento lateral relativo; la norma pide ` +
        "al menos el 10 % (numeral 8.11.5).");
      const conT = v.filter((p) => p.Rd !== null);
      q.RdReal = conT.length ? conT[conT.length - 1].Rd : null;
    }
    return q;
  }

  function calcular(E) {
    const c = E.cd || {}, r = { avisos: [], gs: Calc.num(c.gs) };
    const n = Math.max(1, Math.min(5, Number(c.n) || 3));
    r.esp = (c.esp || []).slice(0, n).map((e, k) => calcEspecimen(c, e || {}, k, r));
    if (c.unidadCarga === "div" && !Calc.num(c.kAnillo)) r.avisos.push("Ingrese la constante del anillo de carga (N/div).");
    if (n < 3) r.avisos.push("Generalmente se ensayan tres o más especímenes, cada uno con una carga normal diferente (numeral 1.6).");
    // Envolvente de resistencia (lineal por mínimos cuadrados), informativa según el numeral 1.3
    const pts = r.esp.filter((q) => q.sigma !== null && q.tauF !== null).map((q) => [q.sigma, q.tauF]);
    r.c = r.phi = r.r2 = null;
    if (pts.length >= 2) {
      const x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), mx = Calc.promedio(x), my = Calc.promedio(y);
      const sxy = x.reduce((s, xi, i) => s + (xi - mx) * (y[i] - my), 0), sxx = x.reduce((s, xi) => s + (xi - mx) ** 2, 0);
      if (sxx > 0) {
        const m = sxy / sxx;
        r.c = my - m * mx; r.phi = Math.atan(m) * 180 / Math.PI; r.m = m;
        const syy = y.reduce((s, yi) => s + (yi - my) ** 2, 0);
        r.r2 = pts.length > 2 && syy > 0 ? (sxy * sxy) / (sxx * syy) : null;
        if (r.c < 0) r.avisos.push("La envolvente lineal da una cohesión negativa; revise los datos o interprete la envolvente con criterio.");
      }
    }
    return r;
  }

  function grafCorte(r) {
    return { titulo: "Esfuerzo cortante – desplazamiento lateral relativo", xlabel: "Desplazamiento lateral relativo, Pd (%)",
      ylabel: "Esfuerzo cortante nominal, τ (kPa)", xmin: 0, ymin: 0, leyenda: "abajo-der",
      series: r.esp.map((q, k) => ({ pts: q.lect.filter((p) => p.Pd !== null && p.tau !== null).map((p) => [p.Pd, p.tau]),
        color: COLORES[k], marcador: "circulo", etiqueta: `${q.nombre}: σn = ${F(q.sigma, 0)} kPa, τf = ${F(q.tauF, 0)} kPa` })) };
  }
  function grafVertical(r) {
    return { titulo: "Desplazamiento normal – desplazamiento lateral relativo", xlabel: "Desplazamiento lateral relativo, Pd (%)",
      ylabel: "Desplazamiento normal (mm)", xmin: 0, leyenda: "abajo-izq",
      series: r.esp.map((q, k) => ({ pts: q.lect.filter((p) => p.Pd !== null && p.dv !== null).map((p) => [p.Pd, p.dv]),
        color: COLORES[k], marcador: "circulo", etiqueta: q.nombre })) };
  }
  function grafEnvolvente(r) {
    const pts = r.esp.filter((q) => q.sigma !== null && q.tauF !== null);
    const series = [{ pts: pts.map((q) => [q.sigma, q.tauF]), color: AZUL, marcador: "circulo", linea: false, etiqueta: "Falla de cada espécimen" }];
    const smax = Math.max(0, ...pts.map((q) => q.sigma)) * 1.15 || 100;
    if (r.phi !== null) series.push({ pts: [[0, r.c], [smax, r.c + r.m * smax]], color: NARANJA, ancho: 1.4,
      etiqueta: `c = ${F(r.c, 1)} kPa · φ = ${F(r.phi, 1)}°` });
    return { titulo: "Envolvente de resistencia", xlabel: "Esfuerzo normal nominal, σn (kPa)", ylabel: "Esfuerzo cortante de falla, τf (kPa)",
      xmin: 0, ymin: 0, xmax: smax, series, leyenda: "arriba-izq" };
  }

  const n2 = (x) => Number(x) || 3;
  ENSAYOS.corte = {
    id: "corte",
    nombre: "Corte directo CD",
    descripcion: "Resistencia al corte consolidada drenada por corte directo (varios especímenes y envolvente).",
    cuadro: "Corte directo CD",
    norma: "INV E-154-13",
    pie: "Ensayo de corte directo en condición consolidada drenada (INV E-154-13)",
    lineaNorma: "Ensayo de corte directo en condición consolidada drenada, CD (INV E-154-13) · INVIAS",
    archivo: "Corte_directo_CD",
    equipos: [
      ["aparatoCorte", "Aparato de corte directo"],
      ["caja", "Caja de corte"],
      ["celda", "Anillo o celda de carga de corte"],
      ["defH", "Deformímetro horizontal"],
      ["defV", "Deformímetro vertical"],
      ["balanza", "Balanza"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
    ],
    nuevo() {
      return { cd: { n: "3", forma: "circular", estructura: "inalterado", aparato: "", gs: "", tamanoMax: "", uscs: "c", df: "10",
        unidadCarga: "kN", kAnillo: "", unidadDesp: "mm", kH: "", kV: "", superficie: "", esp: [NUEVO_ESP(), NUEVO_ESP(), NUEVO_ESP()] } };
    },
    preparar(E) {
      const c = E.cd = E.cd || {};
      c.esp = c.esp || [];
      while (c.esp.length < n2(c.n)) c.esp.push(NUEVO_ESP());
    },
    condicionesHTML: `
      <label>Número de especímenes
        <select data-k="cd.n" data-relistar><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
      <label>Forma de la caja
        <select data-k="cd.forma"><option value="circular">Circular</option><option value="cuadrada">Cuadrada</option></select></label>
      <label>Estructura del espécimen
        <select data-k="cd.estructura">${Object.entries(ESTRUCTURA).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
      <label>Aparato utilizado (tipo / descripción)<input data-k="cd.aparato"></label>
      <label>Gravedad específica, Gs (INV E-128)<input data-k="cd.gs" inputmode="decimal"></label>
      <label>Tamaño máximo de partícula (mm)<input data-k="cd.tamanoMax" inputmode="decimal"></label>
      <label>Tipo de suelo para el tf por defecto (8.10.3)
        <select data-k="cd.uscs">${Object.entries(TF_DEFECTO).map(([k, v]) => `<option value="${k}">${v[0]} – ${v[1]} min</option>`).join("")}</select></label>
      <label>Desplazamiento estimado a la falla, df
        <select data-k="cd.df"><option value="10">10 mm (suelo fino NC o ligeramente preconsolidado)</option><option value="5">5 mm (otros casos)</option></select></label>
      <label>Unidad de la fuerza de corte
        <select data-k="cd.unidadCarga"><option value="kN">kN</option><option value="N">N</option><option value="kgf">kgf</option><option value="div">Divisiones del anillo</option></select></label>
      <label>Constante del anillo (N/div)<input data-k="cd.kAnillo" inputmode="decimal"></label>
      <label>Unidad de los desplazamientos
        <select data-k="cd.unidadDesp"><option value="mm">mm</option><option value="div">Divisiones de los deformímetros</option></select></label>
      <label>Constante del deformímetro horizontal (mm/div)<input data-k="cd.kH" inputmode="decimal"></label>
      <label>Constante del deformímetro vertical (mm/div)<input data-k="cd.kV" inputmode="decimal"></label>
      <label class="ancho">Observaciones sobre la superficie de falla (suelos cohesivos)<input data-k="cd.superficie"></label>`,
    vistas: [
      { id: "v-cd-esp", boton: "Especímenes", html: (E) => {
        const c = E.cd || {};
        return `<div class="tarjeta"><h2>Especímenes – INV E-154-13</h2><p class="ayuda">Diámetro o lado ≥ 50 mm, espesor ≥ 13 mm y relación
          ≥ 2:1 (numeral 5.2). Fuerza normal en kN. Contenido de agua inicial (recortes) y final (espécimen después del corte) con M1, M2 y M3.
          Si tiene t50 o t90 de la consolidación, se calcula el tiempo hasta la falla (8.10.1 y 8.10.2).</p></div>` +
          Array.from({ length: n2(c.n) }, (_, k) => `<div class="tarjeta"><h2>Espécimen ${k + 1}</h2><div class="rejilla">
            <label>Identificación<input data-k="cd.esp.${k}.nombre"></label>
            <label>${c.forma === "cuadrada" ? "Lado" : "Diámetro"} (mm)<input data-k="cd.esp.${k}.lado" inputmode="decimal"></label>
            <label>Espesor inicial (mm)<input data-k="cd.esp.${k}.espesor" inputmode="decimal"></label>
            <label>Masa inicial (g)<input data-k="cd.esp.${k}.masa" inputmode="decimal"></label>
            <label>Fuerza normal, Fn (kN)<input data-k="cd.esp.${k}.fn" inputmode="decimal"></label>
            <label>Desplazamiento normal al final de la consolidación (mm)<input data-k="cd.esp.${k}.dvCons" inputmode="decimal"></label>
            <label>Duración de la consolidación (h)<input data-k="cd.esp.${k}.tCons" inputmode="decimal"></label>
            <label>t50 (min), si se interpretó<input data-k="cd.esp.${k}.t50" inputmode="decimal"></label>
            <label>t90 (min), si se interpretó<input data-k="cd.esp.${k}.t90" inputmode="decimal"></label>
            <label>Velocidad de corte usada (mm/min)<input data-k="cd.esp.${k}.velocidad" inputmode="decimal"></label>
            <label>w inicial: M1 (g)<input data-k="cd.esp.${k}.wi1" inputmode="decimal"></label>
            <label>w inicial: M2 (g)<input data-k="cd.esp.${k}.wi2" inputmode="decimal"></label>
            <label>w inicial: M3 (g)<input data-k="cd.esp.${k}.wi3" inputmode="decimal"></label>
            <label>w final: M1 (g)<input data-k="cd.esp.${k}.wf1" inputmode="decimal"></label>
            <label>w final: M2 (g)<input data-k="cd.esp.${k}.wf2" inputmode="decimal"></label>
            <label>w final: M3 (g)<input data-k="cd.esp.${k}.wf3" inputmode="decimal"></label>
          </div><p class="ayuda" id="ayuda-cd-${k}"></p></div>`).join("");
      } },
      { id: "v-cd-lect", boton: "Corte", html: (E) => {
        const c = E.cd || {};
        return `<div class="tarjeta"><h2>Lecturas de corte</h2><p class="ayuda">Tiempo (min), desplazamiento horizontal, desplazamiento vertical
          y fuerza de corte. Lecturas mínimas en 0.1, 0.2, 0.3, 0.4, 0.5, 1.0, 1.5, 2.0, 2.5 y 3.0 % de desplazamiento y luego cada 2 %, hasta
          al menos el 10 % (numerales 8.11.3 y 8.11.5).</p></div>` +
          Array.from({ length: n2(c.n) }, (_, k) => `<details class="tarjeta" ${k === 0 ? "open" : ""}><summary><b>Espécimen ${k + 1}</b></summary>
            <div data-lista="cd.esp.${k}.lect"></div></details>`).join("") +
          `<div class="tarjeta"><div id="g-cd-mini" class="grafica"></div></div>`;
      } },
    ],
    listas: {
      "cd.esp.*.lect": {
        titulo: "Lectura",
        compacto: true,
        campos: [{ k: "t", l: "Tiempo (min)", num: true }, { k: "dh", l: "Desp. horiz.", num: true }, { k: "dv", l: "Desp. vert.", num: true },
          { k: "fs", l: "Fuerza de corte", num: true }],
        linea(R, i, ruta) {
          const k = Number(ruta.split(".")[2]), q = R.esp[k];
          const p = q && q.lect.find((x) => x.id === i + 1);
          return !p || p.tau === null ? "" : `Pd = ${F(p.Pd, 2)} % · τ = ${F(p.tau, 1)} kPa`;
        },
      },
    },
    calcular,
    alActualizar(R) {
      R.esp.forEach((q, k) => {
        const a = document.getElementById(`ayuda-cd-${k}`);
        if (a) a.textContent = q.A ? `A = ${F(q.A, 0)} mm² · σn = ${F(q.sigma, 1)} kPa · ρd0 = ${F(q.rhoD0, 3)} g/cm³ · ` +
          `tf = ${F(q.tf, 0)} min → Rd máx = ${F(q.RdMax, 4)} mm/min` : "";
      });
      const g = document.getElementById("g-cd-mini");
      if (g) g.innerHTML = svgXY(grafCorte(R));
    },
    resultadosHTML(R) {
      return cifras([["c (kPa)", F(R.c, 1)], ["φ (°)", F(R.phi, 1)]]) +
        `<div class="tarjeta"><ul class="lista-simple">${R.esp.map((q) => `<li>${esc(q.nombre)}: σn = ${F(q.sigma, 1)} kPa → <b>τf = ` +
          `${F(q.tauF, 1)} kPa</b> a ${F(q.PdF, 1)} %${q.sinPico ? " (sin pico, al 10 %)" : ""}</li>`).join("")}</ul>` +
        `<div class="detalle">La envolvente es informativa: su interpretación queda a criterio del cliente (numeral 1.3).</div></div>` +
        `<div class="tarjeta"><div class="grafica">${svgXY(grafCorte(R))}</div></div>` +
        `<div class="tarjeta"><div class="grafica">${svgXY(grafEnvolvente(R))}</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const c = d.cd || {};
        return [
          ["Aparato utilizado", (c.aparato || "").trim() || "—"],
          ["Estructura del espécimen", ESTRUCTURA[c.estructura] || "—"],
          ["Forma de la caja / número de especímenes", `${c.forma === "cuadrada" ? "Cuadrada" : "Circular"} / ${r.esp.length}`],
          ["Gravedad específica, Gs / tamaño máximo de partícula", `${F(r.gs, 2)} / ${Calc.num(c.tamanoMax) !== null ? F(Calc.num(c.tamanoMax), 1) + " mm" : "—"}`],
          ["Desplazamiento estimado a la falla, df", `${c.df === "5" ? 5 : 10} mm (numeral 8.10.4)`],
        ];
      },
      cuerpo(inf, d, r) {
        const c = d.cd || {};
        inf.seccion("Especímenes y consolidación", 150);
        inf.tabla([1.8].concat(r.esp.map(() => 1)), [["Parámetro"].concat(r.esp.map((q) => q.nombre))].concat([
          [`${c.forma === "cuadrada" ? "Lado" : "Diámetro"} / espesor inicial (mm)`, (q) => `${F(q.D, 2)} / ${F(q.H0, 2)}`],
          ["Área A (mm²) / volumen inicial (cm³)", (q) => `${F(q.A, 0)} / ${F(q.V0, 1)}`],
          ["Masa inicial (g) / masa seca (g)", (q) => `${F(q.M0)} / ${F(q.Ms)}`],
          ["Contenido de agua inicial / final (%)", (q) => `${F(q.wi, 1)} / ${F(q.wf, 1)}`],
          ["Densidad húmeda / seca inicial (g/cm³)", (q) => `${F(q.rho0, 3)} / ${F(q.rhoD0, 3)}`],
          ["Relación de vacíos inicial / grado de saturación (%)", (q) => `${F(q.e0, 3)} / ${F(q.S0, 1)}`],
          ["Fuerza normal Fn (kN) / esfuerzo normal σn (kPa)", (q) => `${F(q.Fn, 4)} / ${F(q.sigma, 1)}`],
          ["Desplazamiento normal final de consolidación (mm)", (q) => F(q.dvc, 3)],
          ["Duración de la consolidación (h)", (q) => F(q.tCons, 1)],
          ["Densidad seca / relación de vacíos de precorte", (q) => `${F(q.rhoDc, 3)} / ${F(q.ec, 3)}`],
          ["Tiempo hasta la falla tf (min)", (q) => `${F(q.tf, 0)} (${q.tfOrigen})`],
          ["Rd máx = df / tf / velocidad usada (mm/min)", (q) => `${F(q.RdMax, 4)} / ${F(q.vel, 4)}`],
        ].map(([t, f]) => [t].concat(r.esp.map(f)))), { size: 7.3 });
        r.esp.forEach((q, k) => {
          inf.seccion(`Corte – ${q.nombre} (σn = ${F(q.sigma, 1)} kPa)`, 130);
          inf.tabla([0.8, 1, 1, 1, 1, 1, 1, 1], [["Tiempo (min)", "Desp. horiz. dh (mm)", "Pd (%)", "Desp. vert. (mm)", "Fuerza de corte (kN)",
            "τ (kPa)", "σn (kPa)", "Rd (mm/min)"]].concat(q.lect.map((p) => [F(p.t, 1), F(p.dh, 3), F(p.Pd, 2), F(p.dv, 3), F(p.Fs, 4),
            F(p.tau, 1), F(q.sigma, 1), F(p.Rd, 4)])), { size: 7.2 });
        });
        inf.parrafo("τ = Fs / A (fórmula 154.4); σn = Fn / A (154.5); Rd = dh / te (154.6); Pd = dh / D × 100 (154.7). Falla: esfuerzo " +
          "cortante máximo o, sin pico, el esfuerzo al 10 % de desplazamiento lateral relativo (numeral 2.1.1).", { size: 8 });
        inf.seccion("Gráficas", 330);
        inf.figura((g, w, h) => graficaXY(g, w, h, grafCorte(r)), 520, 300, 270);
        inf.figura((g, w, h) => graficaXY(g, w, h, grafVertical(r)), 520, 260, 230);
        inf.figura((g, w, h) => graficaXY(g, w, h, grafEnvolvente(r)), 520, 280, 250);
        if ((c.superficie || "").trim()) inf.parrafo(`Superficie de falla: ${c.superficie.trim()}`);
      },
      resumen(d, r) {
        const f = r.esp.map((q) => [`${q.nombre}: σn (kPa) → τf (kPa) a Pd (%)`,
          `${F(q.sigma, 1)} → ${F(q.tauF, 1)} a ${F(q.PdF, 1)}${q.sinPico ? " (sin pico)" : ""}`]);
        f.push(["Envolvente lineal (informativa, numeral 1.3): cohesión c (kPa)", F(r.c, 1)],
          ["Envolvente lineal: ángulo de fricción φ (°)", F(r.phi, 1)]);
        if (r.r2 !== null) f.push(["Coeficiente de determinación R²", F(r.r2, 3)]);
        return f;
      },
    },
    resumenCorto: (R) => (R.phi === null ? `${R.esp.filter((q) => q.tauF !== null).length} especímenes` : `c = ${F(R.c, 1)} kPa · φ = ${F(R.phi, 1)}°`),
  };
})();
