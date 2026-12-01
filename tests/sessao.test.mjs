// Testes da função "sessao" (troca da chave dtk_… por uma sessão) com clientes do Supabase de mentira.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sessao, sha256 } from '../supabase/functions/sessao/logica.mjs';

const TOKEN = 'dtk_' + 'a1b2c3d4'.repeat(8);                 // 64 hexadecimais
const EMAIL = 'paulo@teste.com';

function montar({ chaves = {}, usuario = { id: 'u-paulo', email: EMAIL }, falhaLink = false, falhaOtp = false, falhaBanco = false } = {}) {
  const log = { consultas: [], links: [], otps: [], usos: [] };
  const admin = {
    from(tabela) {
      assert.equal(tabela, 'api_tokens');
      return {
        select() { return { eq(col, hash) { log.consultas.push([col, hash]); return { maybeSingle: async () => falhaBanco ? { data: null, error: { message: 'x' } } : { data: chaves[hash] || null, error: null } }; } }; },
        update(v) { return { eq: async (col, id) => { log.usos.push([id, v]); return { error: null }; } }; },
      };
    },
    auth: { admin: {
      getUserById: async (id) => ({ data: { user: usuario && id === usuario.id ? usuario : null }, error: null }),
      generateLink: async (a) => { log.links.push(a); return falhaLink ? { data: null, error: { message: 'x' } } : { data: { properties: { hashed_token: 'HASH-DO-LINK' } }, error: null }; },
    } },
  };
  const pub = { auth: { verifyOtp: async (a) => { log.otps.push(a); return falhaOtp ? { data: null, error: { message: 'x' } } : { data: { session: { access_token: 'JWT-DA-PESSOA', refresh_token: 'REFRESH', expires_in: 3600, expires_at: 1900000000 } }, error: null }; } } };
  return { admin, pub, log };
}
const post = (corpo, metodo = 'POST') => new Request('http://x/sessao', { method: metodo, body: metodo === 'POST' ? (typeof corpo === 'string' ? corpo : JSON.stringify(corpo)) : undefined, headers: { 'Content-Type': 'application/json' } });
const json = async (r) => ({ status: r.status, corpo: await r.json() });

test('chave válida devolve a sessão DA PESSOA dona da chave e marca o último uso', async () => {
  const hash = await sha256(TOKEN);
  const m = montar({ chaves: { [hash]: { id: 'k1', user_id: 'u-paulo', revogado_em: null } } });
  const r = await sessao(post({ token: TOKEN }), m);
  const { status, corpo } = await json(r);
  assert.equal(status, 200);
  assert.deepEqual(corpo, { access_token: 'JWT-DA-PESSOA', refresh_token: 'REFRESH', token_type: 'bearer', expires_in: 3600, expires_at: 1900000000, user: { id: 'u-paulo', email: EMAIL } });
  assert.deepEqual(m.log.consultas, [['token_hash', hash]]);                      // procurou pelo RESUMO, nunca pelo texto da chave
  assert.deepEqual(m.log.links, [{ type: 'magiclink', email: EMAIL }]);          // abriu a sessão do e-mail do dono
  assert.deepEqual(m.log.otps, [{ type: 'magiclink', token_hash: 'HASH-DO-LINK' }]);
  assert.equal(m.log.usos[0][0], 'k1'); assert.ok(m.log.usos[0][1].ultimo_uso);
  assert.equal(r.headers.get('Cache-Control'), 'no-store');
});

test('o texto da chave nunca vai para o banco nem aparece nas respostas', async () => {
  const hash = await sha256(TOKEN);
  const m = montar({ chaves: {} });
  const r = await sessao(post({ token: TOKEN }), m);
  assert.equal(r.status, 401);
  const txt = JSON.stringify(m.log) + JSON.stringify(await r.json());
  assert.ok(!txt.includes(TOKEN), 'o texto da chave não pode aparecer');
  assert.ok(txt.includes(hash));
});

test('chave revogada, desconhecida ou mal formada é recusada', async () => {
  const hash = await sha256(TOKEN);
  const revogada = montar({ chaves: { [hash]: { id: 'k1', user_id: 'u-paulo', revogado_em: '2026-12-01T00:00:00Z' } } });
  assert.equal((await sessao(post({ token: TOKEN }), revogada)).status, 401);
  assert.equal(revogada.log.links.length, 0);                                    // nem tenta abrir sessão
  const desconhecida = montar();
  assert.equal((await sessao(post({ token: TOKEN }), desconhecida)).status, 401);
  for (const ruim of ['', 'abc', 'dtk_curta', 'dtk_' + 'z'.repeat(64), TOKEN + 'x', null, 123, undefined]) {
    const m = montar();
    assert.equal((await sessao(post({ token: ruim }), m)).status, 401, 'formato: ' + String(ruim));
    assert.equal(m.log.consultas.length, 0);                                      // formato errado nem consulta o banco
  }
});

test('corpo inválido, método errado e preflight de CORS', async () => {
  assert.equal((await sessao(post('{ quebrado'), montar())).status, 400);
  assert.equal((await sessao(post(null, 'GET'), montar())).status, 405);
  const o = await sessao(new Request('http://x/sessao', { method: 'OPTIONS' }), montar());
  assert.equal(o.status, 204); assert.equal(o.headers.get('Access-Control-Allow-Origin'), '*');
});

test('falhas internas viram erro genérico (sem vazar detalhes) e não marcam uso', async () => {
  const hash = await sha256(TOKEN);
  const k = { [hash]: { id: 'k1', user_id: 'u-paulo', revogado_em: null } };
  for (const falha of [{ falhaBanco: true }, { falhaLink: true }, { falhaOtp: true }]) {
    const m = montar({ chaves: k, ...falha });
    const { status, corpo } = await json(await sessao(post({ token: TOKEN }), m));
    assert.equal(status, 500); assert.ok(corpo.erro); assert.ok(!JSON.stringify(corpo).includes('message'));
    assert.equal(m.log.usos.length, 0);
  }
  const semUsuario = montar({ chaves: k, usuario: null });
  assert.equal((await sessao(post({ token: TOKEN }), semUsuario)).status, 401);   // dono apagado: a chave não vale mais
});

test('o resumo é SHA-256 de verdade (confere com o valor conhecido)', async () => {
  assert.equal(await sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
