// Peso unitario (densidad total y seca) de especímenes de suelo. No hay norma INV para este ensayo:
// se sigue ASTM D7263 — método A (parafina, desplazamiento de agua) y método B (medición directa).
"use strict";

(() => {
  const F = Calc.fmt, G = 9.80665;
  const METODOS = { B: "Método B – medición directa de las dimensiones", A: "Método A – recubrimiento con parafina (desplazamiento de agua)" };
  const FORMAS = { cilindrica: "Cilíndrica", prismatica: "Prismática" };
  const W_CAMPOS = [{ k: "m1", l: "w: M1 (g)", num: true }, { k: "m2", l: "w: M2 (g)", num: true }, { k: "m3", l: "w: M3 (g)", num: true }];

  function campos(E) {
    const p = E.pu || {}, c = [{ k: "id", l: "Identificación del espécimen" }, { k: "masa", l: "Masa húmeda M (g)", num: true }];
    if (p.metodo === "A") c.push({ k: "mp", l: "Masa con parafina Mp (g)", num: true },
      { k: "msum", l: "Masa sumergida con parafina Msum (g)", num: true }, { k: "tagua", l: "Temperatura del agua (°C)", num: true });
    else if (p.forma === "prismatica") c.push({ k: "l", l: "Largo (mm)", num: true }, { k: "a", l: "Ancho (mm)", num: true },
      { k: "h", l: "Alto (mm)", num: true });
    else c.push({ k: "d1", l: "Diámetro 1 (mm)", num: true }, { k: "d2", l: "Diámetro 2 (mm)", num: true },
      { k: "d3", l: "Diámetro 3 (mm)", num: true }, { k: "h1", l: "Altura 1 (mm)", num: true },
      { k: "h2", l: "Altura 2 (mm)", num: true }, { k: "h3", l: "Altura 3 (mm)", num: true });
    return c.concat(W_CAMPOS);
  }

  function calcular(E) {
    const p = E.pu || {}, r = { avisos: [], metodo: p.metodo || "B", forma: p.forma || "cilindrica" };
    const rhoPar = Calc.num(p.densidadParafina);
    r.rhoPar = rhoPar;
    r.dets = [];
    (p.dets || []).forEach((t, i) => {
      const v = (k) => Calc.num(t[k]);
      const M = v("masa");
      if (M === null && v("mp") === null && v("d1") === null && v("l") === null) return;
      const q = { id: i + 1, nombre: (t.id || "").trim() || `E-${i + 1}`, M, V: null, rho: null, w: null };
      if (r.metodo === "A") {
        q.mp = v("mp"); q.msum = v("msum"); q.tagua = v("tagua");
        const ag = Calc.agua(q.tagua);
        q.rhoW = ag ? ag.rho : null;
        if (q.tagua !== null && !ag) r.avisos.push(`Espécimen ${q.nombre}: la temperatura del agua debe estar entre 15 y 30.9 °C (Tabla 128-2).`);
        if (M !== null && q.mp !== null && q.mp <= M) {
          // Mp = M + parafina: si no es mayor, la parafina daría un volumen negativo y una densidad falsa
          q.error = `La masa con parafina Mp (${F(q.mp)} g) debe ser mayor que la masa húmeda M (${F(M)} g): ` +
            "revise si están intercambiadas.";
          Calc.errorDatos(r, `Espécimen ${q.nombre}: ${q.error}`);
        } else if (M !== null && q.mp !== null && q.msum !== null && q.rhoW && rhoPar) {
          q.vTotal = (q.mp - q.msum) / q.rhoW;
          q.vPar = (q.mp - M) / rhoPar;
          q.V = q.vTotal - q.vPar;
        }
        if (!rhoPar) r.avisos.push("Ingrese la densidad de la parafina (Datos → Condiciones del ensayo).");
      } else if (r.forma === "prismatica") {
        q.l = v("l"); q.a = v("a"); q.h = v("h");
        if (q.l && q.a && q.h) q.V = q.l * q.a * q.h / 1000;
      } else {
        const ds = ["d1", "d2", "d3"].map(v).filter((x) => x !== null), hs = ["h1", "h2", "h3"].map(v).filter((x) => x !== null);
        q.ds = ds; q.hs = hs;
        q.D = Calc.promedio(ds); q.H = Calc.promedio(hs);
        if (q.D && q.H) q.V = Math.PI * q.D * q.D / 4 * q.H / 1000;
        if (ds.length && ds.length < 3 || hs.length && hs.length < 3)
          r.avisos.push(`Espécimen ${q.nombre}: se recomiendan tres lecturas de diámetro y de altura.`);
      }
      if (q.V !== null && q.V <= 0) {
        q.error = r.metodo === "A"
          ? `Volumen no válido: la parafina ocupa ${F(q.vPar, 1)} cm³ y el conjunto solo ${F(q.vTotal, 1)} cm³ ` +
            "(V espécimen = " + F(q.V, 1) + " cm³). Revise la masa con parafina Mp y la masa sumergida Msum."
          : "Volumen no válido: revise las dimensiones.";
        Calc.errorDatos(r, `Espécimen ${q.nombre}: ${q.error}`);
        q.V = null;
      }
      if (M !== null && q.V) { q.rho = M / q.V; q.gamma = q.rho * G; }
      q.m1 = v("m1"); q.m2 = v("m2"); q.m3 = v("m3");
      q.w = Calc.contenidoAgua(q.m1, q.m2, q.m3);
      if (q.rho !== null && q.w !== null) { q.rhoD = q.rho / (1 + q.w / 100); q.gammaD = q.rhoD * G; }
      r.dets.push(q);
    });
    const val = (k) => r.dets.map((q) => q[k]).filter((x) => x !== null && x !== undefined);
    r.prom = { rho: Calc.promedio(val("rho")), gamma: Calc.promedio(val("gamma")), w: Calc.promedio(val("w")),
      rhoD: Calc.promedio(val("rhoD")), gammaD: Calc.promedio(val("gammaD")) };
    if (r.dets.some((q) => q.rho !== null && q.w === null))
      r.avisos.push("Sin contenido de agua no se calculan la densidad ni el peso unitario secos.");
    return r;
  }

  ENSAYOS.peso = {
    id: "peso",
    nombre: "Peso unitario",
    descripcion: "Densidad y peso unitario total y seco de especímenes de suelo (medición directa o parafina).",
    cuadro: "Peso unitario",
    norma: "ASTM D7263",
    pie: "Peso unitario del suelo (referencia ASTM D7263; sin norma INV)",
    lineaNorma: "Densidad y peso unitario de especímenes de suelo · Sin norma INV: referencia ASTM D7263",
    archivo: "Peso_unitario",
    equipos: [
      ["balanza", "Balanza (sensibilidad 0.01 g)"],
      ["calibrador", "Calibrador (pie de rey)"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["balanzaHidro", "Balanza con canastilla para pesaje sumergido (método A)"],
      ["termometro", "Termómetro (método A)"],
    ],
    nuevo() {
      return { pu: { metodo: "B", forma: "cilindrica", densidadParafina: "0.90", dets: [{}] } };
    },
    condicionesHTML: `
      <label>Método
        <select data-k="pu.metodo" data-relistar><option value="B">B – medición directa</option><option value="A">A – parafina</option></select></label>
      <label>Forma del espécimen (método B)
        <select data-k="pu.forma" data-relistar><option value="cilindrica">Cilíndrica</option><option value="prismatica">Prismática</option></select></label>
      <label>Densidad de la parafina (g/cm³, método A)<input data-k="pu.densidadParafina" inputmode="decimal"></label>`,
    vistas: [
      { id: "v-pu", boton: "Ensayo", html: `
        <div class="tarjeta">
          <h2>Peso unitario del suelo</h2>
          <p class="ayuda">No existe norma INV para este ensayo; el cálculo sigue la norma ASTM D7263. El contenido de agua
            del espécimen se ingresa con M1 (recipiente), M2 (recipiente + suelo húmedo) y M3 (recipiente + suelo seco).</p>
        </div>
        <div data-lista="pu.dets"></div>` },
    ],
    listas: {
      "pu.dets": {
        titulo: "Espécimen",
        campos,
        linea(R, i) {
          const q = R.dets.find((x) => x.id === i + 1);
          if (q && q.error) return `Densidad: —<div class="aviso-linea">${esc(q.error)}</div>`;
          if (!q || q.rho === null) return "Densidad: —";
          return `V = ${F(q.V, 2)} cm³ · ρ = <b>${F(q.rho, 3)} g/cm³</b> · γ = <b>${F(q.gamma, 2)} kN/m³</b>` +
            (q.w !== null ? ` · w = ${F(q.w, 1)} % · γd = <b>${F(q.gammaD, 2)} kN/m³</b>` : "");
        },
      },
    },
    calcular,
    resultadosHTML(R) {
      const p = R.prom;
      return cifras([["γ (kN/m³)", F(p.gamma, 2)], ["γd (kN/m³)", F(p.gammaD, 2)], ["w (%)", F(p.w, 1)]]) +
        `<div class="tarjeta"><div class="detalle">Densidad total ρ = ${F(p.rho, 3)} g/cm³ · densidad seca ρd = ${F(p.rhoD, 3)} g/cm³` +
        `${R.dets.length > 1 ? " (promedio de " + R.dets.length + " especímenes)" : ""}</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => [
        ["Norma de referencia", "ASTM D7263 (no existe norma INV para este ensayo)"],
        ["Método", METODOS[r.metodo]],
        r.metodo === "A" ? ["Densidad de la parafina (g/cm³)", F(r.rhoPar, 3)] : ["Forma del espécimen", FORMAS[r.forma]],
      ],
      cuerpo(inf, d, r) {
        inf.seccion("Dimensiones, masas y volumen", 120);
        let filas;
        if (r.metodo === "A") {
          filas = [["Espécimen", "Masa húmeda M (g)", "Masa con parafina Mp (g)", "Masa sumergida Msum (g)",
            "T agua (°C)", "ρw (g/cm³)", "V total (cm³)", "V parafina (cm³)", "V espécimen (cm³)"]].concat(r.dets.map((q) => [
            q.nombre, F(q.M), F(q.mp), F(q.msum), F(q.tagua, 1), F(q.rhoW, 5), F(q.vTotal), F(q.vPar), F(q.V)]));
          inf.tabla([1, 1, 1, 1, 0.8, 0.9, 0.9, 0.9, 1], filas, { size: 7 });
          inf.parrafo("V total = (Mp − Msum) / ρw; V parafina = (Mp − M) / ρ parafina; V = V total − V parafina. " +
            "ρw según la temperatura del agua (Tabla 128-2 de la norma INV E-128-13).", { size: 8 });
        } else if (r.forma === "prismatica") {
          filas = [["Espécimen", "Largo (mm)", "Ancho (mm)", "Alto (mm)", "Masa húmeda M (g)", "Volumen V (cm³)"]].concat(
            r.dets.map((q) => [q.nombre, F(q.l), F(q.a), F(q.h), F(q.M), F(q.V)]));
          inf.tabla([1.2, 1, 1, 1, 1, 1], filas);
        } else {
          filas = [["Espécimen", "Diámetros (mm)", "Diámetro prom. D (mm)", "Alturas (mm)", "Altura prom. H (mm)",
            "Masa húmeda M (g)", "Volumen V (cm³)"]].concat(r.dets.map((q) => [q.nombre, (q.ds || []).map((x) => F(x)).join(" / "),
            F(q.D), (q.hs || []).map((x) => F(x)).join(" / "), F(q.H), F(q.M), F(q.V)]));
          inf.tabla([1, 1.5, 0.9, 1.5, 0.9, 0.9, 0.9], filas, { size: 7.5 });
          inf.parrafo("V = π · D² / 4 · H, con D y H como promedio de las lecturas.", { size: 8 });
        }
        inf.seccion("Contenido de agua y peso unitario", 120);
        filas = [["Espécimen", "M1* (g)", "M2* (g)", "M3* (g)", "w (%)", "ρ (g/cm³)", "γ (kN/m³)", "ρd (g/cm³)",
          "γd (kN/m³)"]].concat(r.dets.map((q) => [q.nombre, F(q.m1), F(q.m2), F(q.m3), F(q.w, 1), F(q.rho, 3),
          F(q.gamma, 2), F(q.rhoD, 3), F(q.gammaD, 2)]));
        inf.tabla([1, 0.8, 0.8, 0.8, 0.7, 0.9, 0.9, 0.9, 0.9], filas, { sinEspacio: true });
        PDF.notaMasas(inf, "INV E-122-13");
        inf.parrafo("ρ = M / V; γ = 9.80665 · ρ; ρd = ρ / (1 + w/100); γd = 9.80665 · ρd.", { size: 8 });
      },
      resumen(d, r) {
        const p = r.prom, n = r.dets.length > 1 ? " (promedio)" : "";
        return [[`Densidad total, ρ (g/cm³)${n}`, F(p.rho, 3)], [`Peso unitario total, γ (kN/m³)${n}`, F(p.gamma, 2)],
          [`Contenido de agua, w (%)${n}`, F(p.w, 1)], [`Densidad seca, ρd (g/cm³)${n}`, F(p.rhoD, 3)],
          [`Peso unitario seco, γd (kN/m³)${n}`, F(p.gammaD, 2)]];
      },
    },
    resumenCorto: (R) => (R.prom.gamma === null ? "Sin datos" : `γ = ${F(R.prom.gamma, 2)} kN/m³` +
      (R.prom.gammaD !== null ? ` · γd = ${F(R.prom.gammaD, 2)} kN/m³` : "")),
  };
})();
