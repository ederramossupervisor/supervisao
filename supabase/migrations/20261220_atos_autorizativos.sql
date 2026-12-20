-- Atos autorizativos das escolas acompanhadas (criação, credenciamento,
-- aprovação de modalidade/etapa, renovações), consultáveis na Biblioteca,
-- aba "Atos das escolas". Dados importados em 20/12/2026 a partir do
-- levantamento de atos autorizativos das três escolas do supervisor.
create table if not exists public.atos_autorizativos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text not null,
  municipio text,
  ano int,
  ato text not null,
  natureza text,
  modalidade text,
  validade text,
  vencimento text,
  vencimento_data date,
  publicacao text,
  link_oficial text,
  observacoes text,
  alerta text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.atos_autorizativos enable row level security;

-- Mesmo padrão de legislacoes: leitura para autenticados, escrita só admin.
drop policy if exists leitura_todos on public.atos_autorizativos;
create policy leitura_todos on public.atos_autorizativos
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.atos_autorizativos;
create policy admin_escreve on public.atos_autorizativos
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.atos_autorizativos to authenticated;
