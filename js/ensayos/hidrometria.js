// Determinación de los tamaños de las partículas de los suelos (tamizado + hidrómetro): INV E-123-13.
"use strict";

(() => {
  const F = Calc.fmt;
  const GRUESOS = [['3"', 75], ['2"', 50], ['1 1/2"', 37.5], ['1"', 25], ['3/4"', 19], ['3/8"', 9.5], ["No. 4", 4.75], ["No. 10", 2.0]];
  const FINOS = [["No. 20", 0.85], ["No. 40", 0.425], ["No. 60", 0.25], ["No. 140", 0.106], ["No. 200", 0.075]];
  // Tabla 123-1: factor a del hidrómetro 152 H según la gravedad específica
  const TABLA_A = [[2.45, 1.05], [2.50, 1.03], [2.55, 1.02], [2.60, 1.01], [2.65, 1.00], [2.70, 0.99], [2.75, 0.98], [2.80, 0.97],
    [2.85, 0.96], [2.90, 0.95], [2.95, 0.94]];
  // Tabla 123-2: profundidad efectiva L (cm) según la lectura real del hidrómetro
  const L151 = [16.3, 16.0, 15.8, 15.5, 15.2, 15.0, 14.7, 14.4, 14.2, 13.9, 13.7, 13.4, 13.1, 12.9, 12.6, 12.3, 12.1, 11.8, 11.5, 11.3,
    11.0, 10.7, 10.5, 10.2, 10.0, 9.7, 9.4, 9.2, 8.9, 8.6, 8.4, 8.1, 7.8, 7.6, 7.3, 7.0, 6.8, 6.5, 6.2];          // 1.000 a 1.038
  const L152 = [16.3, 16.1, 16.0, 15.8, 15.6, 15.5, 15.3, 15.2, 15.0, 14.8, 14.7, 14.5, 14.3, 14.2, 14.0, 13.8, 13.7, 13.5, 13.3, 13.2,
    13.0, 12.9, 12.7, 12.5, 12.4, 12.2, 12.0, 11.9, 11.7, 11.5, 11.4, 11.2, 11.1, 10.9, 10.7, 10.6, 10.4, 10.2, 10.1, 9.9, 9.7, 9.6,
    9.4, 9.2, 9.1, 8.9, 8.8, 8.6, 8.4, 8.3, 8.1, 7.9, 7.8, 7.6, 7.4, 7.3, 7.1, 7.0, 6.8, 6.6, 6.5];               // 0 a 60 g/l
  // Tabla 123-3: K para la ley de Stokes, filas 16 a 30 °C, columnas G = 2.45 a 2.85.
  // A 28 °C y G = 2.70 la tabla impresa dice 0.01255, valor que rompe la tendencia de la columna; se usa 0.01225.
  const G_K = [2.45, 2.50, 2.55, 2.60, 2.65, 2.70, 2.75, 2.80, 2.85];
  const TABLA_K = {
    16: [0.01510, 0.01505, 0.01481, 0.01457, 0.01435, 0.01414, 0.01394, 0.01374, 0.01356],
    17: [0.01501, 0.01486, 0.01462, 0.01439, 0.01417, 0.01396, 0.01376, 0.01356, 0.01338],
    18: [0.01492, 0.01467, 0.01443, 0.01421, 0.01399, 0.01378, 0.01359, 0.01339, 0.01321],
    19: [0.01474, 0.01449, 0.01425, 0.01403, 0.01382, 0.01361, 0.01342, 0.01323, 0.01305],
    20: [0.01456, 0.01431, 0.01408, 0.01386, 0.01365, 0.01344, 0.01325, 0.01307, 0.01289],
    21: [0.01438, 0.01414, 0.01391, 0.01369, 0.01348, 0.01328, 0.01309, 0.01291, 0.01273],
    22: [0.01421, 0.01397, 0.01374, 0.01353, 0.01332, 0.01312, 0.01294, 0.01276, 0.01258],
    23: [0.01404, 0.01381, 0.01358, 0.01337, 0.01317, 0.01297, 0.01279, 0.01261, 0.01243],
    24: [0.01388, 0.01365, 0.01342, 0.01321, 0.01301, 0.01282, 0.01264, 0.01246, 0.01229],
    25: [0.01372, 0.01349, 0.01327, 0.01306, 0.01286, 0.01267, 0.01249, 0.01232, 0.01215],
    26: [0.01357, 0.01334, 0.01312, 0.01291, 0.01272, 0.01253, 0.01235, 0.01218, 0.01201],
    27: [0.01342, 0.01319, 0.01297, 0.01277, 0.01258, 0.01239, 0.01221, 0.01204, 0.01188],
    28: [0.01327, 0.01304, 0.01283, 0.01264, 0.01244, 0.01225, 0.01208, 0.01191, 0.01175],
    29: [0.01312, 0.01290, 0.01269, 0.01249, 0.01230, 0.01212, 0.01195, 0.01178, 0.01162],
    30: [0.01298, 0.01276, 0.01256, 0.01236, 0.01217, 0.01199, 0.01182, 0.01165, 0.01149],
  };
  const TIEMPOS = [2, 5, 15, 30, 60, 250, 1440];

  // Interpolación lineal en una tabla de pares ordenados [x, y]
  function interp(tabla, x) {
    if (x <= tabla[0][0]) return tabla[0][1];
    for (let i = 0; i < tabla.length - 1; i++)
      if (x <= tabla[i + 1][0]) return tabla[i][1] + (x - tabla[i][0]) / (tabla[i + 1][0] - tabla[i][0]) * (tabla[i + 1][1] - tabla[i][1]);
    return tabla[tabla.length - 1][1];
  }
  function profundidad(tipo, lectura) {
    const L = tipo === "151" ? L151 : L152, idx = tipo === "151" ? (lectura - 1) * 1000 : lectura;
    if (idx < 0 || idx > L.length - 1) return null;
    const i = Math.floor(idx), f = idx - i;
    return i >= L.length - 1 ? L[L.length - 1] : L[i] + f * (L[i + 1] - L[i]);
  }
  function factorK(T, G) {
    if (T < 16 || T > 30) return null;
    const Gc = Math.min(Math.max(G, 2.45), 2.85);
    const fila = (t) => interp(G_K.map((g, j) => [g, TABLA_K[t][j]]), Gc);
    const t0 = Math.floor(T), t1 = Math.min(30, t0 + 1);
    return t0 === t1 ? fila(t0) : fila(t0) + (T - t0) * (fila(t1) - fila(t0));
  }
  // % que pasa para un diámetro d, interpolando en escala logarítmica sobre la curva combinada
  function pasaEn(curva, d) {
    const pts = curva.slice().sort((a, b) => a[0] - b[0]);
    if (!pts.length || d < pts[0][0] - 1e-12 || d > pts[pts.length - 1][0] + 1e-12) return null;
    for (let i = 0; i < pts.length - 1; i++) {
      const [d1, p1] = pts[i], [d2, p2] = pts[i + 1];
      if (d >= d1 && d <= d2) return d2 === d1 ? p1 : p1 + (Math.log10(d) - Math.log10(d1)) / (Math.log10(d2) - Math.log10(d1)) * (p2 - p1);
    }
    return pts[pts.length - 1][1];
  }

  function calcular(E) {
    const h = E.hi || {}, r = { avisos: [], tipo: h.hidrometro === "151" ? "151" : "152" };
    // ---------------- Fracción retenida en el tamiz de 2.0 mm (No. 10), numeral 7.1
    r.Mt = Calc.num(h.masaTotal);
    r.gruesos = [];
    let acum = 0;
    GRUESOS.forEach(([n, d], i) => {
      const m = Calc.num((h.ret || [])[i]);
      if (m === null) return;
      acum += m;
      r.gruesos.push({ tamiz: n, d, m, acum, pasa: r.Mt ? (r.Mt - acum) / r.Mt * 100 : null });
    });
    r.P10 = r.Mt && r.gruesos.length ? (r.Mt - acum) / r.Mt * 100 : 100;
    if (!r.Mt && r.gruesos.length) r.avisos.push("Ingrese la masa total seca de la muestra para calcular los porcentajes de la fracción gruesa.");
    if (!r.gruesos.length) r.avisos.push("Sin datos de la fracción gruesa: se asume que toda la muestra pasa el tamiz de 2.0 mm (No. 10).");

    // ---------------- Masa representada por el suelo dispersado, numerales 6.2, 7.2 y 7.3
    r.G = Calc.num(h.gs);
    r.wHig = Calc.contenidoAgua(h.hm1, h.hm2, h.hm3);
    r.hm1 = Calc.num(h.hm1); r.hm2 = Calc.num(h.hm2); r.hm3 = Calc.num(h.hm3);
    r.factorHig = r.wHig === null ? null : 1 / (1 + r.wHig / 100);
    r.mAire = Calc.num(h.masaAire);
    r.Ms = r.mAire !== null && r.factorHig !== null ? r.mAire * r.factorHig : null;
    r.W = r.Ms !== null && r.P10 > 0 ? r.Ms / r.P10 * 100 : null;
    if (r.mAire !== null && r.wHig === null) r.avisos.push("Ingrese la humedad higroscópica (M1, M2, M3) para obtener la masa seca dispersada (numeral 6.2).");
    if (!r.G) r.avisos.push("Ingrese la gravedad específica de los sólidos (INV E-128) para el cálculo del hidrómetro.");
    else if (r.G < 2.45 || r.G > 2.85) r.avisos.push(`G = ${F(r.G, 3)} está fuera del rango de la Tabla 123-3 (2.45 – 2.85); K se tomó en el extremo.`);
    r.a = r.G ? interp(TABLA_A, r.G) : null;

    // ---------------- Lecturas del hidrómetro, numerales 6.1, 7.3 y 7.4
    const T1 = Calc.num(h.tc1), C1 = Calc.num(h.cc1), T2 = Calc.num(h.tc2), C2 = Calc.num(h.cc2);
    const corr = (T) => (C1 === null ? 0 : C2 === null || T1 === null || T2 === null || T1 === T2 ? C1 : C1 + (T - T1) / (T2 - T1) * (C2 - C1));
    if (C1 === null) r.avisos.push("Sin corrección compuesta (numeral 6.1): las lecturas se usan sin corregir.");
    r.lect = [];
    (h.lecturas || []).forEach((t, i) => {
      const tm = Calc.num(t.t), Rl = Calc.num(t.r), T = Calc.num(t.temp);
      if (Rl === null) return;
      const q = { id: i + 1, t: tm, Rl, T, Cc: null, R: null, P: null, L: null, K: null, D: null };
      q.Cc = T !== null ? corr(T) : C1 || 0;
      q.R = Rl - q.Cc;
      if (r.W && r.G) q.P = r.tipo === "151" ? 100000 / r.W * r.G / (r.G - 1) * (q.R - 1) : q.R * r.a / r.W * 100;   // 123.1 / 123.2
      q.L = profundidad(r.tipo, Rl);
      if (q.L === null) r.avisos.push(`Lectura ${q.id}: fuera del rango de la Tabla 123-2.`);
      if (T !== null) {
        q.K = r.G ? factorK(T, r.G) : null;
        if (q.K === null && r.G) r.avisos.push(`Lectura ${q.id}: la temperatura (${F(T, 1)} °C) está fuera del rango de la Tabla 123-3 (16 – 30 °C).`);
      }
      if (q.K && q.L && tm) q.D = q.K * Math.sqrt(q.L / tm);                                                          // 123.4
      r.lect.push(q);
    });

    // ---------------- Tamizado de la fracción del hidrómetro, numeral 7.5
    r.finos = [];
    if (r.W) {
      let acf = (100 - r.P10) / 100 * r.W;
      FINOS.forEach(([n, d], i) => {
        const m = Calc.num((h.retFinos || [])[i]);
        if (m === null) return;
        acf += m;
        r.finos.push({ tamiz: n, d, m, pasa: (r.W - acf) / r.W * 100 });
      });
    }

    // ---------------- Curva combinada y fracciones (numerales 8.3 y 8.4)
    r.curva = [...r.gruesos.filter((g) => g.pasa !== null).map((g) => [g.d, g.pasa]), ...r.finos.map((f) => [f.d, f.pasa]),
      ...r.lect.filter((q) => q.D && q.P !== null).map((q) => [q.D, q.P])];
    if (!r.gruesos.length) r.curva.push([2.0, 100]);
    const P = (d) => pasaEn(r.curva, d);
    r.p475 = r.gruesos.length ? P(4.75) : 100;
    r.p075 = P(0.075); r.p005 = P(0.005); r.p001 = P(0.001);
    r.grava = r.p475 === null ? null : 100 - r.p475;
    r.arena = r.p475 !== null && r.p075 !== null ? r.p475 - r.p075 : null;
    r.limo = r.p075 !== null && r.p005 !== null ? r.p075 - r.p005 : null;
    r.arcilla = r.p005;
    r.coloides = r.p001;
    r.arenaGruesa = r.p475 !== null && P(2.0) !== null ? r.p475 - P(2.0) : null;
    r.arenaMedia = P(2.0) !== null && P(0.425) !== null ? P(2.0) - P(0.425) : null;
    r.arenaFina = P(0.425) !== null && r.p075 !== null ? P(0.425) - r.p075 : null;
    if (r.lect.length && r.p001 === null) r.avisos.push("La última lectura no alcanza 1 μm: no se reporta el porcentaje de coloides (sin extrapolar).");
    r.tm = null;
    r.gruesos.forEach((g) => { if (g.pasa !== null && g.pasa >= 99.95) r.tm = g; });
    return r;
  }

  function grafica(r) {
    const pts = r.curva.slice().sort((a, b) => b[0] - a[0]);
    return { titulo: "Curva granulométrica", xlabel: "Diámetro de las partículas (mm)", ylabel: "Porcentaje que pasa (%)",
      xlog: true, invertirX: true, xmin: 0.0005, xmax: 100, ymin: 0, ymax: 100, leyenda: "abajo-izq",
      lineasV: [{ x: 4.75, texto: "No. 4" }, { x: 0.075, texto: "No. 200" }, { x: 0.005, texto: "5 μm" }],
      series: [{ pts, color: AZUL, marcador: "circulo", etiqueta: "Tamizado e hidrómetro" }] };
  }

  const filasRet = (lista, pre) => lista.map(([n, d], i) => `<label>${n} (${d} mm)<input data-k="hi.${pre}.${i}" inputmode="decimal"></label>`).join("");

  ENSAYOS.hidrometria = {
    id: "hidrometria",
    nombre: "Granulometría con hidrómetro",
    descripcion: "Tamaño de las partículas por tamizado y sedimentación (hidrómetro 151 H o 152 H).",
    cuadro: "Granulometría (hidrómetro)",
    norma: "INV E-123-13",
    pie: "Determinación de los tamaños de las partículas de los suelos (INV E-123-13)",
    lineaNorma: "Determinación de los tamaños de las partículas de los suelos por tamizado y sedimentación con hidrómetro (INV E-123-13) · INVIAS",
    archivo: "Granulometria_hidrometro",
    equipos: [
      ["balanza", "Balanzas (0.01 g y 0.1 %)"],
      ["tamices", "Juego de tamices"],
      ["agitador", "Aparato agitador (A o B)"],
      ["hidrometro", "Hidrómetro (151 H o 152 H)"],
      ["cilindro", "Cilindro de sedimentación de 1000 ml"],
      ["termometro", "Termómetro"],
      ["cronometro", "Cronómetro"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
    ],
    nuevo() {
      return { hi: { masaTotal: "", ret: [], retFinos: [], hidrometro: "152", gs: "", masaAire: "", hm1: "", hm2: "", hm3: "",
        tc1: "", cc1: "", tc2: "", cc2: "", aparato: "A", tiempoDisp: "1", dispersante: "Hexametafosfato de sodio, 40 g/l (125 ml)",
        dificultades: "", granos: "", lecturas: TIEMPOS.map((t) => ({ t: String(t) })) } };
    },
    condicionesHTML: `
      <label>Gravedad específica de los sólidos, G (INV E-128)<input data-k="hi.gs" inputmode="decimal"></label>
      <label>Aparato de dispersión
        <select data-k="hi.aparato"><option value="A">A – agitador mecánico</option><option value="B">B – dispersión por aire</option></select></label>
      <label>Tiempo de dispersión (min)<input data-k="hi.tiempoDisp" inputmode="decimal"></label>
      <label class="ancho">Agente dispersante<input data-k="hi.dispersante"></label>
      <label class="ancho">Dificultades en la dispersión (numeral 8.1.5)<input data-k="hi.dificultades"></label>
      <label class="ancho">Descripción de las partículas de grava y arena (forma y dureza, INV E-102)<input data-k="hi.granos"></label>`,
    vistas: [
      { id: "v-hi-tam", boton: "Tamizado", html: `
        <div class="tarjeta">
          <h2>Fracción retenida en el tamiz No. 10</h2>
          <p class="ayuda">Masas secas retenidas en cada tamiz (g). Deje vacíos los tamices que no usó; si toda la muestra pasa el No. 10,
            deje esta sección vacía.</p>
          <div class="rejilla">
            <label class="ancho">Masa total seca de la muestra (g)<input data-k="hi.masaTotal" inputmode="decimal"></label>
            ${filasRet(GRUESOS, "ret")}
          </div>
        </div>` },
      { id: "v-hi-hid", boton: "Hidrómetro", html: `
        <div class="tarjeta">
          <h2>Hidrómetro utilizado</h2>
          <div class="rejilla">
            <label>Tipo de hidrómetro
              <select data-k="hi.hidrometro"><option value="152">152 H (g/l)</option><option value="151">151 H (densidad relativa)</option></select></label>
            <label>Código del hidrómetro<input data-k="equipos.hidrometro" placeholder="Código"></label>
          </div>
          <p class="ayuda">El tipo define las fórmulas (123.1 o 123.2) y la profundidad efectiva L de la Tabla 123-2.</p>
        </div>
        <div class="tarjeta">
          <h2>Ensayo del hidrómetro</h2>
          <div class="rejilla">
            <label class="ancho">Masa de suelo seco al aire dispersada (g)<input data-k="hi.masaAire" inputmode="decimal"></label>
            <label>Humedad higroscópica: M1 recipiente (g)<input data-k="hi.hm1" inputmode="decimal"></label>
            <label>M2 recipiente + suelo al aire (g)<input data-k="hi.hm2" inputmode="decimal"></label>
            <label>M3 recipiente + suelo seco (g)<input data-k="hi.hm3" inputmode="decimal"></label>
          </div>
          <h2 style="margin-top:14px">Corrección compuesta (numeral 6.1)</h2>
          <p class="ayuda">Lectura del hidrómetro en la solución con dispersante a dos temperaturas (152 H: lectura − 0; 151 H: lectura − 1).
            Para temperaturas intermedias se interpola linealmente.</p>
          <div class="rejilla">
            <label>Temperatura 1 (°C)<input data-k="hi.tc1" inputmode="decimal"></label>
            <label>Corrección a T1<input data-k="hi.cc1" inputmode="decimal"></label>
            <label>Temperatura 2 (°C)<input data-k="hi.tc2" inputmode="decimal"></label>
            <label>Corrección a T2<input data-k="hi.cc2" inputmode="decimal"></label>
          </div>
          <p class="ayuda" id="ayuda-hi"></p>
        </div>
        <div data-lista="hi.lecturas"></div>` },
      // Se registra al final: el material se lava sobre el No. 200 y se tamiza cuando terminan las lecturas del hidrómetro
      { id: "v-hi-fin", boton: "Tamizado fino", html: `
        <div class="tarjeta">
          <h2>Tamizado después del hidrómetro</h2>
          <p class="ayuda">Material del ensayo de hidrómetro lavado sobre el No. 200 y secado: masas retenidas (g), numeral 6.5.</p>
          <div class="rejilla">${filasRet(FINOS, "retFinos")}</div>
        </div>` },
    ],
    listas: {
      "hi.lecturas": {
        titulo: "Lectura",
        compacto: true,
        nuevo: (i) => ({ t: TIEMPOS[i] !== undefined ? String(TIEMPOS[i]) : "" }),
        campos: [{ k: "t", l: "Tiempo (min)", num: true }, { k: "r", l: "Lectura del hidrómetro", num: true },
          { k: "temp", l: "Temperatura (°C)", num: true }],
        linea(R, i) {
          const q = R.lect.find((x) => x.id === i + 1);
          return !q ? "" : `R = ${F(q.R, R.tipo === "151" ? 4 : 1)} · P = ${F(q.P, 1)} % · L = ${F(q.L, 1)} cm · D = ${F(q.D, 4)} mm`;
        },
      },
    },
    calcular,
    alActualizar(R) {
      const a = document.getElementById("ayuda-hi");
      if (a) a.textContent = R.W ? `Masa seca dispersada = ${F(R.Ms, 2)} g · pasa No. 10 = ${F(R.P10, 1)} % · W = ${F(R.W, 2)} g` +
        (R.tipo === "152" && R.a ? ` · a = ${F(R.a, 3)}` : "") : "";
    },
    resultadosHTML(R) {
      return cifras([["Arena (%)", F(R.arena, 1)], ["Limo (%)", F(R.limo, 1)], ["Arcilla (%)", F(R.arcilla, 1)]]) +
        `<div class="tarjeta"><div class="detalle">Grava ${F(R.grava, 1)} % · pasa 75 μm ${F(R.p075, 1)} % · 5 μm ${F(R.p005, 1)} % · ` +
        `1 μm ${F(R.p001, 1)} %</div></div><div class="tarjeta"><div class="grafica">${svgXY(grafica(R))}</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const h = d.hi || {};
        return [
          ["Hidrómetro / gravedad específica de los sólidos, G", `${r.tipo} H / ${F(r.G, 3)}`],
          ["Dispersión", `Aparato ${h.aparato === "B" ? "B (aire)" : "A (agitador mecánico)"} durante ${F(Calc.num(h.tiempoDisp), 0)} min; ` +
            `${(h.dispersante || "").trim() || "—"}`],
          ["Dificultades en la dispersión", (h.dificultades || "").trim() || "Ninguna"],
          ["Descripción de las partículas de grava y arena", (h.granos || "").trim() || "—"],
        ];
      },
      cuerpo(inf, d, r) {
        if (r.gruesos.length) {
          inf.seccion("Fracción retenida en el tamiz de 2.0 mm (No. 10)", 110);
          inf.tabla([1, 1, 1.2, 1.2, 1.2], [["Tamiz", "Abertura (mm)", "Masa retenida (g)", "Retenido acumulado (g)", "% que pasa"]]
            .concat(r.gruesos.map((g) => [g.tamiz, F(g.d, 2), F(g.m, 1), F(g.acum, 1), F(g.pasa, 1)])), { size: 8 });
          inf.parrafo(`Masa total seca de la muestra: ${F(r.Mt, 1)} g. % que pasa = (masa total − retenido acumulado) / masa total × 100 (numeral 7.1).`, { size: 8 });
        }
        inf.seccion("Ensayo del hidrómetro", 160);
        inf.tabla([2.2, 1.2, 2.2, 1.2], [
          ["Masa seca al aire dispersada (g)", F(r.mAire, 2), "Humedad higroscópica (%)", F(r.wHig, 2)],
          ["Humedad higroscópica: M1* / M2* / M3* (g)", `${F(r.hm1)} / ${F(r.hm2)} / ${F(r.hm3)}`, "Factor de corrección higroscópica", F(r.factorHig, 4)],
          ["Masa seca dispersada, Ms (g)", F(r.Ms, 2), "Porcentaje que pasa el No. 10 (%)", F(r.P10, 1)],
          ["Masa representada, W = Ms / %pasa No. 10 × 100 (g)", F(r.W, 2), r.tipo === "152" ? "Factor a (Tabla 123-1)" : "G1", r.tipo === "152" ? F(r.a, 3) : "1.000"],
        ], { nEnc: 0, size: 8, alinear: ["l", "c", "l", "c"], sinEspacio: true });
        inf.y += 3;
        inf.parrafo("* M1: recipiente; M2: recipiente + suelo seco al aire; M3: recipiente + suelo seco al horno (INV E-122).", { size: 7, color: "#4D4D4D" });
        const dR = r.tipo === "151" ? 4 : 1;
        inf.tabla([0.8, 0.8, 1, 1, 1, 0.9, 0.9, 1, 1], [["Tiempo T (min)", "Temp. (°C)", "Lectura real R'", "Corrección compuesta",
          "Lectura corregida R", "% en suspensión P", "L (cm)", "K", "Diámetro D (mm)"]].concat(r.lect.map((q) => [F(q.t, 0), F(q.T, 1),
          F(q.Rl, dR), F(q.Cc, dR), F(q.R, dR), F(q.P, 1), F(q.L, 1), F(q.K, 5), F(q.D, 4)])), { size: 7.5 });
        inf.parrafo((r.tipo === "151" ? "P = (100 000 / W) · G / (G − G1) · (R − G1) (fórmula 123.1)" : "P = R · a / W × 100 (fórmula 123.2)") +
          "; L de la Tabla 123-2 con la lectura real; D = K · √(L / T) (fórmula 123.4) con K de la Tabla 123-3, interpolada según la " +
          "temperatura y G.", { size: 8 });
        if (r.finos.length) {
          inf.seccion("Tamizado de la fracción del hidrómetro (numeral 7.5)", 100);
          inf.tabla([1, 1, 1.2, 1.2], [["Tamiz", "Abertura (mm)", "Masa retenida (g)", "% que pasa"]].concat(
            r.finos.map((f) => [f.tamiz, F(f.d, 3), F(f.m, 2), F(f.pasa, 1)])), { size: 8 });
        }
        inf.seccion("Curva granulométrica", 330);
        inf.figura((g, w, h) => graficaXY(g, w, h, grafica(r)), 520, 320, 300);
      },
      resumen(d, r) {
        const f = [];
        if (r.tm) f.push(["Tamaño máximo de las partículas", `${r.tm.tamiz} (${F(r.tm.d, 2)} mm)`]);
        f.push(["Grava: pasa 75 mm y queda retenida en 4.75 mm (%)", F(r.grava, 1)],
          ["Arena: pasa 4.75 mm y queda retenida en 75 μm (%)", F(r.arena, 1)],
          ["   Arena gruesa / media / fina (%)", `${F(r.arenaGruesa, 1)} / ${F(r.arenaMedia, 1)} / ${F(r.arenaFina, 1)}`],
          ["Tamaños de limo: entre 75 μm y 5 μm (%)", F(r.limo, 1)],
          ["Tamaños de arcilla: menores de 5 μm (%)", F(r.arcilla, 1)],
          ["Coloides: menores de 1 μm (%)", F(r.coloides, 1)]);
        r.gruesos.forEach((g) => f.push([`Pasa ${g.tamiz} (%)`, F(g.pasa, 1)]));
        r.finos.forEach((x) => f.push([`Pasa ${x.tamiz} (%)`, F(x.pasa, 1)]));
        return f;
      },
    },
    resumenCorto: (R) => (R.p075 === null ? "Sin datos" : `Finos ${F(R.p075, 1)} % · arcilla ${F(R.arcilla, 1)} %`),
  };
})();
