// Límites de consistencia: INV E-125-13 (límite líquido) e INV E-126-13 (límite plástico e IP).
"use strict";

(() => {
  const F = Calc.fmt;
  const PREPARACION = { humeda: "Vía húmeda", seca: "Vía seca" };
  const PROC_LP = { manual: "Manual", aparato: "Con aparato de enrollamiento" };
  const MASAS = [{ k: "m1", l: "M1 (g)", num: true }, { k: "m2", l: "M2 (g)", num: true }, { k: "m3", l: "M3 (g)", num: true }];
  const AYUDA_M = '<p class="ayuda">M1: recipiente · M2: recipiente + suelo húmedo · M3: recipiente + suelo seco (g)</p>';

  function lineaTanteo(lista, conLLN) {
    return (R, i) => {
      const t = (R[lista] || []).find((x) => x.id === i + 1);
      if (!t || t.w === null) return "Contenido de agua: —";
      let s = `Contenido de agua w = <b>${F(t.w, 1)} %</b>`;
      if (conLLN && R.metodo === "B" && t.golpes) s += ` · LL<sub>N</sub> = ${F(t.w * Math.pow(t.golpes / 25, 0.121), 1)} %`;
      if (conLLN && R.rechazo && R.rechazo.tanteo === t.id) s += '<div class="rechazo">Repetir este tanteo</div>';
      return s;
    };
  }

  ENSAYOS.limites = {
    id: "limites",
    nombre: "Límites de consistencia",
    descripcion: "Límite líquido, límite plástico e índice de plasticidad, con la carta de Casagrande.",
    cuadro: "Límites de consistencia",
    norma: "INV E-125/126-13",
    pie: "Límites de consistencia (INV E-125-13 e INV E-126-13)",
    lineaNorma: "Límite líquido (INV E-125-13), límite plástico e índice de plasticidad (INV E-126-13) · INVIAS",
    archivo: "Limites",
    equipos: [
      ["cazuela", "Aparato de límite líquido (cazuela de Casagrande)"],
      ["ranurador", "Ranurador"],
      ["balanza", "Balanza (sensibilidad 0.01 g)"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
      ["placa", "Placa de vidrio esmerilado (límite plástico)"],
      ["varilla", "Varilla de comparación de 3.2 mm"],
    ],
    nuevo() {
      const v = () => ({ recipiente: "", golpes: "", m1: "", m2: "", m3: "" });
      return {
        ll: { metodo: "A", np: false, tanteos: [v(), v(), v()] },
        lp: { np: false, tanteos: [v(), v()] },
        extra: { preparacion: "humeda", procedimientoLP: "manual" },
      };
    },
    condicionesHTML: `
      <label>Preparación de la muestra
        <select data-k="extra.preparacion"><option value="humeda">Vía húmeda</option><option value="seca">Vía seca</option></select></label>
      <label>Método del límite líquido
        <select data-k="ll.metodo"><option value="A">A – multipunto (curva de fluidez)</option><option value="B">B – un punto</option></select></label>
      <label>Procedimiento del límite plástico
        <select data-k="extra.procedimientoLP"><option value="manual">Manual</option><option value="aparato">Con aparato de enrollamiento</option></select></label>`,
    vistas: [
      { id: "v-ll", boton: "LL", html: `
        <div class="tarjeta">
          <h2>Límite líquido – INV E-125-13</h2>
          <p class="ayuda" id="ayuda-ll"></p>
          <label class="check"><input type="checkbox" data-k="ll.np"> No se pudo determinar (suelo no plástico, NP)</label>
          ${AYUDA_M}
        </div>
        <div id="control-ll"></div>
        <div data-lista="ll.tanteos"></div>
        <div class="tarjeta"><div id="g-fluidez-mini" class="grafica"></div></div>` },
      { id: "v-lp", boton: "LP", html: `
        <div class="tarjeta">
          <h2>Límite plástico – INV E-126-13</h2>
          <p class="ayuda">Dos tanteos con rollos de 3.2 mm. Si difieren más de 1.4 puntos, la norma pide repetir.</p>
          <label class="check"><input type="checkbox" data-k="lp.np"> No se pudo determinar (NP)</label>
          ${AYUDA_M}
        </div>
        <div data-lista="lp.tanteos"></div>` },
    ],
    listas: {
      "ll.tanteos": {
        titulo: "Tanteo",
        campos: [{ k: "recipiente", l: "Recipiente N°" }, { k: "golpes", l: "Golpes, N", num: true }].concat(MASAS),
        linea: lineaTanteo("tanteosLL", true),
      },
      "lp.tanteos": {
        titulo: "Tanteo",
        campos: [{ k: "recipiente", l: "Recipiente N°" }].concat(MASAS),
        linea: lineaTanteo("tanteosLP", false),
      },
    },
    calcular: (E) => Calc.calcular(E),
    alActualizar(R) {
      const ay = document.getElementById("ayuda-ll");
      if (ay) ay.textContent = R.metodo === "A"
        ? "Método A: al menos tres tanteos, uno en cada intervalo de 25–35, 20–30 y 15–25 golpes. El tanteo con menos " +
          `golpes debe tener el mayor contenido de agua y la curva de fluidez debe tener R² ≥ ${Calc.R2_MIN.toFixed(2)}.`
        : "Método B: dos tanteos entre 20 y 30 golpes que no difieran en más de dos golpes.";
      const c = document.getElementById("control-ll");
      if (c) c.innerHTML = R.rechazo ? `<div class="rechazo grande">${esc(R.rechazo.mensaje)}</div>` : "";
      const g = document.getElementById("g-fluidez-mini");
      if (g) g.innerHTML = R.metodo === "A" ? svgFluidez(R) : "";
    },
    resultadosHTML(R) {
      const np = R.np, ex = [];
      if (R.llExacto !== null) ex.push(`LL calculado = ${F(R.llExacto, 1)} %`);
      if (R.lpExacto !== null) ex.push(`LP calculado = ${F(R.lpExacto, 1)} %`);
      if (R.indiceFlujo !== null) ex.push(`Índice de flujo Fw = ${F(R.indiceFlujo)}`);
      if (R.indiceTenacidad !== null) ex.push(`Índice de tenacidad Tw = ${F(R.indiceTenacidad)}`);
      const clasif = R.clasif
        ? `${esc(R.clasif.simbolo)} — ${esc(R.clasif.nombre)}<small>${R.clasif.zona ? "Carta de plasticidad: " + esc(R.clasif.zona) : ""}</small>`
        : "Ingrese los tanteos de LL y LP para ubicar el material en la carta de plasticidad.";
      return (R.rechazo ? `<div class="rechazo grande">Ensayo no aceptado. ${esc(R.rechazo.mensaje)}</div>` : "") +
        cifras([["LL", np ? "NP" : F(R.ll, 0)], ["LP", np ? "NP" : F(R.lp, 0)], ["IP", np ? "NP" : F(R.ip, 0)]]) +
        `<div class="tarjeta"><div class="clasif">${clasif}</div><div class="detalle">${ex.join(" · ")}</div></div>` +
        `<div class="tarjeta"><div class="grafica">${svgCasagrande(R)}</div></div>` +
        (R.metodo === "A" ? `<div class="tarjeta"><div class="grafica">${svgFluidez(R)}</div></div>` : "");
    },
    pdf: {
      condiciones: (d, r) => [
        ["Preparación de la muestra", PREPARACION[(d.extra || {}).preparacion] || "—"],
        ["Método para el límite líquido", Calc.METODOS[r.metodo] || "—"],
        ["Procedimiento del límite plástico", PROC_LP[(d.extra || {}).procedimientoLP] || "—"],
        ["Material ensayado", "Fracción que pasa el tamiz de 425 μm (No. 40)"],
      ],
      cuerpo(inf, d, r) {
        inf.seccion("Límite líquido (INV E-125-13)", 120);
        const B = r.metodo === "B";
        const encLL = ["Tanteo", "Recipiente N°", "Golpes N", "M1* (g)", "M2* (g)", "M3* (g)", "Agua M2 − M3 (g)",
          "Suelo seco M3 − M1 (g)", "Contenido de agua w (%)"].concat(B ? ["LL_N (%)"] : []);
        const filasLL = [encLL].concat(r.tanteosLL.map((t) => [t.id, t.recipiente || "—", F(t.golpes, 0), F(t.m1),
          F(t.m2), F(t.m3), F(t.agua), F(t.seco), F(t.w, 1)].concat(B ? [F(t.llN, 1)] : [])));
        if (d.ll && d.ll.np) filasLL.push(["NP", "", "", "", "", "", "", "", "No determinable"].concat(B ? [""] : []));
        inf.tabla([0.7, 0.9, 0.8, 0.9, 0.9, 0.9, 1.1, 1.2, 1].concat(B ? [0.9] : []), filasLL, { sinEspacio: true });
        PDF.notaMasas(inf);
        if (B) inf.parrafo("LL_N = w_N (N / 25)^0.121 (fórmula 125.2). El límite líquido es el promedio de los tanteos, " +
          "redondeado al entero más cercano (numeral 13.3).", { size: 8 });
        else {
          inf.parrafo("El límite líquido es el contenido de agua correspondiente a 25 golpes sobre la curva de fluidez, recta " +
            "ajustada por mínimos cuadrados en escala semilogarítmica (numerales 11.2 y 11.3), redondeada al entero más " +
            "cercano.", { size: 8 });
          inf.figura((g, w, h) => graficaFluidez(g, r, w, h), 520, 300, 270);
        }

        inf.seccion("Límite plástico (INV E-126-13)", 110);
        const filasLP = [["Tanteo", "Recipiente N°", "M1* (g)", "M2* (g)", "M3* (g)", "Agua M2 − M3 (g)",
          "Suelo seco M3 − M1 (g)", "Contenido de agua w (%)"]].concat(r.tanteosLP.map((t) => [t.id, t.recipiente || "—",
          F(t.m1), F(t.m2), F(t.m3), F(t.agua), F(t.seco), F(t.w, 1)]));
        if (d.lp && d.lp.np) filasLP.push(["NP", "", "", "", "", "", "", "No determinable"]);
        inf.tabla([0.7, 0.9, 0.9, 0.9, 0.9, 1.1, 1.2, 1], filasLP, { sinEspacio: true });
        PDF.notaMasas(inf);
        inf.parrafo("El límite plástico es el promedio de los contenidos de agua de los dos tanteos, redondeado al entero " +
          "más cercano (numeral 9.1); IP = LL − LP (fórmula 126.1).", { size: 8 });

        inf.seccion("Carta de plasticidad", 360);
        inf.figura((g, w, h) => graficaCasagrande(g, r, w, h), 520, 340, 320);
        if (r.clasif && r.clasif.simbolo !== "NP")
          inf.parrafo(`La fracción fina se ubica ${r.clasif.zona}, en la zona ${r.clasif.simbolo}: ` +
            `${r.clasif.nombre.toLowerCase()}.`);
      },
      resumen(d, r) {
        const np = r.np;
        const filas = [
          ["Límite líquido calculado (%)", np ? "NP" : F(r.llExacto, 1)],
          ["Límite líquido, LL (%) — redondeado al entero (numeral 11.3)", np ? "NP" : F(r.ll, 0)],
          ["Límite plástico calculado (%)", np ? "NP" : F(r.lpExacto, 1)],
          ["Límite plástico, LP (%) — redondeado al entero (numeral 9.1)", np ? "NP" : F(r.lp, 0)],
          ["Índice de plasticidad, IP (%)", np ? "NP" : F(r.ip, 0)]];
        if (r.indiceFlujo !== null) filas.push(["Índice de flujo, Fw", F(r.indiceFlujo)]);
        if (r.indiceTenacidad !== null) filas.push(["Índice de tenacidad, Tw = IP / Fw", F(r.indiceTenacidad)]);
        if (r.clasif) filas.push(["Ubicación en la carta de plasticidad", `${r.clasif.simbolo} — ${r.clasif.nombre}`]);
        return filas;
      },
    },
    resumenCorto: (R) => (R.np ? "NP" : `LL ${F(R.ll, 0)} · LP ${F(R.lp, 0)} · IP ${F(R.ip, 0)}`) +
      (R.clasif ? ` · ${R.clasif.simbolo}` : "") +
      (R.rechazo ? (R.rechazo.tipo === "punto" ? ` · REPETIR TANTEO ${R.rechazo.tanteo}` : " · REPETIR ENSAYO") : ""),
  };
})();
