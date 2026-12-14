-- Tarefas recorrentes: cada repetição é uma tarefa normal; o serie_id liga as repetições entre si
alter table public.tarefas add column if not exists serie_id uuid;
create index if not exists tarefas_serie_idx on public.tarefas (serie_id) where serie_id is not null;
