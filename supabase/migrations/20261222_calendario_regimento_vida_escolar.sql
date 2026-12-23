-- Aprovação de calendário/regimento + regularização da vida escolar
-- (Etapa 4 das melhorias GENPRO, aprovada pelo Eder em 22/12/2026).
-- Base: compilado GENPRO da Portaria SEDU 090-R/2022 (versão
-- 01.2026), art. 24 (calendário escolar e regimento específico de
-- cada escola aprovados/acompanhados pela SRE) e art. 23, XXII
-- (orientação sobre regularização da vida escolar). Normas de
-- conferência: Portaria SEDU 293-R/2026 (calendário 2027),
-- Portaria SEDU 001-R/2026 (Diretriz Regimental Comum + Guia de
-- Elaboração e Aprovação do Regimento Escolar) e Portaria SEDU
-- 168-R/2020 compilada pela GENPRO (avaliação, recuperação e
-- ajustamento pedagógico: classificação, reclassificação, avanço,
-- aproveitamento de estudos e complementação curricular).
--
-- aprovacoes_calendario_regimento: uma linha por fluxo de aprovação
-- (tipo 'calendario' ou 'regimento') de uma escola, com checklist
-- em jsonb (documentos, conferência com a norma vigente,
-- diligência/ajustes, aprovação, arquivamento/publicidade),
-- ano letivo de referência, situação, prazo, código E-Docs e
-- histórico. Os marcos do ano NÃO são duplicados aqui: continuam
-- em calendario_marcos (tela Calendário); o fluxo apenas referencia
-- o ano/modalidade.
--
-- casos_vida_escolar: registro opcional da orientação dada num caso
-- de regularização (escola, instituto, resumo, data, situação).
-- NÃO deve conter nome/documento do aluno (o app orienta isso);
-- mesmo assim a leitura é restritiva no padrão das demandas
-- sigilosas: sigilo 'sigiloso' só admin ou quem criou; e no painel
-- Gestão à Vista/exportação caso sigiloso nunca vira linha
-- individual, só contagem genérica (js/gestao-vista.js).
--
-- Migração idempotente: pode ser reaplicada sem duplicar nada.
create table if not exists public.aprovacoes_calendario_regimento (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('calendario', 'regimento')),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text not null,
  titulo text not null,
  ano_letivo integer,
  modalidade text,
  situacao text not null default 'em_elaboracao'
    check (situacao in ('em_elaboracao', 'aguardando_escola', 'em_analise',
                        'em_diligencia', 'aprovado', 'arquivado')),
  data_recebimento date,
  prazo date,
  data_aprovacao date,
  codigo_edocs text,
  norma_referencia text,
  observacao text,
  itens jsonb not null default '[]'::jsonb,
  historico jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists aprov_cal_reg_escola_idx
  on public.aprovacoes_calendario_regimento (escola, tipo, ano_letivo desc);

create index if not exists aprov_cal_reg_situacao_prazo_idx
  on public.aprovacoes_calendario_regimento (situacao, prazo);

create table if not exists public.casos_vida_escolar (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text,
  instituto text not null
    check (instituto in ('classificacao', 'reclassificacao', 'avanco',
                         'aproveitamento', 'complementacao',
                         'estudos_exterior', 'distorcao_idade_serie', 'outro')),
  resumo text not null,
  orientacao text,
  fundamento text,
  sigilo text not null default 'sigiloso'
    check (sigilo in ('normal', 'sigiloso')),
  data_orientacao date not null default current_date,
  situacao text not null default 'orientacao_dada'
    check (situacao in ('em_analise', 'orientacao_dada',
                        'aguardando_escola', 'concluido', 'arquivado')),
  historico jsonb not null default '[]'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists casos_vida_situacao_idx
  on public.casos_vida_escolar (situacao, data_orientacao desc);

alter table public.aprovacoes_calendario_regimento enable row level security;
alter table public.casos_vida_escolar enable row level security;

-- Fluxos de aprovação: padrão do app (leitura autenticados,
-- escrita só admin), como visitas_secretaria/auditorias_atos.
drop policy if exists leitura_todos on public.aprovacoes_calendario_regimento;
create policy leitura_todos on public.aprovacoes_calendario_regimento
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.aprovacoes_calendario_regimento;
create policy admin_escreve on public.aprovacoes_calendario_regimento
  for all to authenticated using (eh_admin()) with check (eh_admin());

-- Casos de vida escolar: leitura restritiva como demandas
-- sigilosas (normal: autenticados; sigiloso: admin ou criador),
-- escrita só admin. Anon não lê nada.
drop policy if exists leitura_todos on public.casos_vida_escolar;
drop policy if exists leitura_respeita_sigilo on public.casos_vida_escolar;
create policy leitura_respeita_sigilo on public.casos_vida_escolar
  for select to authenticated
  using (sigilo = 'normal' or eh_admin() or created_by = auth.uid());

drop policy if exists admin_escreve on public.casos_vida_escolar;
create policy admin_escreve on public.casos_vida_escolar
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.aprovacoes_calendario_regimento to authenticated;
grant select, insert, update, delete on public.casos_vida_escolar to authenticated;

notify pgrst, 'reload schema';
