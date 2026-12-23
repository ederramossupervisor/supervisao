-- Visita in loco à secretaria escolar + pasta documental da escola
-- (Etapa 2 das melhorias GENPRO, aprovada pelo Eder em 22/12/2026).
-- Base: compilado GENPRO da Portaria SEDU 090-R/2022 (versão
-- 01.2026), arts. 22–23 — em especial o art. 23, VII (pasta
-- documental da escola) e a visita à secretaria com conferência de
-- prontuários por amostragem, atas, listas de concluintes, diários
-- de classe, livro de ponto × aulas na plataforma, escrituração e
-- guarda de documentos.
--
-- visitas_secretaria: uma linha por visita; agendamento_id vincula à
-- visita já existente na Agenda (sem duplicar a agenda). Checklist
-- em jsonb: [{chave, grupo, titulo, descricao, base, norma_busca,
-- situacao (pendente|conforme|divergente|nao_aplica), observacao,
-- providencia, prazo, data, historico:[{data, situacao, observacao,
-- providencia, prazo}]}] — gerado por js/regulacao.js.
--
-- pastas_documentais: UMA linha por escola (índice único em
-- escola_id), conferida dentro da visita à secretaria ou
-- separadamente, sem duplicar registro; ultima_visita_id guarda a
-- visita em que foi conferida por último. Checklist em jsonb:
-- [{chave, grupo, titulo, descricao, base, norma_busca,
-- situacao (pendente|existe|falta|nao_aplica), observacao,
-- data_conferencia, historico:[{data, situacao, observacao}]}].
--
-- Migração idempotente: pode ser reaplicada sem duplicar nada.
create table if not exists public.visitas_secretaria (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text not null,
  titulo text not null,
  data_visita date not null default current_date,
  status text not null default 'em_andamento'
    check (status in ('em_andamento', 'concluida', 'arquivada')),
  agendamento_id uuid references public.agendamentos(id) on delete set null,
  participantes text,
  observacao text,
  itens jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists visitas_secretaria_escola_data_idx
  on public.visitas_secretaria (escola, data_visita desc);

create index if not exists visitas_secretaria_agendamento_idx
  on public.visitas_secretaria (agendamento_id);

create table if not exists public.pastas_documentais (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text not null,
  titulo text not null,
  status text not null default 'em_andamento'
    check (status in ('em_andamento', 'concluida', 'arquivada')),
  ultima_visita_id uuid references public.visitas_secretaria(id) on delete set null,
  observacao text,
  itens jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Uma pasta documental por escola: conferir na visita ou fora dela
-- atualiza o mesmo registro.
create unique index if not exists pastas_documentais_escola_unica_idx
  on public.pastas_documentais (escola_id)
  where escola_id is not null;

create index if not exists pastas_documentais_escola_idx
  on public.pastas_documentais (escola);

alter table public.visitas_secretaria enable row level security;
alter table public.pastas_documentais enable row level security;

-- Mesmo padrão de auditorias_atos/protocolo_acompanhamentos:
-- leitura para autenticados, escrita só admin.
drop policy if exists leitura_todos on public.visitas_secretaria;
create policy leitura_todos on public.visitas_secretaria
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.visitas_secretaria;
create policy admin_escreve on public.visitas_secretaria
  for all to authenticated using (eh_admin()) with check (eh_admin());

drop policy if exists leitura_todos on public.pastas_documentais;
create policy leitura_todos on public.pastas_documentais
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.pastas_documentais;
create policy admin_escreve on public.pastas_documentais
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.visitas_secretaria to authenticated;
grant select, insert, update, delete on public.pastas_documentais to authenticated;

notify pgrst, 'reload schema';
