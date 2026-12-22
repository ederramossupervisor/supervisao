-- Protocolo/guia de credenciamento e renovação (pedido do Eder em 22/12/2026).
-- Acompanhamentos com checklist clicável salvo no banco: itens em jsonb
-- [{chave, fase, titulo, descricao, documentos, responsavel, prazo, base,
--   norma_busca, norma_url, feito, data, observacao}], gerados a partir do
-- guia (js/protocolo.js) conforme tipo de processo e modalidade/oferta.
-- Base normativa do conteúdo: Resolução CEE-ES 3.777/2014 (arts. 13–20,
-- 47, 54, 69, 128–129, 389) e Resolução CEE-ES 9.110/2025 (protocolo na
-- SRE em abril/outubro, via E-Docs); materiais orientativos do CEE-ES e
-- compilados GENPRO/SEDU citados na tela do protocolo.
create table if not exists public.protocolo_acompanhamentos (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid references public.escolas(id) on delete set null,
  escola text not null,
  titulo text not null,
  tipo_processo text not null default 'renovacao_credenciamento',
  modalidade text not null default 'instituicao',
  oferta text,
  vencimento_data date,
  janela_protocolo text,
  status text not null default 'em_andamento',
  renovacao_id uuid references public.renovacoes(id) on delete set null,
  ato_id uuid references public.atos_autorizativos(id) on delete set null,
  codigo_edocs text,
  observacao text,
  itens jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.protocolo_acompanhamentos enable row level security;

drop policy if exists leitura_todos on public.protocolo_acompanhamentos;
create policy leitura_todos on public.protocolo_acompanhamentos
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.protocolo_acompanhamentos;
create policy admin_escreve on public.protocolo_acompanhamentos
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.protocolo_acompanhamentos to authenticated;
