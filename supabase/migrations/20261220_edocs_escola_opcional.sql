-- Pareceres antigos importados do E-Docs nem sempre citam a escola no título.
alter table public.edocs alter column escola_id drop not null;
