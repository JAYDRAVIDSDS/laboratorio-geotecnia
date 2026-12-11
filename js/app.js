// Interfaz de la aplicación: inicio, captura de datos por ensayo, cálculo en vivo, ensayos guardados e informe PDF.
"use strict";

const CLAVE_ENSAYOS = "lab20_ensayos", CLAVE_BORRADOR = "lab20_borrador", CLAVE_CONFIG = "lab20_config";
const leerLS = (k, def) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch { return def; } };
const escribirLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const hoy = () => new Date().toISOString().slice(0, 10);
const $ = (s) => document.querySelector(s);
const copia = (o) => JSON.parse(JSON.stringify(o));

let E = null, MOD = null, R = null;

// Los ensayos guardados antes de tener varios ensayos son de límites
function normalizar(e) { if (e && !e.tipo) e.tipo = "limites"; return e; }

function ensayoNuevo(tipo, base) {
  const cfg = leerLS(CLAVE_CONFIG, {});
  const e = {
    id: "e" + Date.now(), tipo,
    info: base ? { ...base.info, fechaEnsayo: hoy(), fechaInforme: hoy() } : { fechaEnsayo: hoy(), fechaInforme: hoy() },
    personal: base ? { ...base.personal } : { ...(cfg.personal || {}) },
    equipos: { ...(cfg.equipos || {}) },
    extra: base ? { humedadRelativa: base.extra.humedadRelativa, temperatura: base.extra.temperatura } : {},
  };
  const esp = ENSAYOS[tipo].nuevo();
  Object.entries(esp).forEach(([k, v]) => { if (k === "extra") Object.assign(e.extra, v); else e[k] = v; });
  return e;
}

// ------------------------------------------------------------------ acceso por ruta "a.b.0.c"
function obtener(ruta, o = E) { return ruta.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o); }
function fijar(ruta, valor) {
  const p = ruta.split("."), ult = p.pop();
  let o = E;
  p.forEach((k) => { if (o[k] == null) o[k] = {}; o = o[k]; });
  o[ult] = valor;
}

// ------------------------------------------------------------------ navegación
function mostrar(id) {
  document.querySelectorAll(".vista").forEach((v) => v.classList.toggle("activa", v.id === id));
  document.querySelectorAll("#pestanas button").forEach((b) => b.classList.toggle("activa", b.dataset.v === id));
  document.body.dataset.vista = id;
  if (id === "v-inicio") pintarInicio();
  window.scrollTo(0, 0);
}

function construirNavegacion() {
  const botones = [["v-inicio", "Inicio"]];
  if (MOD) botones.push(["v-datos", "Datos"], ...MOD.vistas.map((v) => [v.id, v.boton]), ["v-res", "Resultados"]);
  $("#pestanas").style.gridTemplateColumns = `repeat(${botones.length}, 1fr)`;
  $("#pestanas").innerHTML = botones.map(([id, t]) => `<button data-v="${id}">${esc(t)}</button>`).join("");
}

// ------------------------------------------------------------------ pantallas del ensayo
function specDe(ruta) { return MOD.listas[ruta] || MOD.listas[ruta.replace(/\.\d+\./g, ".*.")]; }

function construirListas() {
  document.querySelectorAll("[data-lista]").forEach((cont) => {
    const ruta = cont.dataset.lista, spec = specDe(ruta);
    if (!Array.isArray(obtener(ruta))) fijar(ruta, []);
    const items = obtener(ruta);
    const campos = typeof spec.campos === "function" ? spec.campos(E) : spec.campos;
    // c.opciones: [[valor, texto], ...] convierte el campo en una lista desplegable
    const entrada = (c, i, it) => c.opciones
      ? `<select data-k="${ruta}.${i}.${c.k}" aria-label="${esc(c.l)} ${i + 1}">` +
        c.opciones.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("") + "</select>"
      : `<input data-k="${ruta}.${i}.${c.k}"${c.num ? ' inputmode="decimal"' : ""} value="${esc(it[c.k])}"` +
        ` aria-label="${esc(c.l)} ${i + 1}">`;
    const boton = `<div class="acciones"><button class="secundario" data-agregar="${ruta}">+ Agregar ${esc(spec.titulo.toLowerCase())}</button></div>`;
    if (spec.compacto) {
      // Tabla compacta: una fila por lectura
      const cols = `grid-template-columns: 2.2em repeat(${campos.length}, minmax(0, 1fr)) 2em`;
      cont.innerHTML = `<div class="tarjeta compacta"><div class="fila enc" style="${cols}"><span>#</span>` +
        campos.map((c) => `<span>${esc(c.l)}</span>`).join("") + "<span></span></div>" +
        items.map((it, i) => `<div class="fila" style="${cols}"><span>${i + 1}</span>${campos.map((c) => entrada(c, i, it)).join("")}` +
          `<button class="quitar x" data-quitar="${ruta}" data-i="${i}" aria-label="Quitar ${i + 1}">×</button></div>` +
          (spec.linea ? `<div class="w mini" data-linea="${ruta}" data-i="${i}"></div>` : "")).join("") + `</div>` + boton;
      return;
    }
    cont.innerHTML = items.map((it, i) => `<div class="tarjeta tanteo">
        <div class="cab"><b>${esc(spec.titulo)} ${i + 1}</b><button class="quitar" data-quitar="${ruta}" data-i="${i}">Quitar</button></div>
        <div class="rejilla">${campos.map((c) => `<label>${esc(c.l)}${entrada(c, i, it)}</label>`).join("")}</div>
        <div class="w" data-linea="${ruta}" data-i="${i}"></div>
      </div>`).join("") + boton;
  });
}

