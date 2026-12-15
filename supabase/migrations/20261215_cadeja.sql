-- Fluxo CadEJA: encaminhamento de cidadãos inscritos no CadEJA para as escolas que ofertam EJA,
-- com registro das mensagens enviadas e das respostas das escolas.
-- Não guarda CPF nem data de nascimento: o protocolo do CadEJA basta para identificar o cidadão.

create table if not exists public.cadeja_escolas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome text not null,
  email text not null,
  ativa boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists cadeja_escolas_user_idx on public.cadeja_escolas (user_id);

create table if not exists public.cadeja_encaminhamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  protocolo text not null,
  nome text not null,
  telefone text,
  outro_contato text,
  municipio text,
  bairro text,
  escolaridade text,
  turno text,
  pcd text,
  deficiencia text,
  data_cadastro date,
  situacao_cadeja text,
  status text not null default 'pendente' check (status in ('pendente', 'enviado', 'respondido', 'encerrado')),
  escola_id uuid references public.cadeja_escolas(id) on delete set null,
  escola_nome text,
  escola_email text,
  enviado_em timestamptz,
  observacoes text,
  created_at timestamptz not null default now(),
  unique (user_id, protocolo)
);
create index if not exists cadeja_enc_user_status_idx on public.cadeja_encaminhamentos (user_id, status);

create table if not exists public.cadeja_mensagens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  encaminhamento_id uuid not null references public.cadeja_encaminhamentos(id) on delete cascade,
  tipo text not null check (tipo in ('enviado', 'resposta', 'anotacao')),
  assunto text,
  texto text not null,
  created_at timestamptz not null default now()
);
create index if not exists cadeja_msg_enc_idx on public.cadeja_mensagens (encaminhamento_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['cadeja_escolas', 'cadeja_encaminhamentos', 'cadeja_mensagens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists dono_total on public.%I', t);
    execute format('create policy dono_total on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

notify pgrst, 'reload schema';
