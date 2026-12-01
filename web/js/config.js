/* ============================================================
   Configuração do app — este é o ÚNICO arquivo que você edita para
   ligar o banco de dados.

   Enquanto SUPABASE_URL e SUPABASE_ANON_KEY estiverem vazios, o app roda
   em MODO LOCAL: os dados ficam só neste navegador (bom para testar).

   Para ligar o modo nuvem:
     1. Supabase > Project Settings > API
     2. Copie "Project URL"  -> SUPABASE_URL
     3. Copie "anon public"  -> SUPABASE_ANON_KEY
        (a chave "anon" é feita para ficar no navegador; quem protege
         os dados são as regras de segurança do banco. NUNCA coloque aqui
         a chave "service_role".)
   ============================================================ */
window.DT_CONFIG = {
  SUPABASE_URL: 'https://soawcqjqlfvfxbnreuvr.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNvYXdjcWpxbGZ2ZnhibnJldXZyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwODA2OTcsImV4cCI6MjExMTY1NjY5N30.GJk1SHW4Oa3mBLOYE5Bi3dVaVc3M9jCZOtuLthZJMys'
};
