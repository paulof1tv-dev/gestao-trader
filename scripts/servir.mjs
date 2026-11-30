#!/usr/bin/env node
// Servidor local simples para testar o app (pasta web/) no navegador. Sem dependências.
// Uso:  node scripts/servir.mjs [porta]      depois abra  http://localhost:8080
// Teste do modo nuvem sem conta:  node scripts/servir.mjs 8081 --fake   (injeta um Supabase simulado, só neste servidor local)
// (o app instalável/PWA precisa de http://localhost ou https; abrir o arquivo direto não registra o service worker)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const FAKE = process.argv.includes('--fake');
const PORTA = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) || process.env.PORT || 8080);
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
};

http.createServer(async (req, res) => {
  try {
    let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (caminho.endsWith('/')) caminho += 'index.html';
    const arq = normalize(join(RAIZ, caminho));
    if (arq !== RAIZ && !arq.startsWith(RAIZ + sep)) { res.writeHead(403).end('Proibido'); return; }
    const info = await stat(arq).catch(() => null);
    if (!info || !info.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Não encontrado'); return; }
    let dados = await readFile(arq);
    if (FAKE && caminho === '/js/config.js') {
      const sim = await readFile(join(RAIZ, '..', 'tests', 'browser-fake-supabase.js'));
      dados = Buffer.from("window.DT_CONFIG = { SUPABASE_URL: 'https://simulado.supabase.co', SUPABASE_ANON_KEY: 'simulada' };\n" + sim);
    }
    res.writeHead(200, { 'Content-Type': TIPOS[extname(arq).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(dados);
  } catch (e) {
    res.writeHead(500).end('Erro: ' + e.message);
  }
}).listen(PORTA, '127.0.0.1', () => console.log(`Diário B3 em http://localhost:${PORTA}  (Ctrl+C para parar)`));
