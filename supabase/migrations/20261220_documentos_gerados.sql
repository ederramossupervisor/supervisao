-- Documentos gerados pelo app gerador (supervisaodownload): cada documento
-- gerado é registrado aqui via REST com a chave anon (insert apenas, sem
-- leitura) e depois acompanhado na Biblioteca, aba "Gerados", até ser
-- localizado no E-Docs (status_edocs: aguardando -> encontrado /
-- nao_encontrado / ignorado).
create table if not exists public.documentos_gerados (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  escola_nome text,
  supervisor text,
  email text,
  data_documento date,
  dados jsonb not null default '{}'::jsonb,
  nome_arquivo text,
  pdf_url text,
  editavel_url text,
  status_edocs text not null default 'aguardando'
    check (status_edocs in ('aguardando', 'encontrado', 'nao_encontrado', 'ignorado')),
  codigo_edocs text,
  link_edocs text,
  edocs_id uuid references public.edocs(id) on delete set null,
  tentativas int not null default 0,
  ultima_verificacao timestamptz,
  localizado_em timestamptz,
  gerado_em timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists documentos_gerados_status_gerado_idx
  on public.documentos_gerados (status_edocs, gerado_em desc);
create index if not exists documentos_gerados_codigo_edocs_idx
  on public.documentos_gerados (codigo_edocs);

alter table public.documentos_gerados enable row level security;

-- Mesmo padrão de legislacoes/atos_autorizativos: leitura para
-- autenticados, escrita só admin.
drop policy if exists leitura_todos on public.documentos_gerados;
create policy leitura_todos on public.documentos_gerados
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.documentos_gerados;
create policy admin_escreve on public.documentos_gerados
  for all to authenticated using (eh_admin()) with check (eh_admin());

-- O app gerador grava com a chave anon pública: só INSERT, só dos tipos
-- conhecidos e só já nascendo "aguardando", sem código/link do E-Docs.
-- Anon não lê, não atualiza e não exclui.
drop policy if exists anon_insere_gerado on public.documentos_gerados;
create policy anon_insere_gerado on public.documentos_gerados
  for insert to anon
  with check (
    tipo in ('cuidador', 'justificativa', 'parecer', 'manifestacao',
             'eletivas', 'projeto', 'pca', 'localizacao_provisoria')
    and status_edocs = 'aguardando'
    and codigo_edocs is null
    and link_edocs is null
    and edocs_id is null
  );

grant select, insert, update, delete on public.documentos_gerados to authenticated;
grant insert on public.documentos_gerados to anon;
revoke select, update, delete, truncate, trigger, references
  on public.documentos_gerados from anon;

notify pgrst, 'reload schema';
