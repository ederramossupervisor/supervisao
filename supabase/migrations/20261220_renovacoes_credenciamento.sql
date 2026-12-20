-- Fluxo de renovação de credenciamento/aprovação dos atos autorizativos.
-- Base: Resolução CEE-ES 3.777/2014, arts. 13–20 (renovação a cada 5 anos,
-- mesma documentação do pedido inicial + relatório sintético de
-- autoavaliação + declaração ARF/LAAC da SRE) e Resolução CEE-ES
-- 9.110/2025 (protocolo na SRE em abril ou outubro; requerimento ao
-- Secretário via E-Docs, autuado pelo diretor em escola estadual).
-- Etapas do checklist ficam em jsonb: [{chave, titulo, responsavel, base,
-- status, data, observacao}] — o fluxo é editado como um todo na tela.
create table if not exists public.renovacoes (
  id uuid primary key default gen_random_uuid(),
  ato_id uuid references public.atos_autorizativos(id) on delete set null,
  escola text not null,
  titulo text not null,
  tipo text not null default 'credenciamento',
  vencimento_data date,
  janela_protocolo text,
  status text not null default 'em_andamento',
  codigo_edocs text,
  observacao text,
  etapas jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.renovacoes enable row level security;

drop policy if exists leitura_todos on public.renovacoes;
create policy leitura_todos on public.renovacoes
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.renovacoes;
create policy admin_escreve on public.renovacoes
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.renovacoes to authenticated;