function volcar() {
  document.querySelectorAll("[data-k]").forEach((el) => {
    const v = obtener(el.dataset.k);
    if (el.type === "checkbox") el.checked = !!v;
    else el.value = v ?? "";
  });
}

function construirVistas() {
  if (MOD.preparar) MOD.preparar(E);
  const activa = document.querySelector(".vista.activa");
  $("#vistas-ensayo").innerHTML = MOD.vistas.map((v) =>
    `<section id="${v.id}" class="vista">${typeof v.html === "function" ? v.html(E) : v.html}</section>`).join("");
  if (activa && document.getElementById(activa.id)) document.getElementById(activa.id).classList.add("activa");
}

// Tras agregar o quitar elementos: las pantallas que dependen de los datos se vuelven a construir
function reconstruir() {
  const y = window.scrollY;
  if (MOD.vistas.some((v) => typeof v.html === "function")) construirVistas();
  construirListas(); volcar(); recalcular();
  window.scrollTo(0, y);
}

function abrirEnsayo(e, vista = "v-datos") {
  E = normalizar(e);
  MOD = ENSAYOS[E.tipo];
  $("#subtitulo").textContent = `${MOD.nombre} · ${MOD.norma}`;
  $("#condiciones").innerHTML = MOD.condicionesHTML;
  $("#equipos").innerHTML = MOD.equipos.map(([k, n]) =>
    `<label>${esc(n)}<input data-k="equipos.${k}" placeholder="Código"></label>`).join("");
  construirVistas();
  construirListas();
  construirNavegacion();
  volcar();
  recalcular();
  mostrar(vista);
}

// ------------------------------------------------------------------ cálculo en vivo
const SOPORTE = "Reporte este ensayo al ingeniero de soporte para analizar un posible trabajo no conforme.";

// Cálculo protegido: si falla con los datos ingresados, el ensayo queda marcado como error y la app no se detiene
function calcularSeguro(mod, e) {
  try { return mod.calcular(e); } catch (err) {
    console.error(err);
    return { avisos: [], falla: true, errores: [`El cálculo no se pudo completar con los datos ingresados (${err.message}).`] };
  }
}

// Motivos para reportar al ingeniero de soporte: datos imposibles, falla del cálculo o ensayo rechazado por el control
function problemas(res) {
  const p = [...(res.errores || [])];
  if (res.rechazo) p.push("El control de calidad no aceptó el ensayo: " + res.rechazo.mensaje);
  return p;
}

function pintarSoporte() {
  const p = problemas(R), el = $("#soporte");
  el.hidden = !p.length;
  el.innerHTML = p.length ? `<b>Error en los datos del ensayo</b>
    <ul>${p.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
    <p>Revise si es un error de digitación. ${SOPORTE} No se puede generar el informe mientras el error persista.</p>` : "";
}

function recalcular() {
  if (!MOD) return;
  R = calcularSeguro(MOD, E);
  pintarSoporte();
  escribirLS(CLAVE_BORRADOR, E);
  if (R.falla) { $("#res").innerHTML = ""; $("#r-avisos").innerHTML = ""; return; }
  document.querySelectorAll("[data-linea]").forEach((el) => {
    const spec = specDe(el.dataset.linea);
    el.innerHTML = spec.linea ? spec.linea(R, Number(el.dataset.i), el.dataset.linea) : "";
  });
  if (MOD.alActualizar) MOD.alActualizar(R);
  $("#res").innerHTML = MOD.resultadosHTML(R);
  $("#r-avisos").innerHTML = R.avisos.length ? R.avisos.map((a) => `<li>${esc(a)}</li>`).join("")
    : "<li class=\"ok\">Sin observaciones de la norma.</li>";
}

