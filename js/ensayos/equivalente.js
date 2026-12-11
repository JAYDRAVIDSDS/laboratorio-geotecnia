// Equivalente de arena de suelos y agregados finos: INV E-133-13.
"use strict";

(() => {
  const F = Calc.fmt;
  const UNIDADES = { pulg: { grad: 0.1, pie: 10, texto: "pulgadas", corto: "pulg" }, mm: { grad: 2.5, pie: 254, texto: "mm", corto: "mm" } };
  const PROC = { A: "Procedimiento A (numeral 8.4.1)", B: "Procedimiento B – material humedecido (numeral 8.4.2)" };
  const AGIT = { mecanico: "Agitador mecánico", manual: "Agitador manual", mano: "Método manual" };
  // Elevar al múltiplo superior (con tolerancia para valores exactos)
  const techo = (x, paso = 1) => Math.ceil(Math.round(x / paso * 1e9) / 1e9) * paso;

  function calcular(E) {
    const e = E.ea || {}, u = UNIDADES[e.unidad] || UNIDADES.pulg;
    const r = { avisos: [], u, restada: e.restada !== false };
    r.dets = [];
    (e.dets || []).forEach((t, i) => {
      const arcilla = Calc.num(t.arcilla), arena = Calc.num(t.arena), tiempo = Calc.num(t.tiempo);
      if (arcilla === null && arena === null) return;
      const q = { id: i + 1, arcillaLeida: arcilla, arenaLeida: arena, tiempo, arcilla: null, arena: null, ea: null, eaEntero: null };
      // Lecturas a la graduación inmediatamente superior (numeral 10.12)
      if (arcilla !== null) q.arcilla = techo(arcilla, u.grad);
      if (arena !== null) q.arena = techo(r.restada ? arena : arena - u.pie, u.grad);   // lectura de arena: indicador − 254 mm (10.11.2)
      if (q.arcilla && q.arena !== null) {
        q.ea = Math.round(q.arena / q.arcilla * 1000) / 10;                       // a la décima (11.1)
        q.eaEntero = techo(q.ea);                                                 // entero superior (11.2)
        if (q.arena > q.arcilla) Calc.errorDatos(r, `Probeta ${q.id}: la lectura de arena es mayor que la de arcilla; revise las lecturas.`);
      }
      if (tiempo !== null && tiempo > 30)
        r.avisos.push(`Probeta ${q.id}: la sedimentación tomó ${F(tiempo, 0)} min (> 30 min); la norma pide repetir el ensayo con ` +
          "tres especímenes (numeral 10.10.1).");
      r.dets.push(q);
    });
    const enteros = r.dets.filter((q) => q.eaEntero !== null).map((q) => q.eaEntero);
    r.promedioExacto = Calc.promedio(enteros);
    r.ea = r.promedioExacto === null ? null : techo(r.promedioExacto);           // promedio al entero superior (11.3)
    if (enteros.length >= 2) {
      const rango = Math.max(...enteros) - Math.min(...enteros), lim = r.ea > 80 ? 4.2 : 8.2;
      if (rango > lim) r.avisos.push(`Las determinaciones difieren ${rango} puntos, más que el límite de repetibilidad de un ` +
        `operador (${lim}, numeral 12.1.1).`);
    }
    r.temp = Calc.num(e.tempSolucion);
    if (r.temp !== null && Math.abs(r.temp - 22) > 3)
      r.avisos.push(`La solución de trabajo estaba a ${F(r.temp, 1)} °C; la norma exige 22 ± 3 °C (numeral 5.1).`);
    return r;
  }

  ENSAYOS.equivalente = {
    id: "equivalente",
    nombre: "Equivalente de arena",
    descripcion: "Equivalente de arena de suelos y agregados finos (lecturas de arcilla y arena).",
    cuadro: "Equivalente de arena",
    norma: "INV E-133-13",
    pie: "Equivalente de arena de suelos y agregados finos (INV E-133-13)",
    lineaNorma: "Equivalente de arena de suelos y agregados finos (INV E-133-13) · INVIAS",
    archivo: "Equivalente_arena",
    equipos: [
      ["probetas", "Cilindros graduados (probetas)"],
      ["pieLectura", "Dispositivo para lectura de arena (pie)"],
      ["agitador", "Agitador (mecánico o manual)"],
      ["irrigador", "Tubo irrigador y sifón"],
      ["termometro", "Termómetro"],
      ["cronometro", "Cronómetro"],
      ["balanza", "Balanza"],
      ["horno", "Horno de secado (110 ± 5 °C)"],
    ],
    nuevo() {
      return { ea: { unidad: "pulg", restada: true, procedimiento: "A", agitacion: "mecanico", tempSolucion: "", dets: [{}, {}, {}] } };
    },
    condicionesHTML: `
      <label>Preparación de la muestra
        <select data-k="ea.procedimiento"><option value="A">Procedimiento A</option><option value="B">Procedimiento B</option></select></label>
      <label>Método de agitación
        <select data-k="ea.agitacion"><option value="mecanico">Agitador mecánico</option><option value="manual">Agitador manual</option><option value="mano">Método manual</option></select></label>
      <label>Unidad de las lecturas
        <select data-k="ea.unidad"><option value="pulg">Pulgadas</option><option value="mm">Milímetros</option></select></label>
      <label>Temperatura de la solución de trabajo (°C)<input data-k="ea.tempSolucion" inputmode="decimal"></label>
      <label class="check ancho"><input type="checkbox" data-k="ea.restada"> La lectura de arena ya tiene restados los 10" (254 mm) del indicador</label>`,
    vistas: [
      { id: "v-ea", boton: "Ensayo", html: `
        <div class="tarjeta">
          <h2>Equivalente de arena – INV E-133-13</h2>
          <p class="ayuda">Material que pasa el tamiz de 4.75 mm (No. 4). Lectura de arcilla: nivel superior de la suspensión a los
            20 min. Lectura de arena: nivel del indicador menos 10" (254 mm). Las lecturas se llevan a la graduación superior
            de 0.1" (2.5 mm).</p>
        </div>
        <div data-lista="ea.dets"></div>` },
    ],
    listas: {
      "ea.dets": {
        titulo: "Probeta",
        compacto: true,
        campos: [{ k: "arcilla", l: "Lectura de arcilla", num: true }, { k: "arena", l: "Lectura de arena", num: true },
          { k: "tiempo", l: "Sedimentación (min)", num: true }],
        linea(R, i) {
          const q = R.dets.find((x) => x.id === i + 1);
          return !q || q.ea === null ? "" : `Arcilla ${F(q.arcilla, 1)} · arena ${F(q.arena, 1)} → EA = ${F(q.ea, 1)} → <b>${q.eaEntero}</b>`;
        },
      },
    },
    calcular,
    resultadosHTML(R) {
      return cifras([["Equivalente de arena", R.ea === null ? "—" : String(R.ea)]]) +
        `<div class="tarjeta"><ul class="lista-simple">${R.dets.map((q) => `<li>Probeta ${q.id}: ${F(q.ea, 1)} → <b>${F(q.eaEntero, 0)}</b></li>`)
          .join("")}</ul><div class="detalle">Cada EA se eleva al entero superior y el promedio también (numerales 11.2 y 11.3).</div></div>`;
    },
    pdf: {
      condiciones: (d, r) => {
        const e = d.ea || {};
        return [
          ["Material ensayado", "Fracción que pasa el tamiz de 4.75 mm (No. 4)"],
          ["Preparación de la muestra", PROC[e.procedimiento] || "—"],
          ["Método de agitación", AGIT[e.agitacion] || "—"],
          ["Temperatura de la solución de trabajo (°C)", F(r.temp, 1)],
          ["Unidad de las lecturas", r.u.texto],
        ];
      },
      cuerpo(inf, d, r) {
        inf.seccion("Lecturas y cálculos (INV E-133-13)", 110);
        const u = r.u.corto;
        inf.tabla([0.8, 1, 1, 1, 1, 1.1, 1], [["Probeta", `Lectura de arcilla (${u})`, `Lectura de arena (${u})`,
          "Sedimentación (min)", `Arcilla anotada (${u})`, "EA = arena / arcilla × 100", "EA (entero superior)"]].concat(
          r.dets.map((q) => [q.id, F(q.arcillaLeida, 2), F(q.arenaLeida, 2), F(q.tiempo, 0), F(q.arcilla, 1), F(q.ea, 1), F(q.eaEntero, 0)]),
          [["Promedio", "", "", "", "", F(r.promedioExacto, 2), F(r.ea, 0)]]), { size: 7.5 });
        inf.parrafo(`Las lecturas se anotan en la graduación inmediatamente superior (${r.u.grad} ${u}, numeral 10.12)` +
          (r.restada ? "; la lectura de arena registrada ya descuenta los 254 mm (10\") del indicador (10.11.2)." :
            `; a la lectura del indicador se le restan ${r.u.pie} ${u} (10.11.2).`) +
          " EA = lectura de arena / lectura de arcilla × 100 (fórmula 133.1) a la décima, elevado al entero superior; el promedio " +
          "de los enteros también se eleva al entero superior (numerales 11.2 y 11.3).", { size: 8 });
      },
      resumen(d, r) {
        return r.dets.map((q) => [`Equivalente de arena, probeta ${q.id}`, F(q.eaEntero, 0)])
          .concat([["Equivalente de arena, EA (promedio, entero superior)", F(r.ea, 0)]]);
      },
    },
    resumenCorto: (R) => (R.ea === null ? "Sin datos" : `EA = ${R.ea}`),
  };
})();
