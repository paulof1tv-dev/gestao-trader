// Servidor de mentira que imita o pedaço do Supabase (login, PostgREST e Storage) usado pelo CLI.
// Serve só para testar a lógica do scripts/diario-cli.mjs sem precisar de uma conta de verdade.
import http from 'node:http';

export function criarFake({ email = 'paulo@teste.com', senha = 'segredo123', uid = 'u1', chaves = {} } = {}) {
  const validos = new Set(['tok']);       // tokens de sessão que o servidor aceita agora
  let proximo = 'tok', n = 0;
  const tabelas = {};     // nome -> Map(chave -> linha)
  const storage = new Map();   // caminho -> Buffer
  const log = [];
  let seq = 0;
  const tab = (n) => (tabelas[n] ||= new Map());

  const ler = (req) => new Promise((res) => { const p = []; req.on('data', (c) => p.push(c)); req.on('end', () => res(Buffer.concat(p))); });
  const enviar = (res, status, corpo) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(corpo === undefined ? '' : JSON.stringify(corpo)); };

  function chavesIn(v) {   // in.("a","b")
    const m = /^in\.\((.*)\)$/s.exec(v) || [];
    const out = []; const re = /"((?:[^"\\]|\\.)*)"/g; let x;
    while ((x = re.exec(m[1] || ''))) out.push(x[1].replace(/\\(.)/g, '$1'));
    return out;
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const corpo = await ler(req);
    log.push(`${req.method} ${url.pathname}${url.search}`);
    const p = url.pathname;
    try {
      if (p === '/functions/v1/sessao') {        // troca da chave pessoal (dtk_…) por uma sessão, como a Edge Function de verdade
        if (req.method !== 'POST') return enviar(res, 405, { erro: 'Use POST' });
        const { token } = JSON.parse(corpo.toString() || '{}');
        const k = chaves[token];
        if (!k || k.revogada) return enviar(res, 401, { erro: 'Chave inválida ou revogada.' });
        validos.add(proximo);
        return enviar(res, 200, { access_token: proximo, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: { id: uid, email } });
      }
      if (p === '/auth/v1/token') {
        const b = JSON.parse(corpo.toString());
        if (b.email !== email || b.password !== senha) return enviar(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
        return enviar(res, 200, { access_token: 'tok', user: { id: uid, email } });
      }
      if (!validos.has(String(req.headers.authorization || '').replace('Bearer ', ''))) return enviar(res, 401, { message: 'JWT expired' });

      let m;
      if ((m = /^\/rest\/v1\/(\w+)$/.exec(p))) {
        const nome = m[1], t = tab(nome), q = url.searchParams;
        if (req.method === 'GET') {
          let linhas = [...t.values()];
          const c = q.get('chave');
          if (c && c.startsWith('in.')) { const ks = chavesIn(c); linhas = linhas.filter((r) => ks.includes(r.chave)); }
          else if (c && c.startsWith('eq.')) linhas = linhas.filter((r) => r.chave === c.slice(3));
          for (const d of q.getAll('data')) {
            if (d.startsWith('eq.')) linhas = linhas.filter((r) => r.data === d.slice(3));
            if (d.startsWith('gte.')) linhas = linhas.filter((r) => r.data >= d.slice(4));
            if (d.startsWith('lte.')) linhas = linhas.filter((r) => r.data <= d.slice(4));
          }
          const sel = q.get('select');
          if (sel && sel !== '*') linhas = linhas.map((r) => Object.fromEntries(sel.split(',').map((k) => [k, r[k]])));
          const off = Number(q.get('offset') || 0), lim = Number(q.get('limit') || 1000);
          return enviar(res, 200, linhas.slice(off, off + lim));
        }
        if (req.method === 'POST') {
          const ignorar = /ignore-duplicates/.test(req.headers.prefer || '');
          const rows = JSON.parse(corpo.toString());
          for (const r of rows) {
            const DOCS_OK = { documentos: ['meta', 'config_pessoal', 'disciplina_pessoal'], documentos_compartilhados: ['config', 'curso', 'disciplina', 'backtests', 'backtests_candles'] };
            if (DOCS_OK[nome] && !DOCS_OK[nome].includes(r.chave)) return enviar(res, 400, { message: 'chave inválida para ' + nome });
            const esperado = DOCS_OK[nome] ? null : { dias: 'chave', setups: 'chave', agenda: 'chave', estudos: 'chave', licoes: 'chave' }[nome] ? 'chave' : 'user_id,chave';
            if (!DOCS_OK[nome] && (url.searchParams.get('on_conflict') !== esperado)) return enviar(res, 400, { message: `on_conflict errado para ${nome}: ${url.searchParams.get('on_conflict')} (esperado ${esperado})` });
            if (DOCS_OK[nome] && url.searchParams.get('on_conflict') !== (nome === 'documentos' ? 'user_id,chave' : 'chave')) return enviar(res, 400, { message: 'on_conflict errado para ' + nome });
            if (['agenda', 'dias', 'dias_pessoal', 'operacoes', 'alertas', 'licoes'].includes(nome) && !/^\d{4}-\d{2}-\d{2}$/.test(r.data || '')) return enviar(res, 400, { message: 'null value in column "data"' });
            const ja = t.get(r.chave);
            if (ja && ignorar) continue;
            const agora = new Date(Date.now() + (seq++)).toISOString();
            t.set(r.chave, { id: ja ? ja.id : `id${seq}`, user_id: uid, created_at: ja ? ja.created_at : agora, ...r, updated_at: agora });
          }
          return enviar(res, 201);
        }
        if (req.method === 'DELETE') {
          const c = (q.get('chave') || '').replace(/^eq\./, '');
          const r = t.get(c);
          if (!r) return enviar(res, 200, []);
          t.delete(c);
          return enviar(res, 200, [r]);
        }
      }
      if ((m = /^\/storage\/v1\/object\/compartilhado\/(.+)$/.exec(p)) && req.method === 'POST') {
        storage.set('compartilhado/' + decodeURIComponent(m[1]), corpo);          // pasta compartilhada: o caminho vale para todas as contas
        return enviar(res, 200, { Key: 'compartilhado/' + m[1] });
      }
      if ((m = /^\/storage\/v1\/object\/prints\/(.+)$/.exec(p)) && req.method === 'POST') {
        const caminho = decodeURIComponent(m[1]);
        if (storage.has(caminho) && req.headers['x-upsert'] !== 'true') return enviar(res, 409, { message: 'já existe' });
        storage.set(caminho, corpo);
        return enviar(res, 200, { Key: 'prints/' + caminho });
      }
      if (p === '/storage/v1/object/list/prints' && req.method === 'POST') {
        const { prefix } = JSON.parse(corpo.toString());
        const lista = [...storage.keys()].filter((k) => k.startsWith(prefix + '/')).map((k) => ({ name: k.slice(prefix.length + 1) }));
        return enviar(res, 200, lista);
      }
      if (p === '/storage/v1/object/prints' && req.method === 'DELETE') {
        const { prefixes } = JSON.parse(corpo.toString());
        prefixes.forEach((k) => storage.delete(k));
        return enviar(res, 200, prefixes.map((name) => ({ name })));
      }
      enviar(res, 404, { message: 'rota desconhecida: ' + req.method + ' ' + p });
    } catch (e) {
      enviar(res, 500, { message: e.message });
    }
  });

  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({
    url: `http://127.0.0.1:${server.address().port}`, tabelas, storage, log, uid, email, senha, chaves,
    expirar: () => { validos.delete(proximo); proximo = 'tok' + (++n); },       // a sessão atual deixa de valer (simula a 1 hora passando)
    fechar: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }),
  })));
}
