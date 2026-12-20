-- Legislações podem existir sem arquivo no Drive (ex.: portarias detectadas
-- no Diário Oficial pelo monitoramento), guardando o link da fonte oficial.
alter table public.legislacoes alter column drive_file_id drop not null;
alter table public.legislacoes alter column nome_arquivo drop not null;
alter table public.legislacoes add column if not exists link_oficial text;
