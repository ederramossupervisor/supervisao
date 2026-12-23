-- Notificação de não conformidade + demandas específicas
-- (Etapa 3 das melhorias GENPRO, aprovada pelo Eder em 22/12/2026).
-- Base: compilado GENPRO da Portaria SEDU 090-R/2022 (versão
-- 01.2026), art. 23, §2º (constatada a não conformidade, o supervisor
-- notifica a direção da escola por escrito, com providências e
-- prazo) e art. 28 (demandas específicas: denúncia, Fale Conosco,
-- Ministério Público/Justiça/PGE, cidadão e Unidade Central SEDU).
--
-- notificacoes_nao_conformidade: uma linha por ofício/notificação.
-- origem_tipo/origem_id/origem_descricao vinculam ao alerta que a
-- gerou (ato vencido, divergência de auditoria, visita à secretaria,
-- pasta documental faltante) ou 'manual'. documento_gerado_id liga
-- ao registro criado no histórico Gerados (documentos_gerados, tipo
-- 'notificacao_nao_conformidade', status_edocs 'ignorado': não é
-- documento do gerador aguardando E-Docs). Status 'enviada' com
-- prazo vencido é exibido no app como "vencida sem resposta"
-- (derivado); o valor também é aceito na tabela para registro
-- manual. historico jsonb: [{data, evento, detalhe}].
-- O app NUNCA envia a notificação: gera o texto para o supervisor
-- revisar, copiar/compartilhar e enviar pelos canais dele.
--
-- demandas_especificas: fila/registro das demandas do art. 28.
-- sigilo 'sigiloso' tem leitura restrita (ver políticas abaixo):
-- só admin ou quem criou a demanda lê a linha; os demais
-- autenticados nem veem a linha pela API. No painel Gestão à Vista
-- e na exportação, demandas sigilosas aparecem só como contagem
-- genérica, sem escola, assunto ou descrição (js/gestao-vista.js).
-- historico jsonb: [{data, evento, detalhe}].
--
-- Migração idempotente: pode ser reaplicada sem duplicar nada.
create table if not exists public.notificacoes_nao_conformidade (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text not null,
  titulo text not null,
  origem_tipo text not null default 'manual'
    check (origem_tipo in ('manual', 'ato_vencido', 'auditoria',
                           'visita_secretaria', 'pasta_documental', 'demanda')),
  origem_id uuid,
  origem_descricao text,
  nao_conformidade text not null,
  fundamento text,
  providencias text,
  prazo date,
  texto text,
  status text not null default 'rascunho'
    check (status in ('rascunho', 'enviada', 'resposta_recebida',
                      'resolvida', 'vencida_sem_resposta', 'arquivada')),
  data_envio date,
  canal_envio text,
  resposta text,
  data_resposta date,
  historico jsonb not null default '[]'::jsonb,
  documento_gerado_id uuid references public.documentos_gerados(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notificacoes_nc_escola_idx
  on public.notificacoes_nao_conformidade (escola, created_at desc);

create index if not exists notificacoes_nc_status_prazo_idx
  on public.notificacoes_nao_conformidade (status, prazo);

create table if not exists public.demandas_especificas (
  id uuid primary key default gen_random_uuid(),
  origem text not null default 'outra'
    check (origem in ('denuncia', 'fale_conosco',
                      'ministerio_publico_justica_pge', 'cidadao_edocs',
                      'cidadao_email', 'cidadao_presencial',
                      'unidade_central_sedu', 'outra')),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text,
  assunto text not null,
  descricao text,
  sigilo text not null default 'normal'
    check (sigilo in ('normal', 'sigiloso')),
  data_recebimento date not null default current_date,
  prazo_resposta date,
  situacao text not null default 'recebida'
    check (situacao in ('recebida', 'em_analise', 'aguardando_escola',
                        'aguardando_sedu', 'respondida', 'concluida', 'arquivada')),
  providencias text,
  resposta text,
  data_resposta date,
  codigo_edocs text,
  historico jsonb not null default '[]'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists demandas_esp_situacao_prazo_idx
  on public.demandas_especificas (situacao, prazo_resposta);

create index if not exists demandas_esp_escola_idx
  on public.demandas_especificas (escola, data_recebimento desc);

alter table public.notificacoes_nao_conformidade enable row level security;
alter table public.demandas_especificas enable row level security;

-- Notificações: mesmo padrão de auditorias_atos/visitas_secretaria
-- (leitura para autenticados, escrita só admin).
drop policy if exists leitura_todos on public.notificacoes_nao_conformidade;
create policy leitura_todos on public.notificacoes_nao_conformidade
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.notificacoes_nao_conformidade;
create policy admin_escreve on public.notificacoes_nao_conformidade
  for all to authenticated using (eh_admin()) with check (eh_admin());

-- Demandas: escrita só admin (padrão do app) e leitura mais
-- restritiva que o padrão por causa do sigilo — demanda normal é
-- legível por autenticados; demanda sigilosa só pelo admin ou por
-- quem a criou (created_by). Anon não lê nada.
drop policy if exists leitura_todos on public.demandas_especificas;
drop policy if exists leitura_respeita_sigilo on public.demandas_especificas;
create policy leitura_respeita_sigilo on public.demandas_especificas
  for select to authenticated
  using (sigilo = 'normal' or eh_admin() or created_by = auth.uid());

drop policy if exists admin_escreve on public.demandas_especificas;
create policy admin_escreve on public.demandas_especificas
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.notificacoes_nao_conformidade to authenticated;
grant select, insert, update, delete on public.demandas_especificas to authenticated;

notify pgrst, 'reload schema';
