-- Calendário escolar vivo: marcos do ano letivo editáveis na tela.
-- Fonte dos marcos de 2027: Portaria SEDU nº 293-R, de 05/11/2026
-- (DOES de 06/11/2026), Anexo VII (ensino regular) e Anexo IX (EJA);
-- feriados nacionais pela legislação federal; janelas de protocolo de
-- renovação pela Resolução CEE-ES nº 9.110/2025 (abril/outubro).
-- Carnaval/Corpus Christi entram como ponto facultativo a confirmar,
-- porque o decreto estadual de pontos facultativos de 2027 ainda não
-- havia sido publicado na data da semeadura (21/12/2026).
create table if not exists public.calendario_marcos (
  id uuid primary key default gen_random_uuid(),
  chave text not null unique,
  ano integer not null,
  titulo text not null,
  tipo text not null,
  modalidade text not null default 'regular',
  data_inicio date not null,
  data_fim date,
  fonte text,
  observacao text,
  confirmado boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.calendario_marcos enable row level security;

drop policy if exists leitura_todos on public.calendario_marcos;
create policy leitura_todos on public.calendario_marcos
  for select to authenticated using (true);

drop policy if exists admin_escreve on public.calendario_marcos;
create policy admin_escreve on public.calendario_marcos
  for all to authenticated using (eh_admin()) with check (eh_admin());

grant select, insert, update, delete on public.calendario_marcos to authenticated;

insert into public.calendario_marcos (chave, ano, titulo, tipo, modalidade, data_inicio, data_fim, fonte, observacao, confirmado) values
-- Ensino regular (Anexo VII da Portaria 293-R/2026)
('2027-reg-ferias-jan', 2027, 'Férias docentes', 'ferias', 'regular', '2027-01-01', '2027-01-31', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-jpp-fev', 2027, 'Jornada de Planejamento Pedagógico — JPP', 'jpp', 'regular', '2027-02-01', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-inicio', 2027, 'Início das atividades letivas', 'letivo', 'regular', '2027-02-02', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', 'Ano letivo com 201 dias letivos (art. 16).', true),
('2027-reg-fpm-mar', 2027, 'Formação dos Profissionais do Magistério — FPM (horas-atividade)', 'formacao', 'regular', '2027-03-23', '2027-03-25', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-lideres-1', 2027, 'Conselho de Líderes de Turma — 1º trimestre', 'conselho', 'regular', '2027-05-10', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-cc-area-1', 2027, 'Conselhos de Classe por área de conhecimento — 1º trimestre', 'conselho', 'regular', '2027-05-11', '2027-05-13', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-jpp-cc-1', 2027, 'JPP / Conselho de Classe Trimestral — 1º trimestre', 'conselho', 'regular', '2027-05-14', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-recup-1', 2027, 'Recuperação trimestral — 1º trimestre', 'recuperacao', 'regular', '2027-05-17', '2027-05-21', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-recesso-mai', 2027, 'Recesso escolar', 'recesso', 'regular', '2027-05-28', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-fpm-jun', 2027, 'Formação dos Profissionais do Magistério — FPM (horas-atividade)', 'formacao', 'regular', '2027-06-01', '2027-06-03', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-ferias-jul', 2027, 'Férias docentes', 'ferias', 'regular', '2027-07-12', '2027-07-20', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-jpp-jul', 2027, 'Jornada de Planejamento Pedagógico — JPP', 'jpp', 'regular', '2027-07-21', '2027-07-23', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-lideres-2', 2027, 'Conselho de Líderes de Turma — 2º trimestre', 'conselho', 'regular', '2027-08-30', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-cc-area-2', 2027, 'Conselhos de Classe por área de conhecimento — 2º trimestre', 'conselho', 'regular', '2027-08-31', '2027-09-02', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-jpp-cc-2', 2027, 'JPP / Conselho de Classe Trimestral — 2º trimestre', 'conselho', 'regular', '2027-09-03', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-recesso-set', 2027, 'Recesso escolar', 'recesso', 'regular', '2027-09-06', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-recup-2', 2027, 'Recuperação trimestral — 2º trimestre', 'recuperacao', 'regular', '2027-09-08', '2027-09-14', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-fpm-set', 2027, 'Formação dos Profissionais do Magistério — FPM (horas-atividade)', 'formacao', 'regular', '2027-09-21', '2027-09-23', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-recesso-out', 2027, 'Recesso escolar', 'recesso', 'regular', '2027-10-11', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-lideres-3', 2027, 'Conselho de Líderes de Turma — 3º trimestre', 'conselho', 'regular', '2027-12-13', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-cc-area-3', 2027, 'Conselhos de Classe por área de conhecimento — 3º trimestre', 'conselho', 'regular', '2027-12-14', '2027-12-16', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-encerramento', 2027, 'Encerramento das atividades letivas', 'letivo', 'regular', '2027-12-16', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-cc-3', 2027, 'Conselho de Classe Trimestral — 3º trimestre', 'conselho', 'regular', '2027-12-17', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-recup-final', 2027, 'Recuperação Final', 'recuperacao', 'regular', '2027-12-20', '2027-12-21', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-cc-final', 2027, 'Conselho de Classe Final, avaliação final e entrega dos resultados', 'conselho', 'regular', '2027-12-22', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-eer', 2027, 'Prova dos EER e divulgação dos resultados finais após os EER', 'recuperacao', 'regular', '2027-12-23', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', 'Roteiros de EER distribuídos após os resultados do 2º trimestre.', true),
('2027-reg-recesso-dez', 2027, 'Recesso escolar', 'recesso', 'regular', '2027-12-24', null, 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
('2027-reg-ferias-dez', 2027, 'Férias docentes', 'ferias', 'regular', '2027-12-27', '2027-12-31', 'Portaria SEDU nº 293-R/2026, Anexo VII', null, true),
-- EJA (Anexo IX da Portaria 293-R/2026)
('2027-eja-ferias-jan', 2027, 'Férias docentes', 'ferias', 'eja', '2027-01-01', '2027-01-31', 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-jpp-fev', 2027, 'Jornada de Planejamento Pedagógico — JPP', 'jpp', 'eja', '2027-02-01', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-inicio-1', 2027, 'Início das atividades letivas — 1º semestre', 'letivo', 'eja', '2027-02-02', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-fpm-mar', 2027, 'Formação dos Profissionais do Magistério — FPM (horas-atividade)', 'formacao', 'eja', '2027-03-29', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-eer-roteiros-1', 2027, 'Distribuição dos roteiros dos EER — 1º semestre', 'recuperacao', 'eja', '2027-04-26', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', 'A partir desta data.', true),
('2027-eja-recesso-mai', 2027, 'Recesso escolar', 'recesso', 'eja', '2027-05-28', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-cc-1', 2027, 'Conselho de Classe — 1º semestre', 'conselho', 'eja', '2027-06-29', '2027-07-05', 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-encerramento-1', 2027, 'Encerramento das atividades letivas — 1º semestre', 'letivo', 'eja', '2027-07-05', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-recup-final-1', 2027, 'Recuperação Final — 1º semestre', 'recuperacao', 'eja', '2027-07-06', '2027-07-07', 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-cc-final-1', 2027, 'Conselho de Classe Final e entrega dos resultados — 1º semestre', 'conselho', 'eja', '2027-07-08', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-eer-1', 2027, 'Prova dos EER 2027/1 e divulgação dos resultados', 'recuperacao', 'eja', '2027-07-09', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-ferias-jul', 2027, 'Férias docentes', 'ferias', 'eja', '2027-07-12', '2027-07-20', 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-jpp-jul', 2027, 'Jornada de Planejamento Pedagógico — JPP', 'jpp', 'eja', '2027-07-21', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-inicio-2', 2027, 'Início das atividades letivas — 2º semestre', 'letivo', 'eja', '2027-07-22', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-fpm-ago', 2027, 'Formação dos Profissionais do Magistério — FPM (horas-atividade)', 'formacao', 'eja', '2027-08-30', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-recesso-set', 2027, 'Recesso escolar', 'recesso', 'eja', '2027-09-06', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-eer-roteiros-2', 2027, 'Distribuição dos roteiros dos EER — 2º semestre', 'recuperacao', 'eja', '2027-10-04', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', 'A partir desta data.', true),
('2027-eja-recesso-out', 2027, 'Recesso escolar', 'recesso', 'eja', '2027-10-11', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-cc-2', 2027, 'Conselho de Classe — 2º semestre', 'conselho', 'eja', '2027-12-14', '2027-12-20', 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-encerramento-2', 2027, 'Encerramento das atividades letivas — 2º semestre', 'letivo', 'eja', '2027-12-20', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-recup-final-2', 2027, 'Recuperação Final — 2º semestre', 'recuperacao', 'eja', '2027-12-21', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-cc-final-2', 2027, 'Conselho de Classe Final e entrega dos resultados — 2º semestre', 'conselho', 'eja', '2027-12-22', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-eer-2', 2027, 'Prova dos EER 2027/2 e divulgação dos resultados', 'recuperacao', 'eja', '2027-12-23', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-recesso-dez', 2027, 'Recesso escolar', 'recesso', 'eja', '2027-12-24', null, 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
('2027-eja-ferias-dez', 2027, 'Férias docentes', 'ferias', 'eja', '2027-12-27', '2027-12-31', 'Portaria SEDU nº 293-R/2026, Anexo IX', null, true),
-- Feriados nacionais e pontos facultativos prováveis (geral)
('2027-fer-ano-novo', 2027, 'Confraternização Universal', 'feriado', 'geral', '2027-01-01', null, 'Feriado nacional (Lei nº 662/1949)', null, true),
('2027-fer-carnaval', 2027, 'Carnaval (ponto facultativo provável)', 'feriado', 'geral', '2027-02-08', '2027-02-10', 'Ponto facultativo — a confirmar no decreto estadual de 2027', 'Inclui a Quarta-feira de Cinzas (10/02).', false),
('2027-fer-sexta-santa', 2027, 'Paixão de Cristo (Sexta-feira Santa)', 'feriado', 'geral', '2027-03-26', null, 'Feriado nacional', null, true),
('2027-fer-tiradentes', 2027, 'Tiradentes', 'feriado', 'geral', '2027-04-21', null, 'Feriado nacional (Lei nº 662/1949)', null, true),
('2027-fer-trabalho', 2027, 'Dia do Trabalho', 'feriado', 'geral', '2027-05-01', null, 'Feriado nacional (Lei nº 662/1949)', 'Cai num sábado.', true),
('2027-fer-corpus', 2027, 'Corpus Christi (ponto facultativo provável)', 'feriado', 'geral', '2027-05-27', null, 'Ponto facultativo — a confirmar no decreto estadual de 2027', null, false),
('2027-fer-independencia', 2027, 'Independência do Brasil', 'feriado', 'geral', '2027-09-07', null, 'Feriado nacional (Lei nº 662/1949)', null, true),
('2027-fer-aparecida', 2027, 'Nossa Senhora Aparecida', 'feriado', 'geral', '2027-10-12', null, 'Feriado nacional (Lei nº 6.802/1980)', null, true),
('2027-fer-finados', 2027, 'Finados', 'feriado', 'geral', '2027-11-02', null, 'Feriado nacional (Lei nº 662/1949)', null, true),
('2027-fer-republica', 2027, 'Proclamação da República', 'feriado', 'geral', '2027-11-15', null, 'Feriado nacional (Lei nº 662/1949)', null, true),
('2027-fer-consciencia', 2027, 'Dia Nacional de Zumbi e da Consciência Negra', 'feriado', 'geral', '2027-11-20', null, 'Feriado nacional (Lei nº 14.759/2023)', 'Cai num sábado.', true),
('2027-fer-natal', 2027, 'Natal', 'feriado', 'geral', '2027-12-25', null, 'Feriado nacional (Lei nº 662/1949)', 'Cai num sábado.', true),
-- Janelas de protocolo de renovação (Resolução CEE-ES nº 9.110/2025)
('2027-renov-abril', 2027, 'Janela de protocolo de renovação de credenciamento/aprovação — abril', 'renovacao', 'geral', '2027-04-01', '2027-04-30', 'Resolução CEE-ES nº 9.110/2025', 'Protocolo na SRE em abril; vigência a partir do ano letivo subsequente.', true),
('2027-renov-outubro', 2027, 'Janela de protocolo de renovação de credenciamento/aprovação — outubro', 'renovacao', 'geral', '2027-10-01', '2027-10-31', 'Resolução CEE-ES nº 9.110/2025', 'Protocolo na SRE em outubro; vigência a partir do 2º semestre do ano subsequente.', true)
on conflict (chave) do nothing;
