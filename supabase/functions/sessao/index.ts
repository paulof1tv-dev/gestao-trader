// Edge Function "sessao" — ver logica.mjs.
// Publicar:  supabase functions deploy sessao --no-verify-jwt --project-ref <ref>
// (--no-verify-jwt porque quem chama só tem a chave dtk_…, ainda não tem sessão.)
// SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY são entregues pelo próprio Supabase à função:
// nenhum segredo vai para o repositório.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { sessao } from './logica.mjs';

const opcoes = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

Deno.serve((req: Request) => {
  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, opcoes);
  const pub = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, opcoes);     // um cliente novo por chamada: a sessão fica nele
  return sessao(req, { admin, pub });
});
