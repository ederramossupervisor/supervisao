-- Cadastro completo das escolas do CadEJA: município, rede, modalidade, turno e etapas ofertadas,
-- para sugerir automaticamente a escola de cada demanda importada.
-- "sugerir" permite manter a escola cadastrada sem entrar na sugestão (ex.: oferta que só começa em 2027).

alter table public.cadeja_escolas
  add column if not exists municipio text,
  add column if not exists rede text check (rede in ('Estadual', 'Municipal')),
  add column if not exists modalidade text check (modalidade in ('EJA presencial', 'NEEJA', 'EJA + NEEJA')),
  add column if not exists turno text,
  add column if not exists eja_anos_iniciais boolean not null default false,
  add column if not exists eja_anos_finais boolean not null default false,
  add column if not exists eja_medio boolean not null default false,
  add column if not exists sugerir boolean not null default true,
  add column if not exists observacao text;

notify pgrst, 'reload schema';
