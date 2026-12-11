// Gráficas: curva de fluidez y carta de plasticidad de Casagrande.
// Se dibujan sobre un "lienzo" abstracto (g) con dos implementaciones: SVG (pantalla) y PDF (informe).
"use strict";

const AZUL = "#0072B2", NARANJA = "#D55E00", GRIS = "#555555", REJILLA = "#E3E3E3";

// ------------------------------------------------------------------ lienzo SVG
class LienzoSVG {
  constructor(W, H) { this.W = W; this.H = H; this.p = []; }
  static esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  trazo(o) {
    return `stroke="${o.color || "#000"}" stroke-width="${o.width || 1}"` +
      (o.dash ? ` stroke-dasharray="${o.dash.join(" ")}"` : "");
  }
  line(x1, y1, x2, y2, o = {}) { this.p.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${this.trazo(o)}/>`); }
  polyline(pts, o = {}) {
    this.p.push(`<polyline fill="none" points="${pts.map((q) => q.join(",")).join(" ")}" ${this.trazo(o)}/>`);
  }
  polygon(pts, o = {}) {
    this.p.push(`<polygon points="${pts.map((q) => q.join(",")).join(" ")}" fill="${o.fill || "none"}"` +
      (o.color ? ` ${this.trazo(o)}` : ` stroke="none"`) + "/>");
  }
  rect(x, y, w, h, o = {}) {
    this.p.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${o.fill || "none"}"` +
      (o.color ? ` ${this.trazo(o)}` : ` stroke="none"`) + "/>");
  }
  circle(x, y, r, o = {}) {
    this.p.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${o.fill || "none"}" ${this.trazo(o)}/>`);
  }
  diamond(x, y, r, o = {}) { this.polygon([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], o); }
  text(x, y, s, o = {}) {
    const anc = { start: "start", middle: "middle", end: "end" }[o.anchor || "start"];
    const rot = o.rot ? ` transform="rotate(${o.rot} ${x} ${y})"` : "";
    this.p.push(`<text x="${x}" y="${y}" font-size="${o.size || 9}" font-family="Helvetica, Arial, sans-serif"` +
      ` font-weight="${o.bold ? "bold" : "normal"}" fill="${o.color || "#000"}" text-anchor="${anc}"${rot}>` +
      `${LienzoSVG.esc(s)}</text>`);
  }
  toString() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.W} ${this.H}" width="100%"` +
      ` preserveAspectRatio="xMidYMid meet">${this.p.join("")}</svg>`;
  }
}

// ------------------------------------------------------------------ ejes
function ejes(g, W, H, o) {
  const m = { izq: 44, der: 12, sup: 22, inf: 34 };
  const x0 = m.izq, x1 = W - m.der, y0 = H - m.inf, y1 = m.sup;
  const fx = o.xlog ? Math.log10 : (v) => v;
  const X = (v) => x0 + (fx(v) - fx(o.xmin)) / (fx(o.xmax) - fx(o.xmin)) * (x1 - x0);
  const Y = (v) => y0 - (v - o.ymin) / (o.ymax - o.ymin) * (y0 - y1);
  g.text(W / 2, 13, o.titulo, { size: 10, bold: true, anchor: "middle" });
  o.xticks.forEach((t) => {
    g.line(X(t), y0, X(t), y1, { color: REJILLA, width: 0.5 });
    g.line(X(t), y0, X(t), y0 + 3, { color: "#333", width: 0.6 });
    g.text(X(t), y0 + 12, String(t), { size: 7.5, anchor: "middle" });
  });
  o.yticks.forEach((t) => {
    g.line(x0, Y(t), x1, Y(t), { color: REJILLA, width: 0.5 });
    g.line(x0 - 3, Y(t), x0, Y(t), { color: "#333", width: 0.6 });
    g.text(x0 - 5, Y(t) + 2.6, String(t), { size: 7.5, anchor: "end" });
  });
  g.line(x0, y0, x1, y0, { color: "#333", width: 0.8 });
  g.line(x0, y0, x0, y1, { color: "#333", width: 0.8 });
  g.text((x0 + x1) / 2, H - 6, o.xlabel, { size: 8.5, anchor: "middle" });
  g.text(11, (y0 + y1) / 2, o.ylabel, { size: 8.5, anchor: "middle", rot: -90 });
  return { X, Y, x0, x1, y0, y1 };
}

