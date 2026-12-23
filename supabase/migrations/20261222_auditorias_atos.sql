-- Auditoria de atos × documentos por escola (Etapa 1 GENPRO, pedido do
-- Eder em 22/12/2026). Base: Portaria SEDU 090-R/2022 compilada
-- (versão 01.2026), art. 23, VIII (auditoria da vigência dos atos e da
-- sua correspondência nos registros e documentos da escola), arts. 24
-- e 26–27 (planilha de atos, SEGES, pasta da escola, Gestão à Vista).
-- Checklist salvo em jsonb: [{chave, grupo, titulo, descricao, base,
-- norma_busca, situacao (pendente|conforme|divergente|nao_aplica),
-- divergencia, providencia, data, historico:[{data, situacao,
-- divergencia, providencia}]}] — gerado por js/gestao-vista.js.
-- Migração idempotente: pode ser reaplicada sem duplicar nada.
create table if not exists public.auditorias_atos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text not null,
  titulo text not null,
  data_auditoria date not null default current_date,
  status text not null default 'em_andamento'
    check (status in ('em_andamento', 'concluida', 'arquivada')),
  itens jsonb not null default '[]'::jsonb,
  observacao text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists auditorias_atos_escola_data_idx
  on public.auditorias_atos (escola, data_auditoria desc);

alter table public.auditorias_atos enable row level security;

-- Mesmo padrão de protocolo_acompanhamentos/renovacoes: leitura para
-- autenticados, escrita só admin.
drop policy if exists leitura_todos on public.auditorias_atos;
create policy leitura_todos on public.auditorias_atos
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.auditorias_atos;
create policy admin_escreve on public.auditorias_atos
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.auditorias_atos to authenticated;

notify pgrst, 'reload schema';
