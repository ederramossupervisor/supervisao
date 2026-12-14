-- Agendamentos recorrentes: cada repetição é um agendamento normal; o serie_id liga as repetições entre si
alter table public.agendamentos add column if not exists serie_id uuid;
create index if not exists agendamentos_serie_idx on public.agendamentos (serie_id) where serie_id is not null;