function pasos(min, max, paso) {
  const out = [];
  for (let v = Math.ceil(min / paso) * paso; v <= max + 1e-9; v += paso) out.push(Math.round(v * 100) / 100);
  return out;
}

function leyenda(g, x, y, items) {
  items.forEach((it, i) => {
    const yy = y + i * 11;
    if (it.tipo === "linea") g.line(x, yy - 3, x + 14, yy - 3, { color: it.color, width: 1.4, dash: it.dash });
    else if (it.tipo === "rombo") g.diamond(x + 7, yy - 3, 3.5, { fill: it.color });
    else g.circle(x + 7, yy - 3, 3, { fill: it.color, color: it.borde || it.color, width: 0.8 });
    g.text(x + 18, yy, it.texto, { size: 7.5 });
  });
}

// ------------------------------------------------------------------ curva de fluidez
function graficaFluidez(g, r, W, H) {
  const pts = r.tanteosLL.filter((t) => t.w !== null && t.golpes);
  // El eje vertical se ajusta a los tanteos y al LL (no a los extremos de la recta)
  let ws = pts.map((t) => t.w);
  if (r.llExacto !== null) ws.push(r.llExacto);
  if (!ws.length) ws = [20, 40];
  const bruto = (Math.max(...ws) - Math.min(...ws)) / 6;
  const paso = [0.5, 1, 2, 5, 10, 20, 50].find((p) => p >= bruto) || 100;
  const ymin = Math.floor((Math.min(...ws) - paso) / paso) * paso;
  const ymax = Math.ceil((Math.max(...ws) + paso) / paso) * paso;
  const a = ejes(g, W, H, {
    titulo: "Curva de fluidez", xmin: 10, xmax: 100, xlog: true, xticks: [10, 15, 20, 25, 30, 40, 50, 70, 100],
    ymin, ymax, yticks: pasos(ymin, ymax, paso), xlabel: "Número de golpes, N (escala logarítmica)",
    ylabel: "Contenido de agua, w (%)",
  });
  if (!pts.length) {
    g.text((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2, "Sin datos", { size: 9, anchor: "middle", color: GRIS });
    return;
  }
  const items = [{ tipo: "punto", color: AZUL, texto: "Tanteos" }];
  if (r.recta) {
    // Recta de fluidez recortada al área del gráfico
    const { m, b } = r.recta, f = (n) => m * Math.log10(n) + b;
    const nEn = (w) => Math.pow(10, (w - b) / m);
    let n1 = 10, n2 = 100;
    if (m !== 0) {
      const lim = [nEn(ymin), nEn(ymax)].sort((p, q) => p - q);
      n1 = Math.max(10, lim[0]); n2 = Math.min(100, lim[1]);
    }
    if (n2 > n1) g.line(a.X(n1), a.Y(f(n1)), a.X(n2), a.Y(f(n2)), { color: AZUL, width: 1.4 });
    items.push({ tipo: "linea", color: AZUL, texto: `w = ${r.recta.m.toFixed(2)}·log N + ${r.recta.b.toFixed(2)}` +
      (r.r2 !== null ? `  (R² = ${r.r2.toFixed(3)})` : "") });
  }
  if (r.llExacto !== null) {
    g.polyline([[a.X(25), a.y0], [a.X(25), a.Y(r.llExacto)], [a.x0, a.Y(r.llExacto)]],
      { color: NARANJA, width: 1, dash: [2, 2] });
    g.diamond(a.X(25), a.Y(r.llExacto), 5, { fill: NARANJA });
    items.push({ tipo: "rombo", color: NARANJA, texto: `LL = ${r.ll} % (a 25 golpes)` });
  }
  pts.forEach((t) => {
    g.circle(a.X(t.golpes), a.Y(t.w), 3.5, { fill: AZUL, color: AZUL });
    g.text(a.X(t.golpes) + 6, a.Y(t.w) - 5, `${t.w.toFixed(1)} %`, { size: 7, color: AZUL });
  });
  leyenda(g, a.x1 - 165, a.y1 + 12, items);
}

// ------------------------------------------------------------------ carta de Casagrande
function graficaCasagrande(g, r, W, H) {
  const xmax = Math.max(100, Math.ceil(((r.ll || 0) + 10) / 10) * 10);
  const ymax = Math.max(60, Math.ceil(((r.ip || 0) + 10) / 10) * 10);
  const a = ejes(g, W, H, {
    titulo: "Carta de plasticidad de Casagrande", xmin: 0, xmax, ymin: 0, ymax,
    xticks: pasos(0, xmax, 10), yticks: pasos(0, ymax, 10),
    xlabel: "Límite líquido, LL (%)", ylabel: "Índice de plasticidad, IP (%)",
  });
  // Zona CL-ML: IP entre 4 y 7, entre la línea U y la línea A
  const ll4U = 4 / 0.9 + 8, ll4A = 4 / 0.73 + 20, ll7U = 7 / 0.9 + 8, ll7A = 7 / 0.73 + 20;
  g.polygon([[a.X(ll4U), a.Y(4)], [a.X(ll4A), a.Y(4)], [a.X(ll7A), a.Y(7)], [a.X(ll7U), a.Y(7)]], { fill: "#F2DDEA" });
  g.line(a.X(ll4U), a.Y(4), a.X(ll4A), a.Y(4), { color: AZUL, width: 1 });
  g.line(a.X(ll7U), a.Y(7), a.X(ll7A), a.Y(7), { color: AZUL, width: 0.6, dash: [3, 2] });
  // Línea A desde IP = 4 hasta el borde del gráfico
  const xA = Math.min(xmax, ymax / 0.73 + 20);
  g.line(a.X(ll4A), a.Y(4), a.X(xA), a.Y(Calc.lineaA(xA)), { color: AZUL, width: 1.6 });
  // Línea U
  const xU = Math.min(xmax, ymax / 0.9 + 8);
  g.line(a.X(16), a.Y(Calc.lineaU(16)), a.X(xU), a.Y(Calc.lineaU(xU)), { color: GRIS, width: 1.1, dash: [4, 3] });
  g.line(a.X(50), a.y0, a.X(50), a.y1, { color: GRIS, width: 0.9 });
  g.text(a.X(50) + 3, a.Y(2), "LL = 50", { size: 7, color: GRIS });
  [[35, 20, "CL u OL"], [72, 44, "CH u OH"], [38, 4.5, "ML u OL"], [76, 15, "MH u OH"]].forEach(([x, y, t]) =>
    g.text(a.X(x), a.Y(y), t, { size: 8.5, bold: true, color: "#4D4D4D", anchor: "middle" }));
  g.text(a.X(20.5), a.Y(5.1), "CL-ML", { size: 6.5, bold: true, color: "#4D4D4D", anchor: "middle" });

  const items = [{ tipo: "linea", color: AZUL, texto: "Línea A: IP = 0.73 (LL − 20)" },
    { tipo: "linea", color: GRIS, dash: [4, 3], texto: "Línea U: IP = 0.9 (LL − 8)" }];
  if (r.ip !== null && r.ll !== null && r.clasif) {
    g.circle(a.X(r.ll), a.Y(r.ip), 5, { fill: NARANJA, color: "#000", width: 0.8 });
    const izq = r.ll > xmax * 0.75;
    g.text(a.X(r.ll) + (izq ? -8 : 8), a.Y(r.ip) - 8, `${r.clasif.simbolo} (${r.ll}; ${r.ip})`,
      { size: 8.5, bold: true, color: NARANJA, anchor: izq ? "end" : "start" });
    items.push({ tipo: "punto", color: NARANJA, borde: "#000",
      texto: `Muestra: LL = ${r.ll} %, IP = ${r.ip} % (${r.clasif.simbolo})` });
  }
  leyenda(g, a.x0 + 8, a.y1 + 12, items);
}

function svgFluidez(r) { const g = new LienzoSVG(390, 270); graficaFluidez(g, r, 390, 270); return g.toString(); }
function svgCasagrande(r) { const g = new LienzoSVG(390, 310); graficaCasagrande(g, r, 390, 310); return g.toString(); }

// ------------------------------------------------------------------ gráfica X-Y general
// o: { titulo, xlabel, ylabel, xlog, invertirX, xmin, xmax, ymin, ymax, series: [{ pts: [[x, y]], color, ancho, dash,
//      marcador: "circulo" | "rombo" | null, linea: true, etiqueta }], lineasV: [{ x, texto }], lineasH: [{ y, texto }],
//      leyenda: "arriba-der" | "arriba-izq" | "abajo-der" | "abajo-izq" }
function pasoBonito(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}
function marcasLineales(min, max, n) {
  const paso = pasoBonito((max - min) / n), out = [];
  for (let v = Math.ceil(min / paso - 1e-9) * paso; v <= max + paso * 1e-9; v += paso) out.push(Math.round(v / paso) * paso);
  return { paso, marcas: out.map((v) => Number(v.toPrecision(10))) };
}
const etiquetaNum = (v) => (Math.abs(v) >= 1000 || Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(4))));

