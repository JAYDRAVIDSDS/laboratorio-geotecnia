// Generador de PDF autocontenido (sin librerías externas) y plantilla común de los informes del
// Laboratorio de Geotecnia. Usa las fuentes estándar Helvetica (codificación WinAnsi).
"use strict";

const PDF = (() => {
  const ANCHO = 612, ALTO = 792;                     // carta, en puntos
  const M_IZQ = 45, M_DER = 45, Y_FIN = ALTO - 56;
  const UTIL = ANCHO - M_IZQ - M_DER;
  const VERDE = "#556B2F", GRIS_ENC = "#E6E6E6", GRIS_LINEA = "#8C8C8C";

  // ---------------------------------------------------------------- texto y codificación WinAnsi
  const REEMPLAZOS = { "√": "raíz", "−": "-", "→": "->", "≥": ">=", "≤": "<=", "μ": "µ", " ": " " };
  const WIN = { "€": 128, "‚": 130, "ƒ": 131, "„": 132, "…": 133, "†": 134, "‡": 135, "ˆ": 136, "‰": 137, "Š": 138,
    "‹": 139, "Œ": 140, "Ž": 142, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "˜": 152,
    "™": 153, "š": 154, "›": 155, "œ": 156, "ž": 158, "Ÿ": 159 };

  function codigos(s) {
    s = String(s);
    for (const [a, b] of Object.entries(REEMPLAZOS)) s = s.split(a).join(b);
    const out = [];
    for (const ch of s) {
      if (WIN[ch] !== undefined) { out.push(WIN[ch]); continue; }
      const c = ch.codePointAt(0);
      out.push(c >= 32 && c < 256 && !(c >= 128 && c < 160) ? c : 63);
    }
    return out;
  }
  // Letras griegas: fuente estándar Symbol (código del carácter y ancho en milésimas de em)
  const GRIEGAS = { "ρ": [114, 549], "γ": [103, 411], "σ": [115, 603], "τ": [116, 439], "φ": [102, 521], "ε": [101, 439],
    "Δ": [68, 612], "δ": [100, 494], "ω": [119, 686], "α": [97, 631], "β": [98, 549] };
  // Divide un texto en tramos [esGriego, texto]
  function tramos(s) {
    const out = [];
    for (const ch of String(s)) {
      const g = GRIEGAS[ch] !== undefined;
      if (out.length && out[out.length - 1][0] === g) out[out.length - 1][1] += ch;
      else out.push([g, ch]);
    }
    return out;
  }
  function ancho(s, size, bold) {
    const t = bold ? ANCHOS_HELV_B : ANCHOS_HELV;
    return tramos(s).reduce((a, [g, txt]) => a + (g
      ? [...txt].reduce((b, ch) => b + GRIEGAS[ch][1], 0)
      : codigos(txt).reduce((b, c) => b + (t[c] || 500), 0)), 0) * size / 1000;
  }
  function literalGriego(txt) {
    return "(" + [...txt].map((ch) => String.fromCharCode(GRIEGAS[ch][0])).join("") + ")";
  }
  function literal(s) {
    return "(" + codigos(s).map((c) => {
      if (c === 40 || c === 41 || c === 92) return "\\" + String.fromCharCode(c);
      if (c < 32 || c > 126) return "\\" + c.toString(8).padStart(3, "0");
      return String.fromCharCode(c);
    }).join("") + ")";
  }
  // Número para el flujo del PDF: nunca NaN ni Infinity (algunos visores dejan de dibujar ante un valor inválido)
  const n2 = (v) => {
    if (!Number.isFinite(v)) throw new Error("Valor numérico inválido en el dibujo del PDF");
    const r = Math.round(v * 100) / 100;
    return (Object.is(r, -0) ? 0 : r).toString();
  };
  // Color "#RGB" o "#RRGGBB" a componentes 0–1
  function rgb(hex) {
    let h = String(hex || "#000000").replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = "000000";
    return [0, 2, 4].map((i) => n2(parseInt(h.substr(i, 2), 16) / 255)).join(" ");
  }

  // ---------------------------------------------------------------- página (coordenadas desde arriba)
  class Pagina {
    constructor() { this.ops = []; }
    estilo(o) {
      let s = `${rgb(o.color || "#000000")} RG ${n2(o.width || 1)} w `;
      s += o.dash ? `[${o.dash.map(n2).join(" ")}] 0 d ` : "[] 0 d ";
      return s;
    }
    ruta(pts, cerrar) {
      return pts.map((p, i) => `${n2(p[0])} ${n2(ALTO - p[1])} ${i ? "l" : "m"}`).join(" ") + (cerrar ? " h" : "");
    }
    line(x1, y1, x2, y2, o = {}) { this.ops.push(`q ${this.estilo(o)}${this.ruta([[x1, y1], [x2, y2]])} S Q`); }
    polyline(pts, o = {}) { this.ops.push(`q ${this.estilo(o)}${this.ruta(pts)} S Q`); }
    polygon(pts, o = {}) {
      const f = o.fill && o.fill !== "none";
      const op = f && o.color ? "B" : f ? "f" : "S";
      this.ops.push(`q ${f ? rgb(o.fill) + " rg " : ""}${this.estilo(o)}${this.ruta(pts, true)} ${op} Q`);
    }
    rect(x, y, w, h, o = {}) { this.polygon([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o); }
    circle(x, y, r, o = {}) {
      const k = 0.5523 * r, cy = ALTO - y;
      const c = `${n2(x + r)} ${n2(cy)} m ${n2(x + r)} ${n2(cy + k)} ${n2(x + k)} ${n2(cy + r)} ${n2(x)} ${n2(cy + r)} c ` +
        `${n2(x - k)} ${n2(cy + r)} ${n2(x - r)} ${n2(cy + k)} ${n2(x - r)} ${n2(cy)} c ` +
        `${n2(x - r)} ${n2(cy - k)} ${n2(x - k)} ${n2(cy - r)} ${n2(x)} ${n2(cy - r)} c ` +
        `${n2(x + k)} ${n2(cy - r)} ${n2(x + r)} ${n2(cy - k)} ${n2(x + r)} ${n2(cy)} c h`;
      const f = o.fill && o.fill !== "none";
      this.ops.push(`q ${f ? rgb(o.fill) + " rg " : ""}${this.estilo(o)}${c} ${f && o.color ? "B" : f ? "f" : "S"} Q`);
    }
    diamond(x, y, r, o = {}) { this.polygon([[x, y - r], [x + r, y], [x, y + r], [x - r, y]], o); }
    text(x, y, s, o = {}) {
      const size = o.size || 9, bold = !!o.bold, w = ancho(s, size, bold);
      const desp = o.anchor === "middle" ? w / 2 : o.anchor === "end" ? w : 0;
      const m = o.rot === -90 ? `0 1 -1 0 ${n2(x)} ${n2(ALTO - y - desp)}`
        : `1 0 0 1 ${n2(x - desp)} ${n2(ALTO - y)}`;
      const f = bold ? "F2" : o.italic ? "F4" : "F1";
      const cuerpo = tramos(s).map(([g, txt]) => g ? `/F3 ${n2(size)} Tf ${literalGriego(txt)} Tj /${f} ${n2(size)} Tf`
        : `${literal(txt)} Tj`).join(" ");
      this.ops.push(`BT /${f} ${n2(size)} Tf ${rgb(o.color || "#000000")} rg ${m} Tm ${cuerpo} ET`);
    }
    image(x, y, w, h) { this.ops.push(`q ${n2(w)} 0 0 ${n2(h)} ${n2(x)} ${n2(ALTO - y - h)} cm /Im1 Do Q`); }
  }

  // Lienzo para las gráficas: traslada y escala las coordenadas de la gráfica dentro de la página
  class LienzoPDF {
    constructor(pag, ox, oy, s) { this.pag = pag; this.ox = ox; this.oy = oy; this.s = s; }
    P(x, y) { return [this.ox + x * this.s, this.oy + y * this.s]; }
    o(o) { return { ...o, width: (o.width || 1) * this.s, dash: o.dash ? o.dash.map((d) => d * this.s) : null }; }
    line(x1, y1, x2, y2, o = {}) { this.pag.line(...this.P(x1, y1), ...this.P(x2, y2), this.o(o)); }
    polyline(pts, o = {}) { this.pag.polyline(pts.map((p) => this.P(...p)), this.o(o)); }
    polygon(pts, o = {}) { this.pag.polygon(pts.map((p) => this.P(...p)), this.o(o)); }
    rect(x, y, w, h, o = {}) { this.pag.rect(...this.P(x, y), w * this.s, h * this.s, this.o(o)); }
    circle(x, y, r, o = {}) { this.pag.circle(...this.P(x, y), r * this.s, this.o(o)); }
    diamond(x, y, r, o = {}) { this.pag.diamond(...this.P(x, y), r * this.s, this.o(o)); }
    text(x, y, s, o = {}) { this.pag.text(...this.P(x, y), s, { ...o, size: (o.size || 9) * this.s }); }
  }

  // ---------------------------------------------------------------- documento
  function construir(paginas, titulo) {
    const enc = new TextEncoder();
    const partes = [], offsets = [];
    let largo = 0;
    const agregar = (x) => {
      const b = typeof x === "string" ? enc.encode(x) : x;
      partes.push(b); largo += b.length;
    };
    agregar("%PDF-1.4\n");
    agregar(new Uint8Array([37, 226, 227, 207, 211, 10]));
    const jpg = Uint8Array.from(atob(ESCUDO.jpg), (c) => c.charCodeAt(0));
    const n = paginas.length;
    const objetos = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      `<< /Type /Pages /Count ${n} /Kids [${paginas.map((_, i) => `${9 + 2 * i} 0 R`).join(" ")}] >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
      { dict: `<< /Type /XObject /Subtype /Image /Width ${ESCUDO.w} /Height ${ESCUDO.h} /ColorSpace /DeviceRGB ` +
        `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`, datos: jpg },
      `<< /Title ${literal(titulo)} /Producer (Laboratorio de Geotecnia UNAL) >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>",
    ];
    paginas.forEach((p, i) => {
      const contenido = p.ops.join("\n");
      objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R ` +
        `/F2 4 0 R /F3 7 0 R /F4 8 0 R >> /XObject << /Im1 5 0 R >> >> /Contents ${10 + 2 * i} 0 R >>`);
      objetos.push({ dict: `<< /Length ${enc.encode(contenido).length} >>`, datos: enc.encode(contenido) });
    });
    objetos.forEach((o, i) => {
      offsets.push(largo);
      agregar(`${i + 1} 0 obj\n`);
      if (typeof o === "string") agregar(o + "\n");
      else { agregar(o.dict + "\nstream\n"); agregar(o.datos); agregar("\nendstream\n"); }
      agregar("endobj\n");
    });
    const xref = largo;
    agregar(`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n` +
      offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join(""));
    agregar(`trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(largo);
    let pos = 0;
    partes.forEach((b) => { out.set(b, pos); pos += b.length; });
    return out;
  }

  // ---------------------------------------------------------------- maquetación
  class Informe {
    constructor(yInicio) { this.paginas = []; this.yInicio = yInicio; this.nSec = 0; this.nuevaPagina(); }
    nuevaPagina() { this.pag = new Pagina(); this.paginas.push(this.pag); this.y = this.yInicio; }
    asegurar(h) { if (this.y + h > Y_FIN) this.nuevaPagina(); }
    partir(s, w, size, bold) {
      const lineas = [];
      String(s).split("\n").forEach((par) => {
        let act = "";
        par.split(/\s+/).filter(Boolean).forEach((pal) => {
          const prueba = act ? act + " " + pal : pal;
          if (ancho(prueba, size, bold) <= w || !act) act = prueba;
          else { lineas.push(act); act = pal; }
        });
        lineas.push(act);
      });
      return lineas;
    }
    parrafo(s, o = {}) {
      const size = o.size || 8.5;
      this.partir(s, UTIL - (o.sangria || 0), size, o.bold).forEach((l) => {
        this.asegurar(size + 3);
        this.pag.text(M_IZQ + (o.sangria || 0), this.y + size, l, { size, bold: o.bold, color: o.color });
        this.y += size + 3;
      });
      this.y += 3;
    }
    seccion(titulo, alto = 60) {
      this.asegurar(alto);
      this.nSec += 1;
      this.y += 6;
      this.pag.rect(M_IZQ, this.y, UTIL, 16, { fill: VERDE });
      this.pag.text(M_IZQ + 6, this.y + 11.5, `${this.nSec}. ${titulo}`.toUpperCase(), { size: 9, bold: true, color: "#FFFFFF" });
      this.y += 22;
    }
    tabla(anchos, filas, o = {}) {
      const nEnc = o.nEnc === undefined ? 1 : o.nEnc, size = o.size || 7.5, bordes = o.bordes !== false;
      const tot = anchos.reduce((a, b) => a + b, 0), ws = anchos.map((a) => a / tot * UTIL);
      const al = o.alinear || ["l"].concat(anchos.slice(1).map(() => "c"));
      const pad = 3, inter = size + 2.2;
      const medir = (fila, enc) => {
        const celdas = fila.map((c, j) => this.partir(c === null || c === undefined ? "" : String(c), ws[j] - 2 * pad,
          size, enc || (o.negritaCol0 && j === 0)));
        return { celdas, alto: Math.max(...celdas.map((c) => c.length)) * inter + 2 * pad - 1.5 };
      };
      const dibujar = (fila, enc) => {
        const { celdas, alto } = medir(fila, enc);
        let cx = M_IZQ;
        celdas.forEach((lineas, j) => {
          if (bordes) this.pag.rect(cx, this.y, ws[j], alto, { color: GRIS_LINEA, width: 0.4, fill: enc ? GRIS_ENC : null });
          const bold = enc || (o.negritaCol0 && j === 0), a = enc ? "c" : al[j];
          const y0 = this.y + (alto - lineas.length * inter) / 2 + size;
          lineas.forEach((l, k) => {
            const px = a === "l" ? cx + pad : a === "c" ? cx + ws[j] / 2 : cx + ws[j] - pad;
            this.pag.text(px, y0 + k * inter, l, { size, bold, anchor: a === "l" ? "start" : a === "c" ? "middle" : "end" });
          });
          cx += ws[j];
        });
        this.y += alto;
      };
      filas.forEach((f, i) => {
        if (this.y + medir(f, i < nEnc).alto > Y_FIN) {
          this.nuevaPagina();
          if (i >= nEnc) filas.slice(0, nEnc).forEach((e) => dibujar(e, true));
        }
        dibujar(f, i < nEnc);
      });
      this.y += o.sinEspacio ? 2 : 8;
    }
    figura(fn, w, h, altoPts) {
      this.asegurar(altoPts + 6);
      const s = Math.min(UTIL / w, altoPts / h), ox = M_IZQ + (UTIL - w * s) / 2;
      fn(new LienzoPDF(this.pag, ox, this.y, s), w, h);
      this.y += h * s + 8;
    }
  }

  // ---------------------------------------------------------------- plantilla común de los informes
  // Fecha del formulario (aaaa-mm-dd) a dd/mm/aaaa
  const fecha = (f) => (/^\d{4}-\d{2}-\d{2}$/.test(f || "") ? f.split("-").reverse().join("/") : f || "—");

  // Encabezado del Sistema Integrado de Gestión: logo | nombre del documento | código, versión, vigencia y página
  const Y_ENC = 26, H_ENC = 58, Y_CUERPO = Y_ENC + H_ENC + 10;
  const W_LOGO = 128, W_CAMPOS = [50, 40, 52, 44];

  // Iconos de los campos del encabezado, centrados en (x, y)
  const ICONOS = {
    documento(pg, x, y) {
      pg.polygon([[x - 4.5, y - 6], [x + 1.5, y - 6], [x + 4.5, y - 3], [x + 4.5, y + 6], [x - 4.5, y + 6]], { color: VERDE, width: 1.1 });
      [-1, 1.5, 4].forEach((d) => pg.line(x - 2.5, y + d, x + 2.5, y + d, { color: VERDE, width: 0.8 }));
    },
    engranaje(pg, x, y) {
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a), e = 1.3;
        pg.polygon([[x + 4 * c - e * s, y + 4 * s + e * c], [x + 6.3 * c - e * s, y + 6.3 * s + e * c],
          [x + 6.3 * c + e * s, y + 6.3 * s - e * c], [x + 4 * c + e * s, y + 4 * s - e * c]], { fill: VERDE });
      }
      pg.circle(x, y, 4.6, { fill: VERDE });
      pg.circle(x, y, 1.9, { fill: "#FFFFFF" });
    },
    calendario(pg, x, y) {
      pg.rect(x - 5.5, y - 4.5, 11, 10.5, { color: VERDE, width: 1.1 });
      pg.rect(x - 5.5, y - 4.5, 11, 3, { fill: VERDE });
      [-2.5, 2.5].forEach((d) => pg.line(x + d, y - 6.5, x + d, y - 3.5, { color: VERDE, width: 1.1 }));
      [-3, 0, 3].forEach((dx) => [1, 3.8].forEach((dy) => pg.rect(x + dx - 0.8, y + dy - 0.8, 1.6, 1.6, { fill: VERDE })));
    },
    pagina(pg, x, y) {
      pg.polygon([[x - 4.5, y - 6], [x + 1.5, y - 6], [x + 4.5, y - 3], [x + 4.5, y + 6], [x - 4.5, y + 6]], { color: VERDE, width: 1.1 });
      pg.polyline([[x + 1.5, y - 6], [x + 1.5, y - 3], [x + 4.5, y - 3]], { color: VERDE, width: 0.8 });
    },
  };

  function textoEnCaja(pg, x, y, t, size, bold, color, w, italic) {
    while (size > 5 && ancho(t, size, bold) > w) size -= 0.25;
    pg.text(x, y, t, { size, bold, italic, color, anchor: "middle" });
  }

  function encabezadoYPie(inf, d, mod) {
    const total = inf.paginas.length, info = d.info || {};
    const y0 = Y_ENC, y1 = Y_ENC + H_ENC, wCentro = UTIL - W_LOGO - W_CAMPOS.reduce((a, b) => a + b, 0);
    inf.paginas.forEach((pg, i) => {
      pg.rect(M_IZQ, y0, UTIL, H_ENC, { color: VERDE, width: 0.8 });
      // Logo
      const wLogo = W_LOGO - 10, hLogo = wLogo * ESCUDO.h / ESCUDO.w;
      pg.image(M_IZQ + 5, y0 + (H_ENC - hLogo) / 2, wLogo, hLogo);
      // Nombre del documento
      let x = M_IZQ + W_LOGO;
      pg.line(x, y0 + 6, x, y1 - 6, { color: GRIS_LINEA, width: 0.5 });
      textoEnCaja(pg, x + wCentro / 2, y0 + 13, "SISTEMA INTEGRADO DE GESTIÓN", 7.5, true, "#333333", wCentro - 16);
      pg.rect(x + 8, y0 + 18, wCentro - 16, 20, { fill: VERDE });
      textoEnCaja(pg, x + wCentro / 2, y0 + 31.5, mod.nombre.toUpperCase(), 11, true, "#FFFFFF", wCentro - 24);
      textoEnCaja(pg, x + wCentro / 2, y0 + 49, `Informe de ensayo de laboratorio (${mod.norma})`, 7, false, "#4D4D4D",
        wCentro - 16, true);
      x += wCentro;
      // Código, versión, vigencia y página
      [["documento", ["Código del", "documento:"], info.codigoDoc || "________"],
        ["engranaje", ["Versión:"], info.version || "____"],
        ["calendario", ["Vigencia:"], info.vigencia ? info.vigencia.split("-").join("/") : "____/__/__"],
        ["pagina", ["Página:"], `${i + 1} de ${total}`]].forEach(([icono, etiqueta, valor], k) => {
        const w = W_CAMPOS[k], xc = x + w / 2;
        pg.line(x, y0 + 6, x, y1 - 6, { color: GRIS_LINEA, width: 0.5 });
        ICONOS[icono](pg, xc, y0 + 13);
        const yEt = etiqueta.length > 1 ? y0 + 30 : y0 + 34;
        etiqueta.forEach((t, j) => textoEnCaja(pg, xc, yEt + j * 7.5, t, 6.5, false, "#000000", w - 4));
        textoEnCaja(pg, xc, y0 + 50, valor, 7, false, "#000000", w - 4);
        x += w;
      });
      // Pie de página
      const yp = ALTO - 42;
      pg.line(M_IZQ, yp, ANCHO - M_DER, yp, { color: VERDE, width: 0.8 });
      pg.text(M_IZQ, yp + 11, "Laboratorio de Geotecnia – Universidad Nacional de Colombia, Sede Bogotá", { size: 7.5, color: "#4D4D4D" });
      pg.text(M_IZQ, yp + 21, `${mod.pie} · Informe N° ${info.informe || "—"} · Muestra ${info.muestra || "—"}`,
        { size: 7.5, color: "#4D4D4D" });
      pg.text(ANCHO - M_DER, yp + 11, `Página ${i + 1} de ${total}`, { size: 8.5, bold: true, anchor: "end" });
    });
  }

  // Nota al pie de las tablas de contenido de agua (notación M1, M2, M3)
  function notaMasas(inf, formula) {
    inf.y += 3;
    inf.parrafo("* M1: masa del recipiente; M2: masa del recipiente + suelo húmedo; M3: masa del recipiente + suelo " +
      `seco al horno. Contenido de agua w = (M2 − M3) / (M3 − M1) × 100 (${formula || "fórmula 125.1"}).`,
      { size: 7, color: "#4D4D4D" });
  }

  // Informe de cualquier ensayo. mod: módulo del ensayo (js/ensayos/*.js) con su parte "pdf".
  function informe(d, r, mod) {
    const F = Calc.fmt, info = d.info || {}, eq = d.equipos || {}, ex = d.extra || {}, per = d.personal || {};
    const inf = new Informe(Y_CUERPO);

    inf.pag.text(ANCHO / 2, inf.y + 12, "INFORME DE ENSAYO DE LABORATORIO", { size: 13, bold: true, anchor: "middle" });
    const lineasNorma = inf.partir(mod.lineaNorma, UTIL, 8.5);
    lineasNorma.forEach((l, i) => inf.pag.text(ANCHO / 2, inf.y + 27 + i * 11, l, { size: 8.5, anchor: "middle" }));
    inf.y += 40 + (lineasNorma.length - 1) * 11;
    inf.tabla([1.1, 2.1, 1.1, 1.5], [
      ["Cliente / solicitante:", info.cliente || "—", "Informe N°:", info.informe || "—"],
      ["Proyecto:", info.proyecto || "—", "Muestra N°:", info.muestra || "—"],
      ["Localización / sondeo:", info.localizacion || "—", "Profundidad (m):", info.profundidad || "—"],
      ["Fecha de ensayo:", fecha(info.fechaEnsayo), "Fecha del informe:", fecha(info.fechaInforme)],
      ["Descripción de la muestra:", info.descripcion || "—", "", ""],
    ], { nEnc: 0, size: 8.5, alinear: ["l", "l", "l", "l"], negritaCol0: true, bordes: false });

    inf.seccion("Equipos utilizados");
    inf.tabla([3, 1.6], [["Equipo", "Código del equipo"]].concat(
      mod.equipos.map(([k, n]) => [n, eq[k] || "________________"])), { size: 8 });

    inf.seccion("Condiciones del ensayo");
    inf.tabla([2, 2.6], mod.pdf.condiciones(d, r).concat([
      ["Humedad relativa del ambiente (%)", F(Calc.num(ex.humedadRelativa), 1)],
      ["Temperatura del ambiente (°C)", F(Calc.num(ex.temperatura), 1)],
    ]), { nEnc: 0, size: 8.5, negritaCol0: true });

    mod.pdf.cuerpo(inf, d, r);

    inf.seccion("Resumen de resultados", 300);
    inf.tabla([2.6, 2], [["Parámetro", "Resultado"]].concat(mod.pdf.resumen(d, r)), { size: 8.5 });

    const obs = (ex.observaciones || "").trim();
    if (obs || r.avisos.length) {
      inf.seccion("Observaciones");
      if (obs) inf.parrafo(obs);
      r.avisos.forEach((a) => inf.parrafo("• " + a));
    }

    // Firmas
    inf.asegurar(110);
    inf.y += 46;
    const col = UTIL / 3;
    [["Auxiliar de ingeniería encargado", per.auxiliar], ["Ingeniero que revisa", per.ingeniero],
      ["Coordinador del laboratorio", per.coordinador]].forEach(([rol, nombre], i) => {
      const x0 = M_IZQ + i * col + 10, x1 = M_IZQ + (i + 1) * col - 10, xc = (x0 + x1) / 2;
      inf.pag.line(x0, inf.y, x1, inf.y, { color: "#000000", width: 0.6 });
      inf.pag.text(xc, inf.y + 11, "Firma", { size: 7, color: "#4D4D4D", anchor: "middle" });
      inf.pag.text(xc, inf.y + 23, nombre || "Nombre: ______________________", { size: 8.5, bold: !!nombre, anchor: "middle" });
      inf.pag.text(xc, inf.y + 34, rol, { size: 8, anchor: "middle" });
    });
    inf.y += 44;

    encabezadoYPie(inf, d, mod);
    return construir(inf.paginas, `${mod.nombre} – Informe ${info.informe || ""}`);
  }

  return { informe, notaMasas, fecha };
})();
