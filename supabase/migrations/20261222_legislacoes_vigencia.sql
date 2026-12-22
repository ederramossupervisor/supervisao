-- Legislações não vigentes podem ficar na Biblioteca sinalizadas como
-- históricas (para históricos com a legislação da época), com filtro
-- Todas/Vigentes/Históricas. Registros existentes e novos nascem vigentes;
-- marcar como histórica é decisão manual no formulário de edição.
alter table public.legislacoes
  add column if not exists vigencia text not null default 'vigente'
  constraint legislacoes_vigencia_check check (vigencia in ('vigente', 'historica'));

comment on column public.legislacoes.vigencia is
  'vigente = norma em vigor; historica = não vigente, mantida só para consulta histórica';
