// Troca uma chave pessoal de API (dtk_…) por uma sessão de 1 hora da PRÓPRIA pessoa.
//
// Depois da troca, o programa (Claude Code, Cowork, curl…) usa o access_token nas chamadas normais do Supabase
// (REST e Storage) e valem exatamente as mesmas regras de segurança do site: a chave do Paulo só alcança o que
// o Paulo alcança. Esta função só entrega a credencial; quem decide o que pode ler e gravar é o banco (RLS).
//
// Sem dependências do Deno: recebe os clientes prontos, para dar para testar em Node (tests/sessao.test.mjs).

const FORMATO = /^dtk_[0-9a-f]{64}$/;
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export async function sha256(txt) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function resp(status, corpo) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
  });
}

/**
 * req: Request (POST com {"token":"dtk_…"}).
 * admin: cliente com a chave de serviço (lê api_tokens e gera o link). pub: cliente com a chave pública (abre a sessão).
 * Use um "pub" NOVO a cada chamada: a sessão fica guardada no cliente.
 */
export async function sessao(req, { admin, pub }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return resp(405, { erro: 'Use POST com o corpo {"token":"dtk_…"}.' });

  let corpo;
  try { corpo = await req.json(); } catch (e) { return resp(400, { erro: 'Corpo inválido: envie JSON no formato {"token":"dtk_…"}.' }); }
  const token = corpo && typeof corpo.token === 'string' ? corpo.token.trim() : '';
  if (!FORMATO.test(token)) return resp(401, { erro: 'Chave inválida.' });          // formato errado: nem consulta o banco

  const hash = await sha256(token);
  const { data: k, error } = await admin.from('api_tokens').select('id, user_id, revogado_em').eq('token_hash', hash).maybeSingle();
  if (error) return resp(500, { erro: 'Não consegui consultar a chave. Tente de novo.' });
  if (!k || k.revogado_em) return resp(401, { erro: 'Chave inválida ou revogada.' });

  const { data: u, error: eu } = await admin.auth.admin.getUserById(k.user_id);
  if (eu || !u || !u.user || !u.user.email) return resp(401, { erro: 'Chave inválida.' });

  // abre uma sessão real para a pessoa dona da chave (sem senha e sem enviar e-mail)
  const { data: link, error: el } = await admin.auth.admin.generateLink({ type: 'magiclink', email: u.user.email });
  if (el || !link || !link.properties || !link.properties.hashed_token) return resp(500, { erro: 'Não consegui abrir a sessão.' });
  const { data: s, error: es } = await pub.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token });
  if (es || !s || !s.session) return resp(500, { erro: 'Não consegui abrir a sessão.' });

  try { await admin.from('api_tokens').update({ ultimo_uso: new Date().toISOString() }).eq('id', k.id); } catch (e) { /* só informativo */ }

  const ses = s.session;
  return resp(200, {
    access_token: ses.access_token, refresh_token: ses.refresh_token, token_type: 'bearer',
    expires_in: ses.expires_in, expires_at: ses.expires_at,
    user: { id: u.user.id, email: u.user.email },
  });
}