// ------------------------------------------------------------------ eventos
document.addEventListener("input", (ev) => {
  const k = ev.target.dataset && ev.target.dataset.k;
  if (!k || !E) return;
  fijar(k, ev.target.type === "checkbox" ? ev.target.checked : ev.target.value);
  // Un mismo dato puede estar en dos pantallas (p. ej. el código del hidrómetro): se mantienen iguales
  document.querySelectorAll(`[data-k="${k}"]`).forEach((el) => { if (el !== ev.target && el.type !== "checkbox") el.value = ev.target.value; });
  recalcular();
});
document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (!E || !t.dataset || !t.dataset.k || !(t.tagName === "SELECT" || t.type === "checkbox")) return;
  fijar(t.dataset.k, t.type === "checkbox" ? t.checked : t.value);
  if (t.hasAttribute("data-relistar")) { construirVistas(); construirListas(); volcar(); }
  recalcular();
});
document.addEventListener("click", (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  if (b.dataset.v) mostrar(b.dataset.v);
  else if (b.dataset.agregar) {
    const lista = obtener(b.dataset.agregar), spec = specDe(b.dataset.agregar);
    lista.push(spec.nuevo ? spec.nuevo(lista.length, b.dataset.agregar) : {});
    reconstruir();
  } else if (b.dataset.quitar) {
    const lista = obtener(b.dataset.quitar);
    if (lista.length <= 1) return aviso("Debe quedar al menos uno.");
    lista.splice(Number(b.dataset.i), 1);
    reconstruir();
  } else if (b.dataset.nuevo) {
    let base = null;
    if (E && (E.info.muestra || E.info.proyecto) &&
      confirm(`¿Usar la identificación de la muestra actual (${E.info.muestra || E.info.proyecto}) para el ensayo nuevo?`)) base = E;
    abrirEnsayo(ensayoNuevo(b.dataset.nuevo, base));
  } else if (b.dataset.continuar !== undefined) abrirEnsayo(E, "v-datos");
  else if (b.dataset.abrir) {
    abrirEnsayo(copia(leerLS(CLAVE_ENSAYOS, {})[b.dataset.abrir]));
    aviso("Ensayo abierto.");
  } else if (b.dataset.borrar && confirm("¿Eliminar este ensayo del dispositivo?")) {
    const todos = leerLS(CLAVE_ENSAYOS, {});
    delete todos[b.dataset.borrar];
    escribirLS(CLAVE_ENSAYOS, todos);
    pintarInicio();
  }
});

function aviso(t) {
  const el = $("#aviso");
  el.textContent = t; el.classList.add("ver");
  clearTimeout(aviso.t); aviso.t = setTimeout(() => el.classList.remove("ver"), 2600);
}

// ------------------------------------------------------------------ inicio y guardados
function pintarInicio() {
  $("#tipos").innerHTML = Object.values(ENSAYOS).map((m) => `<div class="tarjeta item">
      <div><b>${esc(m.nombre)}</b><div class="det">${esc(m.norma === "ASTM D7263" ? "Sin norma INV (ref. ASTM D7263)" : m.norma)}</div>
      <div class="det">${esc(m.descripcion)}</div></div>
      <div class="botones"><button class="principal" data-nuevo="${m.id}">Nuevo</button></div></div>`).join("");
  $("#continuar").innerHTML = E && MOD ? `<div class="tarjeta item destacado"><div><b>Ensayo en curso: ${esc(MOD.nombre)}</b>
      <div class="det">Informe ${esc(E.info.informe || "s/n")} · Muestra ${esc(E.info.muestra || "s/n")}</div></div>
      <div class="botones"><button class="principal" data-continuar>Continuar</button></div></div>` : "";
  const todos = Object.values(leerLS(CLAVE_ENSAYOS, {})).map(normalizar)
    .sort((a, b) => (b.actualizado || "").localeCompare(a.actualizado || ""));
  $("#lista").innerHTML = todos.length ? todos.map((e) => {
    const m = ENSAYOS[e.tipo];
    let res = "";
    const c = calcularSeguro(m, e);
    try { res = c.falla ? "" : m.resumenCorto(c); } catch { res = ""; }
    if ((c.errores || []).length) res += (res ? " · " : "") + "ERROR EN LOS DATOS: reportar al ingeniero de soporte";
    return `<div class="tarjeta item"><div><b>${esc(m.nombre)}</b>
      <div class="det">Informe ${esc(e.info.informe || "s/n")} · Muestra ${esc(e.info.muestra || "s/n")} · ${esc(e.info.fechaEnsayo || "")}</div>
      <div class="det">${esc(e.info.proyecto || "Sin proyecto")}</div><div class="det">${esc(res)}</div></div>
      <div class="botones"><button class="secundario" data-abrir="${e.id}">Abrir</button>
      <button class="quitar" data-borrar="${e.id}">Eliminar</button></div></div>`;
  }).join("") : `<p class="ayuda">Todavía no hay ensayos guardados en este dispositivo.</p>`;
}

