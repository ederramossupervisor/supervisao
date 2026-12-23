-- Gerador dentro do supervisao + conserto do histórico do gerador avulso:
-- a policy de insert anon de documentos_gerados só aceitava 8 dos 13 tipos
-- do gerador, então regularização AEE, viagem pedagógica, atividade de
-- pesquisa, coordenação escolar e ata do Circuito de Gestão geravam o
-- documento mas não registravam no histórico Biblioteca › Gerados.
-- Amplia para os 13 tipos e permite o mesmo insert restrito (só nascendo
-- "aguardando", sem código/link do E-Docs) para usuários autenticados do
-- supervisao que não são admin, para o gerador interno registrar sempre.
-- Nada muda na leitura, na escrita do admin nem no comportamento público
-- do gerador avulso.
drop policy if exists anon_insere_gerado on public.documentos_gerados;
create policy anon_insere_gerado on public.documentos_gerados
  for insert to anon
  with check (
    tipo in ('cuidador', 'justificativa', 'parecer', 'regularizacao_aee',
             'viagem_pedagogica', 'manifestacao', 'eletivas', 'projeto',
             'localizacao_provisoria', 'atividade_pesquisa', 'pca',
             'coordenacao_escolar', 'ata_circuito_gestao')
    and status_edocs = 'aguardando'
    and codigo_edocs is null
    and link_edocs is null
    and edocs_id is null
  );

drop policy if exists autenticado_insere_gerado on public.documentos_gerados;
create policy autenticado_insere_gerado on public.documentos_gerados
  for insert to authenticated
  with check (
    tipo in ('cuidador', 'justificativa', 'parecer', 'regularizacao_aee',
             'viagem_pedagogica', 'manifestacao', 'eletivas', 'projeto',
             'localizacao_provisoria', 'atividade_pesquisa', 'pca',
             'coordenacao_escolar', 'ata_circuito_gestao')
    and status_edocs = 'aguardando'
    and codigo_edocs is null
    and link_edocs is null
    and edocs_id is null
  );

grant insert on public.documentos_gerados to anon;
grant insert on public.documentos_gerados to authenticated;

notify pgrst, 'reload schema';
