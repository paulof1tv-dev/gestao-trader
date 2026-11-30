// Gera os ícones do app (PNG + SVG) sem nenhuma dependência.
// Uso:  node scripts/gerar-icones.mjs
// Saída: web/icons/icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon-180.png
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = join(RAIZ, 'web', 'icons');
mkdirSync(SAIDA, { recursive: true });

/* ---------- desenho (coordenadas 0..1) ---------- */
const FUNDO = [20, 24, 28];          // grafite
const ALTA = [47, 163, 107];         // verde (compra)
const BAIXA = [214, 84, 63];         // vermelho (venda)

// velas no espaço do "conteúdo"; x centro, largura, corpo [y0,y1], pavio [y0,y1]
const VELAS = [
  { x: 0.25, w: 0.15, corpo: [0.46, 0.70], pavio: [0.36, 0.78], cor: BAIXA },
  { x: 0.50, w: 0.15, corpo: [0.30, 0.62], pavio: [0.20, 0.70], cor: ALTA },
  { x: 0.75, w: 0.15, corpo: [0.18, 0.48], pavio: [0.10, 0.56], cor: ALTA },
];
const PAVIO_W = 0.028;
const CENTRO_Y = 0.44;               // centro vertical do conteúdo

// variante: escala do conteúdo, cantos arredondados e fundo
const VARIANTES = {
  normal:   { escala: 0.90, raio: 0.22, sangrado: false },   // ícone "any" com cantos arredondados
  maskable: { escala: 0.62, raio: 0,    sangrado: true  },   // zona segura: círculo de 40% do lado
  apple:    { escala: 0.86, raio: 0,    sangrado: true  },   // o iOS arredonda sozinho; precisa ser opaco
};

function dentroRoundRect(x, y, r) {
  if (r <= 0) return true;
  const dx = Math.max(r - x, x - (1 - r), 0);
  const dy = Math.max(r - y, y - (1 - r), 0);
  return dx * dx + dy * dy <= r * r;
}

function cor(x, y, v) {
  // devolve [r,g,b,a] ou null se transparente
  if (!v.sangrado && !dentroRoundRect(x, y, v.raio)) return null;
  const cx = 0.5 + (x - 0.5) / v.escala;
  const cy = CENTRO_Y + (y - 0.5) / v.escala;
  for (const vela of VELAS) {
    if (Math.abs(cx - vela.x) <= vela.w / 2 && cy >= vela.corpo[0] && cy <= vela.corpo[1]) return [...vela.cor, 255];
    if (Math.abs(cx - vela.x) <= PAVIO_W / 2 && cy >= vela.pavio[0] && cy <= vela.pavio[1]) return [...vela.cor, 255];
  }
  return [...FUNDO, 255];
}

/* ---------- rasterização com supersampling ---------- */
function rasterizar(tam, v) {
  const N = 4;                                   // 4x4 amostras por pixel
  const px = Buffer.alloc(tam * tam * 4);
  for (let j = 0; j < tam; j++) {
    for (let i = 0; i < tam; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < N; sj++) {
        for (let si = 0; si < N; si++) {
          const c = cor((i + (si + 0.5) / N) / tam, (j + (sj + 0.5) / N) / tam, v);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a += 255; }   // alfa pré-multiplicado
        }
      }
      const n = N * N, o = (j * tam + i) * 4;
      if (a > 0) {
        px[o] = Math.round(r / (a / 255));
        px[o + 1] = Math.round(g / (a / 255));
        px[o + 2] = Math.round(b / (a / 255));
        px[o + 3] = Math.round(a / n);
      }
    }
  }
  return px;
}

/* ---------- codificador PNG ---------- */
const TAB = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TAB[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloco(tipo, dados) {
  const len = Buffer.alloc(4); len.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([len, corpo, crc]);
}
function png(tam, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tam, 0); ihdr.writeUInt32BE(tam, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;   // 8 bits, RGBA
  const linhas = Buffer.alloc((tam * 4 + 1) * tam);
  for (let j = 0; j < tam; j++) {
    linhas[j * (tam * 4 + 1)] = 0;                                      // filtro "nenhum"
    rgba.copy(linhas, j * (tam * 4 + 1) + 1, j * tam * 4, (j + 1) * tam * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', ihdr), bloco('IDAT', deflateSync(linhas, { level: 9 })), bloco('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- SVG (mesma geometria) ---------- */
function svg() {
  const v = VARIANTES.normal, S = 512;
  const f = (n) => +(n * S).toFixed(2);
  const mx = (cx) => 0.5 + (cx - 0.5) * v.escala;
  const my = (cy) => 0.5 + (cy - CENTRO_Y) * v.escala;
  const hex = (c) => '#' + c.map((n) => n.toString(16).padStart(2, '0')).join('');
  let corpo = `<rect width="${S}" height="${S}" rx="${f(v.raio)}" fill="${hex(FUNDO)}"/>`;
  for (const vela of VELAS) {
    const wx = mx(vela.x) - (PAVIO_W * v.escala) / 2;
    corpo += `<rect x="${f(wx)}" y="${f(my(vela.pavio[0]))}" width="${f(PAVIO_W * v.escala)}" height="${f((vela.pavio[1] - vela.pavio[0]) * v.escala)}" fill="${hex(vela.cor)}"/>`;
    const bx = mx(vela.x) - (vela.w * v.escala) / 2;
    corpo += `<rect x="${f(bx)}" y="${f(my(vela.corpo[0]))}" width="${f(vela.w * v.escala)}" height="${f((vela.corpo[1] - vela.corpo[0]) * v.escala)}" fill="${hex(vela.cor)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">${corpo}</svg>\n`;
}

/* ---------- saída ---------- */
const alvos = [
  ['icon-192.png', 192, 'normal'],
  ['icon-512.png', 512, 'normal'],
  ['icon-maskable-512.png', 512, 'maskable'],
  ['apple-touch-icon-180.png', 180, 'apple'],
];
for (const [nome, tam, variante] of alvos) {
  const arq = png(tam, rasterizar(tam, VARIANTES[variante]));
  writeFileSync(join(SAIDA, nome), arq);
  console.log('gerado', nome, `${tam}x${tam}`, arq.length, 'bytes');
}
writeFileSync(join(SAIDA, 'icon.svg'), svg());
console.log('gerado icon.svg');