function graficaXY(g, W, H, o) {
  const todos = o.series.flatMap((s) => s.pts).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const m = { izq: 48, der: 14, sup: 22, inf: 34 };
  const x0 = m.izq, x1 = W - m.der, y0 = H - m.inf, y1 = m.sup;
  g.text(W / 2, 13, o.titulo, { size: 10, bold: true, anchor: "middle" });
  if (!todos.length) {
    g.rect(x0, y1, x1 - x0, y0 - y1, { color: "#CCCCCC", width: 0.6 });
    g.text((x0 + x1) / 2, (y0 + y1) / 2, "Sin datos", { size: 9, anchor: "middle", color: GRIS });
    return;
  }
  const xs = todos.map((p) => p[0]), ys = todos.map((p) => p[1]);
  let xmin = o.xmin ?? Math.min(...xs), xmax = o.xmax ?? Math.max(...xs);
  let ymin = o.ymin ?? Math.min(...ys), ymax = o.ymax ?? Math.max(...ys);
  if (o.xlog) {
    xmin = o.xmin ?? Math.pow(10, Math.floor(Math.log10(Math.min(...xs.filter((v) => v > 0)))));
    xmax = o.xmax ?? Math.pow(10, Math.ceil(Math.log10(Math.max(...xs))));
  } else if (o.xmin === undefined || o.xmax === undefined) {
    const mx = (xmax - xmin) * 0.06 || Math.abs(xmax) * 0.1 || 1;
    if (o.xmin === undefined) xmin -= mx;
    if (o.xmax === undefined) xmax += mx;
  }
  if (o.ymin === undefined || o.ymax === undefined) {
    const my = (ymax - ymin) * 0.1 || Math.abs(ymax) * 0.1 || 1;
    if (o.ymin === undefined) ymin -= my;
    if (o.ymax === undefined) ymax += my;
  }
  const mx = o.xlog ? null : marcasLineales(xmin, xmax, 6), myy = marcasLineales(ymin, ymax, 6);
  if (!o.xlog) { xmin = Math.min(xmin, mx.marcas[0]); xmax = Math.max(xmax, mx.marcas[mx.marcas.length - 1]); }
  if (o.ymin === undefined) ymin = myy.marcas[0] <= ymin ? myy.marcas[0] : ymin;
  if (o.ymax === undefined) ymax = myy.marcas[myy.marcas.length - 1] >= ymax ? myy.marcas[myy.marcas.length - 1] : ymax;
  const fx = o.xlog ? Math.log10 : (v) => v;
  const u = (v) => (fx(v) - fx(xmin)) / (fx(xmax) - fx(xmin));
  const X = (v) => (o.invertirX ? x1 - u(v) * (x1 - x0) : x0 + u(v) * (x1 - x0));
  const Y = (v) => (o.invertirY ? y1 + (v - ymin) / (ymax - ymin) * (y0 - y1) : y0 - (v - ymin) / (ymax - ymin) * (y0 - y1));
  const dentro = (p) => p[0] >= xmin - 1e-9 && p[0] <= xmax + 1e-9 && p[1] >= ymin - 1e-9 && p[1] <= ymax + 1e-9;

  // Rejilla y marcas
  let xt;
  if (o.xlog) {
    xt = [];
    for (let e = Math.round(Math.log10(xmin)); e <= Math.round(Math.log10(xmax)); e++) {
      const d = Math.pow(10, e);
      xt.push(Number(d.toPrecision(6)));
      for (let k = 2; k <= 9 && e < Math.round(Math.log10(xmax)); k++) g.line(X(k * d), y0, X(k * d), y1, { color: "#EFEFEF", width: 0.4 });
    }
  } else xt = mx.marcas;
  xt.filter((t) => t >= xmin - 1e-9 && t <= xmax + 1e-9).forEach((t) => {
    g.line(X(t), y0, X(t), y1, { color: REJILLA, width: 0.5 });
    g.line(X(t), y0, X(t), y0 + 3, { color: "#333333", width: 0.6 });
    g.text(X(t), y0 + 12, etiquetaNum(t), { size: 7.5, anchor: "middle" });
  });
  myy.marcas.filter((t) => t >= ymin - 1e-9 && t <= ymax + 1e-9).forEach((t) => {
    g.line(x0, Y(t), x1, Y(t), { color: REJILLA, width: 0.5 });
    g.line(x0 - 3, Y(t), x0, Y(t), { color: "#333333", width: 0.6 });
    g.text(x0 - 5, Y(t) + 2.6, etiquetaNum(t), { size: 7.5, anchor: "end" });
  });
  g.line(x0, y0, x1, y0, { color: "#333333", width: 0.8 });
  g.line(o.invertirX ? x1 : x0, y0, o.invertirX ? x1 : x0, y1, { color: "#333333", width: 0.8 });
  g.text((x0 + x1) / 2, H - 6, o.xlabel, { size: 8.5, anchor: "middle" });
  g.text(11, (y0 + y1) / 2, o.ylabel, { size: 8.5, anchor: "middle", rot: -90 });

  (o.lineasV || []).filter((l) => l.x > xmin && l.x < xmax).forEach((l) => {
    g.line(X(l.x), y0, X(l.x), y1, { color: GRIS, width: 0.8, dash: [3, 2] });
    if (l.texto) g.text(X(l.x) + 2, y1 + 8, l.texto, { size: 6.5, color: GRIS });
  });
  (o.lineasH || []).filter((l) => l.y > ymin && l.y < ymax).forEach((l) => {
    g.line(x0, Y(l.y), x1, Y(l.y), { color: GRIS, width: 0.8, dash: [3, 2] });
    if (l.texto) g.text(x0 + 3, Y(l.y) - 3, l.texto, { size: 6.5, color: GRIS });
  });

  // Series (las líneas se recortan al área del gráfico)
  o.series.forEach((s) => {
    const pts = s.pts.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (s.linea !== false && pts.length > 1) {
      let tramo = [];
      const cerrar = () => { if (tramo.length > 1) g.polyline(tramo, { color: s.color, width: s.ancho || 1.4, dash: s.dash }); tramo = []; };
      pts.forEach((p) => (dentro(p) ? tramo.push([X(p[0]), Y(p[1])]) : cerrar()));
      cerrar();
    }
    if (s.marcador) pts.filter(dentro).forEach((p) => {
      if (s.marcador === "rombo") g.diamond(X(p[0]), Y(p[1]), 5, { fill: s.color });
      else g.circle(X(p[0]), Y(p[1]), 3.2, { fill: s.relleno || s.color, color: s.color, width: 0.8 });
    });
    (s.notas || []).forEach(([x, y, t]) => { if (dentro([x, y])) g.text(X(x) + 6, Y(y) - 5, t, { size: 7.5, bold: true, color: s.color }); });
  });

  // Leyenda
  const items = o.series.filter((s) => s.etiqueta).map((s) => ({
    tipo: s.marcador === "rombo" ? "rombo" : s.marcador && s.linea === false ? "punto" : "linea",
    color: s.color, dash: s.dash, texto: s.etiqueta }));
  if (items.length) {
    const ancho = 170, pos = o.leyenda || "arriba-der";
    const lx = pos.endsWith("der") ? x1 - ancho : x0 + 8;
    const ly = pos.startsWith("arriba") ? y1 + 12 : y0 - 8 - (items.length - 1) * 11;
    leyenda(g, lx, ly, items);
  }
}

function svgXY(o, W = 390, H = 280) { const g = new LienzoSVG(W, H); graficaXY(g, W, H, o); return g.toString(); }
