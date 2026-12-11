// Cálculo de límites de consistencia: límite líquido (INV E-125-13), límite plástico e índice de
// plasticidad (INV E-126-13) y ubicación en la carta de plasticidad de Casagrande.
"use strict";

// Registro de ensayos disponibles en la app (cada módulo de js/ensayos/ se agrega aquí)
const ENSAYOS = {};

const Calc = (() => {
  const METODOS = { A: "Método A – multipunto (curva de fluidez)", B: "Método B – un punto" };

  function num(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).trim().replace(",", ".");
    if (!s) return null;
    const x = Number(s);
    return Number.isFinite(x) ? x : null;
  }

  // Contenido de agua (fórmula 125.1): w = (M2 − M3) / (M3 − M1) × 100
  function contenidoAgua(m1, m2, m3) {
    m1 = num(m1); m2 = num(m2); m3 = num(m3);
    if (m1 === null || m2 === null || m3 === null || m3 <= m1) return null;
    return (m2 - m3) / (m3 - m1) * 100;
  }

  // Redondeo al entero más cercano (0.5 hacia arriba), como piden los numerales 11.3 y 9.1
  const redondear = (v) => (v === null ? null : Math.floor(v + 0.5));
  const lineaA = (ll) => 0.73 * (ll - 20);
  const lineaU = (ll) => 0.9 * (ll - 8);

  const NOMBRES = {
    CL: "Arcilla de baja plasticidad", CH: "Arcilla de alta plasticidad",
    ML: "Limo de baja plasticidad", MH: "Limo de alta plasticidad (limo elástico)",
    "CL-ML": "Arcilla limosa de baja plasticidad",
    OL: "Suelo orgánico de baja plasticidad", OH: "Suelo orgánico de alta plasticidad",
  };

  // Símbolo de la fracción fina en la carta de plasticidad (ASTM D2487 / INV E-181)
  function casagrande(ll, ip, organico) {
    const sobreA = ip >= lineaA(ll);
    let s;
    if (ll < 50) {
      if (organico && !(ip >= 4 && sobreA)) s = "OL";
      else if (ip > 7 && sobreA) s = "CL";
      else if (ip >= 4 && ip <= 7 && sobreA) s = "CL-ML";
      else s = organico ? "OL" : "ML";
    } else {
      if (organico && !sobreA) s = "OH";
      else s = sobreA ? "CH" : "MH";
    }
    let zona = (sobreA ? "por encima" : "por debajo") + " de la línea A";
    if (ip > lineaU(ll) + 1e-9) zona += "; por encima de la línea U (revisar datos)";
    return { simbolo: s, nombre: NOMBRES[s], zona };
  }

  function tanteos(lista, conGolpes) {
    const out = [];
    (lista || []).forEach((t, i) => {
      const w = contenidoAgua(t.m1, t.m2, t.m3);
      const n = conGolpes ? num(t.golpes) : null;
      if (w === null && n === null) return;
      const m1 = num(t.m1), m2 = num(t.m2), m3 = num(t.m3);
      out.push({
        id: i + 1, recipiente: (t.recipiente || "").trim(), golpes: n, m1, m2, m3, w,
        agua: w === null ? null : m2 - m3, seco: w === null ? null : m3 - m1,
      });
    });
    return out;
  }

  function regresion(x, y) {
    const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) {
      sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2;
    }
    const m = sxy / sxx, b = my - m * mx;
    let sse = 0;
    for (let i = 0; i < n; i++) sse += (y[i] - (m * x[i] + b)) ** 2;
    return { m, b, r2: syy > 0 ? 1 - sse / syy : null };
  }

  // Control de calidad de la curva de fluidez (Método A, criterio del laboratorio):
  //  1) al aumentar los golpes el contenido de agua debe bajar; en particular, el tanteo con menos golpes
  //     debe ser el de mayor contenido de agua;
  //  2) la recta w vs log N debe tener R² ≥ R2_MIN.
  const R2_MIN = 0.9;

  function revisarFluidez(pts) {
    const inv = [];
    pts.forEach((a) => pts.forEach((b) => { if (a.golpes < b.golpes && a.w <= b.w) inv.push([a, b]); }));
    const reg = regresion(pts.map((t) => Math.log10(t.golpes)), pts.map((t) => t.w));
    const ok = !inv.length && reg.m < 0 && (pts.length < 3 || (reg.r2 !== null && reg.r2 >= R2_MIN));
    return { inv, reg, ok };
  }

  // Si el ensayo no cumple, decide si basta repetir un tanteo o hay que repetir todo el ensayo: se quita cada
  // tanteo y se revisa si los demás forman una curva coherente. Con 4 o más tanteos se elige el que, al
  // quitarlo, deja el mejor R²; con 3 tanteos los dos restantes siempre dan R² = 1, así que solo se puede
  // señalar un tanteo cuando es el único cuya exclusión deja una recta descendente.
  function controlFluidez(pts) {
    const rev = revisarFluidez(pts);
    if (rev.ok) return null;
    const motivos = [];
    const menos = pts.reduce((a, t) => (t.golpes < a.golpes ? t : a));
    const masHumedos = pts.filter((t) => t !== menos && t.w >= menos.w);
    const masHumedo = masHumedos.length ? masHumedos.reduce((a, t) => (t.w > a.w ? t : a)) : null;
    if (masHumedo)
      motivos.push(`el tanteo ${menos.id} tiene el menor número de golpes (${menos.golpes}) pero no el mayor contenido ` +
        `de agua (w = ${menos.w.toFixed(1)} %; el tanteo ${masHumedo.id}, con ${masHumedo.golpes} golpes, tiene ` +
        `w = ${masHumedo.w.toFixed(1)} %)`);
    else if (rev.inv.length) {
      const [a, b] = rev.inv[0];
      motivos.push(`el contenido de agua no disminuye al aumentar los golpes: tanteo ${a.id} (${a.golpes} golpes, ` +
        `w = ${a.w.toFixed(1)} %) frente al tanteo ${b.id} (${b.golpes} golpes, w = ${b.w.toFixed(1)} %)`);
    }
    if (rev.reg.r2 === null || rev.reg.r2 < R2_MIN)
      motivos.push(`el ajuste de la curva de fluidez tiene R² = ${rev.reg.r2 === null ? "—" : rev.reg.r2.toFixed(3)}, ` +
        `menor que el mínimo de ${R2_MIN.toFixed(2)}`);

    const cand = pts.map((t) => ({ t, rev: revisarFluidez(pts.filter((x) => x !== t)) })).filter((c) => c.rev.ok);
    let punto = null;
    if (pts.length >= 4 && cand.length) punto = cand.reduce((a, c) => (c.rev.reg.r2 > a.rev.reg.r2 ? c : a)).t;
    else if (cand.length === 1) punto = cand[0].t;

    const causa = motivos.join("; ") + ".";
    const mensaje = punto
      ? `REPETIR EL TANTEO ${punto.id} (${punto.golpes} golpes): ${causa} Sin ese tanteo los demás forman una curva de ` +
        `fluidez coherente; repítalo en el mismo intervalo de golpes y reemplace sus datos.`
      : `REPETIR EL ENSAYO COMPLETO DE LÍMITE LÍQUIDO: ${causa} La falla no se explica por un solo tanteo` +
        (pts.length === 3 && cand.length > 1 ? " (con tres tanteos no se puede identificar cuál es el errado)" : "") + ".";
    return { tipo: punto ? "punto" : "ensayo", tanteo: punto ? punto.id : null, motivos, mensaje };
  }

  function calcular(d) {
    const ll = d.ll || {}, lp = d.lp || {}, ex = d.extra || {};
    const r = { avisos: [], metodo: ll.metodo || "A" };
    r.tanteosLL = tanteos(ll.tanteos, true);
    r.tanteosLP = tanteos(lp.tanteos, false);
    r.ll = r.llExacto = r.recta = r.indiceFlujo = r.r2 = r.rechazo = null;
    [["límite líquido", r.tanteosLL], ["límite plástico", r.tanteosLP]].forEach(([nombre, ts]) => ts.forEach((t) => {
      if (t.m1 !== null && t.m2 !== null && t.m3 !== null && !(t.m2 >= t.m3 && t.m3 > t.m1))
        errorDatos(r, `Tanteo ${t.id} de ${nombre}: las masas deben cumplir M2 ≥ M3 > M1.`);
    }));

    // ---------------- Límite líquido ----------------
    const validos = r.tanteosLL.filter((t) => t.w !== null && t.golpes && t.golpes > 0);
    if (ll.np) {
      r.avisos.push("Límite líquido no determinable: el suelo se reporta como no plástico (NP), numeral 10.4.");
    } else if (r.metodo === "B" || validos.length === 1) {
      if (r.metodo === "A" && validos.length) {
        r.avisos.push("Con un solo tanteo se aplica la fórmula del Método B (un punto).");
        r.metodo = "B";
      }
      validos.forEach((t) => {
        t.llN = t.w * Math.pow(t.golpes / 25, 0.121);           // fórmula 125.2
        if (t.golpes < 20 || t.golpes > 30)
          r.avisos.push(`LL, tanteo ${t.id}: el Método B exige entre 20 y 30 golpes (se registraron ${t.golpes}).`);
      });
      if (validos.length) {
        r.llExacto = validos.reduce((a, t) => a + t.llN, 0) / validos.length;
        r.ll = redondear(r.llExacto);
        const red = validos.map((t) => redondear(t.llN));
        if (red.length >= 2 && Math.max(...red) - Math.min(...red) > 1)
          r.avisos.push("Método B: los LL de los tanteos difieren en más de 1; la norma pide repetir (numeral 13.3).");
        if (validos.length < 2)
          r.avisos.push("Método B: la norma pide dos tanteos cuyo número de golpes no difiera en más de dos (numeral 12.3).");
      }
    } else if (validos.length >= 2) {
      const reg = regresion(validos.map((t) => Math.log10(t.golpes)), validos.map((t) => t.w));
      r.recta = reg;
      r.llExacto = reg.m * Math.log10(25) + reg.b;
      r.ll = redondear(r.llExacto);
      r.indiceFlujo = -reg.m;
      if (validos.length >= 3) r.r2 = reg.r2;
      else r.avisos.push("Método A: la norma pide al menos tres tanteos para la curva de fluidez (numeral 11.2).");
      const g = validos.map((t) => t.golpes);
      [[25, 35], [20, 30], [15, 25]].forEach(([a, c]) => {
        if (!g.some((x) => x >= a && x <= c))
          r.avisos.push(`Método A: ningún tanteo quedó en el intervalo de ${a} a ${c} golpes (numeral 10.7).`);
      });
      if (validos.length >= 3) {
        r.rechazo = controlFluidez(validos);
        if (r.rechazo) r.avisos.unshift(r.rechazo.mensaje);
      } else if (reg.m > 0) errorDatos(r, "La curva de fluidez tiene pendiente positiva: revise los datos.");
    }

    // ---------------- Límite plástico ----------------
    r.lp = r.lpExacto = null;
    const ws = r.tanteosLP.filter((t) => t.w !== null).map((t) => t.w);
    if (lp.np) {
      r.avisos.push("Límite plástico no determinable: el suelo se reporta como no plástico (NP).");
    } else if (ws.length) {
      r.lpExacto = ws.reduce((a, b) => a + b) / ws.length;
      r.lp = redondear(r.lpExacto);
      if (ws.length < 2) r.avisos.push("La norma INV E-126 pide dos tanteos de límite plástico (numeral 9.1).");
      else if (Math.max(...ws) - Math.min(...ws) > 1.4)
        r.avisos.push(`Los tanteos de límite plástico difieren ${(Math.max(...ws) - Math.min(...ws)).toFixed(1)} ` +
          "puntos (> 1.4): la norma pide repetir el ensayo (numeral 9.1).");
    }

    // ---------------- Índices y clasificación ----------------
    r.np = Boolean(ll.np || lp.np);
    r.ip = null;
    if (!r.np && r.ll !== null && r.lp !== null) {
      if (r.lp >= r.ll) {
        r.np = true;
        r.avisos.push("El límite plástico es igual o mayor que el líquido: el suelo es no plástico (NP), numeral 9.3.");
      } else r.ip = r.ll - r.lp;
    }
    r.indiceTenacidad = r.ip !== null && r.indiceFlujo > 0 ? r.ip / r.indiceFlujo : null;
    r.humedadRelativa = num(ex.humedadRelativa);
    r.temperatura = num(ex.temperatura);
    r.clasif = null;
    if (r.np) r.clasif = { simbolo: "NP", nombre: "Suelo no plástico", zona: "" };
    else if (r.ip !== null) r.clasif = casagrande(r.ll, r.ip, false);
    if (r.ip !== null && r.ip > lineaU(r.ll) + 1e-9)
      r.avisos.push(`El punto (LL = ${r.ll}; IP = ${r.ip}) queda por encima de la línea U, límite superior de los ` +
        "suelos naturales: revise las masas y los contenidos de agua de los tanteos.");
    return r;
  }

  // Densidad del agua (g/cm³) y coeficiente K de corrección a 20 °C, Tabla 128-2 (INV E-128-13).
  // Se guardan los valores de cada grado y se interpola linealmente cada 0.1 °C (diferencia ≤ 0.00001).
  const TABLA_AGUA = [
    [15, 0.99910, 1.00090], [16, 0.99895, 1.00074], [17, 0.99878, 1.00057], [18, 0.99860, 1.00039],
    [19, 0.99841, 1.00020], [20, 0.99821, 1.00000], [21, 0.99799, 0.99979], [22, 0.99777, 0.99957],
    [23, 0.99754, 0.99933], [24, 0.99730, 0.99909], [25, 0.99705, 0.99884], [26, 0.99679, 0.99858],
    [27, 0.99652, 0.99831], [28, 0.99624, 0.99803], [29, 0.99595, 0.99774], [30, 0.99565, 0.99744],
    [30.9, 0.99538, 0.99716]];
  function agua(T) {
    T = num(T);
    if (T === null || T < 15 || T > 30.9) return null;
    for (let i = 0; i < TABLA_AGUA.length - 1; i++) {
      const [t1, r1, k1] = TABLA_AGUA[i], [t2, r2, k2] = TABLA_AGUA[i + 1];
      if (T >= t1 && T <= t2) {
        const f = (T - t1) / (t2 - t1);
        return { rho: r1 + f * (r2 - r1), K: k1 + f * (k2 - k1) };
      }
    }
    return null;
  }

  // Error en los datos ingresados (masas o lecturas físicamente imposibles): además del aviso de la norma,
  // queda en r.errores para que la app pida reportarlo al ingeniero de soporte (posible trabajo no conforme)
  function errorDatos(r, mensaje) {
    (r.errores || (r.errores = [])).push(mensaje);
    r.avisos.push(mensaje);
  }

  const promedio = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  const fmt = (v, dec = 2, vacio = "—") =>
    v === null || v === undefined || Number.isNaN(v) ? vacio : (typeof v === "number" ? v.toFixed(dec) : String(v));

  return { METODOS, R2_MIN, num, contenidoAgua, redondear, lineaA, lineaU, casagrande, calcular, fmt, agua, promedio, errorDatos };
})();