$("#b-guardar").onclick = () => {
  const todos = leerLS(CLAVE_ENSAYOS, {});
  E.actualizado = new Date().toISOString();
  todos[E.id] = copia(E);
  escribirLS(CLAVE_ENSAYOS, todos);
  aviso("Ensayo guardado en el dispositivo.");
};
$("#b-predeterminar").onclick = () => {
  const cfg = leerLS(CLAVE_CONFIG, {});
  escribirLS(CLAVE_CONFIG, { personal: { ...E.personal }, equipos: { ...(cfg.equipos || {}), ...E.equipos } });
  aviso("El personal y los códigos de equipos se usarán en los ensayos nuevos.");
};

// ------------------------------------------------------------------ archivos (PDF y copias)
function aBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function entregarArchivo(nombre, bytes, tipo) {
  const C = window.Capacitor;
  if (C && C.isNativePlatform && C.isNativePlatform()) {
    // registerPlugin viene del núcleo de Capacitor (js/capacitor.js); Plugins es la interfaz anterior del puente nativo
    const plugin = (n) => (typeof C.registerPlugin === "function" ? C.registerPlugin(n) : C.Plugins && C.Plugins[n]);
    const Filesystem = plugin("Filesystem"), Share = plugin("Share");
    if (!Filesystem || !Share) throw new Error("los complementos de archivos no están disponibles en esta instalación");
    const data = aBase64(bytes);
    let res;
    try {
      res = await Filesystem.writeFile({ path: `Laboratorio Geotecnia/${nombre}`, data, directory: "DOCUMENTS", recursive: true });
      aviso(`Guardado en Documentos/Laboratorio Geotecnia/${nombre}`);
    } catch (e) {
      res = await Filesystem.writeFile({ path: nombre, data, directory: "CACHE" });
    }
    try { await Share.share({ title: nombre, url: res.uri, dialogTitle: "Compartir o guardar" }); } catch { /* cancelado */ }
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
  const a = document.createElement("a");
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const limpio = (s) => String(s || "").replace(/[^\w\-]+/g, "_").replace(/^_+|_+$/g, "");

$("#b-pdf").onclick = async () => {
  try {
    const res = calcularSeguro(MOD, E);
    // Un ensayo con datos imposibles o rechazado por el control de calidad no se emite: se reporta al ingeniero de soporte
    const p = problemas(res);
    if (p.length) return alert("No se puede generar el informe.\n\n" + p.map((x) => "• " + x).join("\n") + "\n\n" + SOPORTE);
    const bytes = PDF.informe(E, res, MOD);
    const nombre = `${MOD.archivo}_${limpio(E.info.informe) || "sin_numero"}_${limpio(E.info.muestra) || "muestra"}.pdf`;
    await entregarArchivo(nombre, bytes, "application/pdf");
  } catch (e) {
    aviso("No se pudo generar el informe: " + e.message);
    console.error(e);
  }
};

$("#b-exportar").onclick = () => {
  const datos = JSON.stringify({ app: "lab20", version: 2, ensayos: leerLS(CLAVE_ENSAYOS, {}) }, null, 1);
  entregarArchivo(`respaldo_ensayos_${hoy()}.json`, new TextEncoder().encode(datos), "application/json");
};
$("#f-importar").onchange = async (ev) => {
  const f = ev.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    const nuevos = d.ensayos || {};
    escribirLS(CLAVE_ENSAYOS, { ...leerLS(CLAVE_ENSAYOS, {}), ...nuevos });
    pintarInicio();
    aviso(`${Object.keys(nuevos).length} ensayos importados.`);
  } catch { aviso("El archivo no es una copia válida."); }
  ev.target.value = "";
};

// ------------------------------------------------------------------ arranque
(() => {
  const b = normalizar(leerLS(CLAVE_BORRADOR, null));
  if (b && ENSAYOS[b.tipo]) abrirEnsayo(b, "v-inicio");
  else { construirNavegacion(); mostrar("v-inicio"); }
})();
