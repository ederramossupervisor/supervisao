// Calendário/regimento + vida escolar (Etapa 4 das melhorias
// GENPRO, aprovada pelo Eder em 22/12/2026). Abas novas dentro da
// Regulação (rolagem horizontal das abas no mobile), sem área nova
// na barra inferior/Mais.
//
// Base normativa: compilado GENPRO da Portaria SEDU 090-R/2022,
// art. 24 (aprovação/acompanhamento do calendário escolar e do
// regimento específico de cada escola) e art. 23, XXII (orientação
// sobre regularização da vida escolar). Conferência:
// - Calendário: Portaria SEDU 293-R/2026 (procedimentos e marcos
//   de 2027; os marcos vivem em calendario_marcos/tela Calendário
//   e aqui são só referenciados, nunca duplicados), Resolução
//   CEE-ES 9.556/2026 (excepcionalidade de 2027/APNPs) e LDB
//   arts. 12, 23, §2º, e 24, I (200 dias/800 horas).
// - Regimento: Portaria SEDU 001-R/2026 (Diretriz Regimental
//   Comum + Guia de Elaboração e Aprovação do Regimento Escolar;
//   revogou a Portaria 149-R/2020) e LDB arts. 12 e 14.
// - Vida escolar: Portaria SEDU 168-R/2020 compilada pela GENPRO
//   (art. 5º: classificação, reclassificação, avanço, aproveitamento
//   de estudos e complementação curricular), LDB arts. 23, §1º, e
//   24, II, "c", e V, "b"/"c", e Resolução CEE-ES 3.777/2014.
// Detalhe de procedimento que não foi confirmado na norma é
// marcado "a confirmar com a GENPRO/SRE" — nunca inventado.
//
// Tabelas (migração 20261222_calendario_regimento_vida_escolar.sql):
// aprovacoes_calendario_regimento e casos_vida_escolar (este com
// leitura restritiva no padrão das demandas sigilosas).
const CalendarioRegimentoVida = (() => {
  const SIT_FLUXO = {
    em_elaboracao: 'Em elaboração na escola', aguardando_escola: 'Aguardando a escola',
    em_analise: 'Em análise na SRE', em_diligencia: 'Em diligência/ajustes',
    aprovado: 'Aprovado', arquivado: 'Arquivado'
  };
  const SIT_ITEM = { pendente: 'Pendente', feito: 'Feito', nao_aplica: 'Não se aplica' };
  const INSTITUTOS = {
    classificacao: 'Classificação', reclassificacao: 'Reclassificação', avanco: 'Avanço',
    aproveitamento: 'Aproveitamento de estudos', complementacao: 'Complementação curricular',
    estudos_exterior: 'Estudos realizados em outro país',
    distorcao_idade_serie: 'Distorção idade-série', outro: 'Outro'
  };
  const SIT_CASO = {
    em_analise: 'Em análise', orientacao_dada: 'Orientação dada',
    aguardando_escola: 'Aguardando a escola', concluido: 'Concluído', arquivado: 'Arquivado'
  };

  // ---------- Checklists dos fluxos (art. 24) ----------
  const itensCalendario = () => [
    { chave: 'doc-calendario', grupo: 'Documentos', titulo: 'Calendário escolar da escola recebido',
      descricao: 'Calendário elaborado pela escola para o ano letivo de referência, por modalidade/turno ofertado (sem oferta, registrar “Não se aplica” no item próprio).',
      base: 'Portaria SEDU 090-R/2022, art. 24; Portaria SEDU 293-R/2026 (2027)', norma_busca: '293-R' },
    { chave: 'doc-ata-conselho', grupo: 'Documentos', titulo: 'Ata/registro de elaboração e aprovação interna',
      descricao: 'Registro de participação da comunidade escolar/conselho na elaboração, quando previsto na norma do ano — forma exata a confirmar com a GENPRO/SRE.',
      base: 'LDB, arts. 12 e 14; Portaria SEDU 293-R/2026', norma_busca: '293-R' },
    { chave: 'conf-marcos', grupo: 'Análise/conferência com a norma vigente', titulo: 'Marcos conferem com a portaria do ano',
      descricao: 'Início/encerramento, JPP, conselhos, recuperações/EER, recessos e férias iguais aos marcos da tela Calendário (calendario_marcos), sem recriar marcos aqui.',
      base: 'Portaria SEDU 293-R/2026, Anexos VII (regular) e IX (EJA)', norma_busca: '293-R' },
    { chave: 'conf-dias-horas', grupo: 'Análise/conferência com a norma vigente', titulo: 'Dias letivos e carga horária mínimos',
      descricao: 'Contagem de dias letivos e horas confere com o mínimo legal e com o total fixado para o ano (2027: 201 dias no regular, art. 16 da Portaria 293-R/2026).',
      base: 'LDB, art. 24, I; Portaria SEDU 293-R/2026', norma_busca: '293-R' },
    { chave: 'conf-excepcional', grupo: 'Análise/conferência com a norma vigente', titulo: 'Excepcionalidades do ano consideradas',
      descricao: 'Regras excepcionais do ano aplicadas quando houver (2027: Resolução CEE-ES 9.556/2026, APNPs em dias de jogos da Copa do Mundo Feminina). Sem excepcionalidade, “Não se aplica”.',
      base: 'Resolução CEE-ES 9.556/2026 (2027)', norma_busca: '9.556' },
    { chave: 'conf-ofertas', grupo: 'Análise/conferência com a norma vigente', titulo: 'Calendário só das ofertas aprovadas da escola',
      descricao: 'Modalidades/turnos do calendário iguais aos atos vigentes da escola (ex.: Alto Rio Possmoser só regular parcial EF/EM, sem EJA/profissional/integral).',
      base: 'Portaria SEDU 090-R/2022, arts. 23, VIII, e 24', norma_busca: '090-R' },
    { chave: 'diligencia', grupo: 'Diligência/ajustes', titulo: 'Diligência/ajustes solicitados e atendidos',
      descricao: 'Divergências apontadas à escola por escrito, com prazo; retorno conferido item a item. Sem divergência, marcar “Não se aplica”.',
      base: 'Portaria SEDU 090-R/2022, art. 24', norma_busca: '090-R' },
    { chave: 'aprovacao', grupo: 'Aprovação', titulo: 'Aprovação registrada',
      descricao: 'Aprovação do calendário pela SRE registrada (data e, quando houver, código E-Docs no cabeçalho do fluxo). Alteração posterior abre novo fluxo/registro.',
      base: 'Portaria SEDU 090-R/2022, art. 24; Portaria SEDU 293-R/2026 (aprovação e alteração)', norma_busca: '293-R' },
    { chave: 'arquivamento', grupo: 'Arquivamento/publicidade', titulo: 'Arquivado na pasta documental e divulgado',
      descricao: 'Calendário aprovado arquivado na pasta documental da escola (item “Calendários aprovados”, art. 23, VII) e divulgado à comunidade escolar.',
      base: 'Portaria SEDU 090-R/2022, arts. 23, VII, e 24', norma_busca: '090-R' }
  ].map(i => ({ ...i, situacao: 'pendente', observacao: '', data: null, historico: [] }));

  const itensRegimento = () => [
    { chave: 'doc-regimento', grupo: 'Documentos', titulo: 'Regimento escolar específico recebido',
      descricao: 'Texto do regimento da escola (novo ou alteração), identificado por ano/versão.',
      base: 'Portaria SEDU 090-R/2022, art. 24; Portaria SEDU 001-R/2026', norma_busca: '001-R/2026' },
    { chave: 'doc-ata-conselho', grupo: 'Documentos', titulo: 'Ata de elaboração/aprovação interna',
      descricao: 'Registro de elaboração participativa e aprovação interna (conselho escolar/comunidade), na forma do Guia de Elaboração e Aprovação — detalhe a confirmar com a GENPRO/SRE.',
      base: 'Portaria SEDU 001-R/2026 (Guia); LDB, art. 14', norma_busca: '001-R/2026' },
    { chave: 'conf-diretriz', grupo: 'Análise/conferência com a norma vigente', titulo: 'Confere com a Diretriz Regimental Comum',
      descricao: 'Estrutura e dispositivos obrigatórios da Diretriz Regimental Comum da rede estadual presentes; adaptações locais sem contrariar a Diretriz.',
      base: 'Portaria SEDU 001-R/2026 (Diretriz v1.0/2025)', norma_busca: '001-R/2026' },
    { chave: 'conf-ofertas-atos', grupo: 'Análise/conferência com a norma vigente', titulo: 'Denominação, ofertas e atos vigentes',
      descricao: 'Denominação atual e só etapas/modalidades com ato vigente (ex.: Alto Rio Possmoser só regular parcial EF/EM); nenhum ato vencido/superado citado como vigente.',
      base: 'Portaria SEDU 090-R/2022, arts. 23, VIII, e 24; Resolução CEE-ES 3.777/2014', norma_busca: '090-R' },
    { chave: 'conf-vida-escolar', grupo: 'Análise/conferência com a norma vigente', titulo: 'Regras de vida escolar coerentes com a norma',
      descricao: 'Avaliação/recuperação, classificação, reclassificação, avanço, aproveitamento e complementação conforme a Portaria 168-R/2020 e a LDB, sem exigência local contrária.',
      base: 'Portaria SEDU 168-R/2020 (compilado GENPRO); LDB, arts. 23 e 24', norma_busca: '168-R' },
    { chave: 'diligencia', grupo: 'Diligência/ajustes', titulo: 'Diligência/ajustes solicitados e atendidos',
      descricao: 'Ajustes apontados à escola por escrito, com prazo; nova versão conferida. Sem ajuste, marcar “Não se aplica”.',
      base: 'Portaria SEDU 090-R/2022, art. 24', norma_busca: '090-R' },
    { chave: 'aprovacao', grupo: 'Aprovação', titulo: 'Aprovação pela SRE registrada',
      descricao: 'Regimento aprovado pelas SREs (Portaria 001-R/2026): registrar data e código E-Docs quando houver. Vigência/efeitos conforme o Guia — a confirmar com a GENPRO/SRE.',
      base: 'Portaria SEDU 001-R/2026; Portaria SEDU 090-R/2022, art. 24', norma_busca: '001-R/2026' },
    { chave: 'arquivamento', grupo: 'Arquivamento/publicidade', titulo: 'Arquivado e divulgado à comunidade',
      descricao: 'Versão aprovada arquivada (pasta da escola/SRE) e divulgada a estudantes, famílias e servidores; versão anterior guardada como histórico.',
      base: 'Portaria SEDU 090-R/2022, art. 24; LDB, art. 12', norma_busca: '090-R' }
  ].map(i => ({ ...i, situacao: 'pendente', observacao: '', data: null, historico: [] }));

  const itensPadrao = tipo => (tipo === 'regimento' ? itensRegimento() : itensCalendario());
  const mesclar = (salvos, padrao) => {
    const porChave = new Map((salvos || []).map(i => [i.chave, i]));
    const lista = padrao.map(p => ({ ...p, ...(porChave.get(p.chave) || {}) }));
    for (const s of salvos || []) if (!padrao.some(p => p.chave === s.chave)) lista.push(s);
    return lista;
  };
  const itensDoFluxo = f => mesclar(f?.itens, itensPadrao(f?.tipo));
  const progressoFluxo = f => {
    const itens = itensDoFluxo(f);
    const feitos = itens.filter(i => i.situacao && i.situacao !== 'pendente').length;
    return { total: itens.length, feitos, pct: itens.length ? Math.round(feitos * 100 / itens.length) : 0 };
  };
  const fluxoAberto = f => !['aprovado', 'arquivado'].includes(f.situacao);
  const fluxoAtrasado = (f, hoje = Utils.hojeISO()) => fluxoAberto(f) && f.prazo && f.prazo < hoje;

  // ---------- Guia de vida escolar (art. 23, XXII) ----------
  const BASE_VIDA = 'Portaria SEDU 168-R/2020 (compilado GENPRO)';
  const GUIA = {
    classificacao: {
      quando: 'Estudante sem escolarização anterior comprovada ou sem histórico que permita situá-lo: a escola avalia e o classifica no ano/série/etapa compatível com desenvolvimento e experiência.',
      quem: 'Unidade escolar, pelo procedimento do regimento e da Portaria 168-R/2020; supervisor orienta e confere o registro.',
      documentos: 'Requerimento/registro da matrícula, avaliação aplicada e ata/registro da classificação no prontuário (modelos/anexos da Portaria 168-R/2020, quando houver).',
      passos: ['Verificar se há histórico/documento de escolarização anterior (se houver, avaliar aproveitamento/reclassificação).',
        'Aplicar a avaliação prevista, considerando a base nacional comum.',
        'Registrar resultado e ano/série de destino em ata e no prontuário/SEGES.',
        'Comunicar estudante/família e acompanhar a adaptação.'],
      fundamento: 'LDB, art. 24, II, "c"; Portaria SEDU 168-R/2020, art. 5º, I', norma_busca: '168-R',
      cuidados: 'Não classificar por idade apenas; não usar classificação para “pular” etapa de quem já tem histórico regular (aí é reclassificação/avanço). Idades-limite e instrumentos exatos: a confirmar com a GENPRO/SRE na norma vigente.'
    },
    reclassificacao: {
      quando: 'Estudante já matriculado (da própria escola ou transferido, do país ou do exterior) cuja experiência/desenvolvimento é compatível com ano/série/etapa diferente do registro do histórico — inclusive, na rede estadual, retenção em um componente curricular, mediante avaliação.',
      quem: 'Unidade escolar avalia e decide; supervisor orienta, confere ata e registro.',
      documentos: 'Histórico escolar, avaliação (entrevista/prova conforme a norma), ata de reclassificação (anexo próprio para vindo do exterior) e registro no prontuário/SEGES.',
      passos: ['Identificar a defasagem/incompatibilidade e o ano/série pretendido.',
        'Aplicar entrevista e avaliação dos componentes da base nacional comum.',
        'Lavrar ata com resultado e destino; registrar no histórico/prontuário.',
        'Matricular/transferir de turma e acompanhar.'],
      fundamento: 'LDB, art. 23, §1º; Portaria SEDU 168-R/2020, art. 5º, II; Resolução CEE-ES 3.777/2014', norma_busca: '168-R',
      cuidados: 'Não reclassificar sem avaliação registrada; prazos/períodos de aplicação e o caso da retenção em um componente seguem a Portaria 168-R/2020 — conferir datas do ano, a confirmar com a GENPRO/SRE.'
    },
    avanco: {
      quando: 'Estudante com alto rendimento/aprendizagem comprovada pode avançar para ano/série/etapa seguinte antes do término regular, nos cursos e séries em que a norma admite.',
      quem: 'Unidade escolar (equipe pedagógica/conselho, conforme regimento), com ciência da família; supervisor orienta.',
      documentos: 'Registros de avaliação/rendimento, parecer/ata da decisão e registro no prontuário/SEGES.',
      passos: ['Comprovar aprendizagem acima do esperado com registros de avaliação.',
        'Deliberar conforme regimento e norma vigente, ouvindo família/estudante.',
        'Registrar decisão e destino; acompanhar a adaptação no novo ano/série.'],
      fundamento: 'LDB, art. 24, V, "b"; Portaria SEDU 168-R/2020, art. 5º, III', norma_busca: '168-R',
      cuidados: 'Avanço não é prêmio nem atalho administrativo: exige aprendizagem comprovada. Séries/cursos em que cabe e limites (ex.: conclusão de etapa) a confirmar com a GENPRO/SRE.'
    },
    aproveitamento: {
      quando: 'Estudante traz estudos já concluídos/aprovados (transferência, outra modalidade/rede) que podem ser aproveitados total ou parcialmente no currículo da escola de destino.',
      quem: 'Unidade escolar de destino analisa equivalência e decide o aproveitamento.',
      documentos: 'Histórico escolar com componentes, carga horária e resultados; análise de equivalência registrada; observação no histórico da escola.',
      passos: ['Analisar componentes, conteúdos, carga horária e aprovação anterior.',
        'Declarar o que é aproveitado e o que falta (se faltar, complementação).',
        'Registrar equivalência/aproveitamento na documentação escolar.'],
      fundamento: 'LDB, art. 24, V, "c"; Portaria SEDU 168-R/2020, art. 5º, VI', norma_busca: '168-R',
      cuidados: 'Não negar matrícula por falta de equivalência total: aproveita-se o possível e complementa-se o restante. Prova de conhecimentos prévios, quando usada, subsidia plano de adequação — não reprova retroativamente (confirmar na norma).'
    },
    complementacao: {
      quando: 'Falta componente/carga horária/conteúdo para completar o currículo após transferência ou aproveitamento parcial.',
      quem: 'Unidade escolar define e oferta a complementação; estudante cumpre no prazo/plano definido.',
      documentos: 'Plano de complementação (componentes, carga horária, prazos), registros de frequência/avaliação e conclusão no prontuário.',
      passos: ['Mapear exatamente o que falta em relação ao currículo de destino.',
        'Definir plano, oferta e prazo de cumprimento, sem impedir a matrícula.',
        'Registrar cumprimento e concluir a regularização.'],
      fundamento: 'Portaria SEDU 168-R/2020, art. 5º, VI; LDB, art. 24, V, "c"', norma_busca: '168-R',
      cuidados: 'Complementação não pode virar barreira de matrícula nem repetição integral do que já foi aprovado. Forma de oferta (contraturno, estudos orientados etc.) conforme regimento/norma — a confirmar com a GENPRO/SRE.'
    },
    estudos_exterior: {
      quando: 'Estudante transferido de escola de outro país, com ou sem documentos completos, ou com etapa concluída no exterior.',
      quem: 'Escola de destino analisa a documentação e reconhece equivalência/reclassifica; conclusão de Ensino Médio no exterior pode exigir revalidação pela SEDU/instituição designada — a confirmar com a GENPRO/SRE.',
      documentos: 'Histórico/certificado estrangeiro original e cópia, tradução quando exigida, ata especial de reclassificação (anexo da Portaria 168-R/2020) e registro da equivalência.',
      passos: ['Receber e analisar detalhadamente os documentos estrangeiros.',
        'Se houver equivalência comprovada, registrar e matricular no ano/série correspondente.',
        'Se não houver comprovação suficiente, reclassificar por avaliação da base nacional comum, com destaque para Língua Portuguesa.',
        'Lavrar ata especial e registrar no prontuário/SEGES; orientar a família sobre revalidação quando for conclusão de etapa.'],
      fundamento: 'LDB, art. 23, §1º; Portaria SEDU 168-R/2020 (ata especial de reclassificação — exterior); Resolução CEE-ES 3.777/2014, art. 82', norma_busca: '168-R',
      cuidados: 'Não deixar estudante migrante/refugiado sem matrícula por falta de documento: matricular e regularizar pelo processo. Exigências de tradução/legalização a confirmar com a GENPRO/SRE.'
    },
    distorcao_idade_serie: {
      quando: 'Estudante com idade acima da esperada para o ano/série (atraso escolar acumulado), precisando de percurso de correção sem simples repetição.',
      quem: 'Unidade escolar, com plano pedagógico; supervisor acompanha fluxo e resultados. EJA é alternativa quando a idade/modalidade indicar.',
      documentos: 'Diagnóstico do atraso, plano de correção/ajustamento, registros de avaliação e, quando houver, reclassificação.',
      passos: ['Diagnosticar defasagem (idade × ano/série e aprendizagem real).',
        'Definir estratégia: ajustamento pedagógico, aceleração prevista na norma, reclassificação quando a aprendizagem permitir, ou EJA quando cabível.',
        'Acompanhar frequência/aprendizagem e registrar a correção do fluxo.'],
      fundamento: 'LDB, arts. 24, V, "b", e 37–38 (EJA); Portaria SEDU 168-R/2020 (ajustamento pedagógico)', norma_busca: '168-R',
      cuidados: 'Não corrigir distorção só “empurrando” de ano sem aprendizagem, nem reter indefinidamente. Programas/fluxos específicos do ano (turmas de aceleração etc.) a confirmar com a GENPRO/SRE.'
    }
  };

  // Árvore de decisão simples: cada resposta aponta à próxima
  // pergunta ou ao instituto (chave de GUIA).
  const ARVORE = {
    inicio: { pergunta: 'O estudante veio de escola de outro país?', opcoes: [
      { rotulo: 'Sim, estudava no exterior', destino: 'estudos_exterior' },
      { rotulo: 'Não', destino: 'q-historico' }] },
    'q-historico': { pergunta: 'Há histórico/documento de escolarização anterior?', opcoes: [
      { rotulo: 'Não há documento nem escolarização comprovada', destino: 'classificacao' },
      { rotulo: 'Sim, há histórico', destino: 'q-transferencia' }] },
    'q-transferencia': { pergunta: 'Ele está chegando de outra escola/modalidade e traz estudos aprovados?', opcoes: [
      { rotulo: 'Sim, e falta componente/carga horária no currículo daqui', destino: 'complementacao' },
      { rotulo: 'Sim, quero saber o que pode ser aproveitado', destino: 'aproveitamento' },
      { rotulo: 'Não, já é estudante da escola/rede', destino: 'q-situacao' }] },
    'q-situacao': { pergunta: 'Qual é a situação principal?', opcoes: [
      { rotulo: 'Aprendizagem/idade incompatível com o ano/série do histórico (ou retenção em um componente)', destino: 'reclassificacao' },
      { rotulo: 'Alto rendimento: pode ir para o ano/série seguinte antes do prazo', destino: 'avanco' },
      { rotulo: 'Idade bem acima da esperada para o ano/série (atraso acumulado)', destino: 'distorcao_idade_serie' }] }
  };

  // ---------- Tela ----------
  let fluxos = [], casos = [], marcos = [], aviso = '';
  let abertoFluxoId = null, filtroTipo = '', institutoAberto = null;
  let arvoreAtual = 'inicio', arvoreResultado = null;

  const botaoNorma = termo =>
    `<button type="button" class="btn btn-sm btn-light prot-norma" data-norma="${Utils.esc(termo)}"><i class="bi bi-book"></i> Ver na Biblioteca</button>`;
  const ligarNormas = box => {
    box.querySelectorAll('[data-norma]').forEach(b => b.onclick = () => {
      if (typeof Legislacoes !== 'undefined' && Legislacoes.buscar) Legislacoes.buscar(b.dataset.norma);
      Biblioteca.abrir('legislacoes');
    });
  };
  const barra = p => `
    <div class="prot-progresso" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso do fluxo">
      <div class="prot-progresso-barra" style="width:${p.pct}%"></div></div>
    <span class="prot-progresso-rotulo">${p.feitos}/${p.total} · ${p.pct}%</span>`;

  const carregarFluxos = async () => {
    const [rf, rm] = await Promise.all([
      Db.client.from('aprovacoes_calendario_regimento').select('*').order('created_at', { ascending: false }),
      Db.client.from('calendario_marcos').select('id,ano,modalidade,titulo,data_inicio')
    ]);
    aviso = rf.error ? 'A tabela de fluxos ainda não respondeu; aplique a migração 20261222_calendario_regimento_vida_escolar.sql.' : '';
    fluxos = rf.error ? [] : (rf.data || []);
    marcos = rm.error ? [] : (rm.data || []);
  };
  const carregarCasos = async () => {
    const { data, error } = await Db.client.from('casos_vida_escolar')
      .select('*').order('data_orientacao', { ascending: false });
    aviso = error ? 'A tabela de casos ainda não respondeu; aplique a migração 20261222_calendario_regimento_vida_escolar.sql.' : '';
    casos = error ? [] : (data || []);
  };

  const salvarFluxo = async f => {
    const { error } = await Db.client.from('aprovacoes_calendario_regimento').update({
      titulo: f.titulo, ano_letivo: f.ano_letivo, modalidade: f.modalidade || null,
      situacao: f.situacao, data_recebimento: f.data_recebimento || null,
      prazo: f.prazo || null, data_aprovacao: f.data_aprovacao || null,
      codigo_edocs: f.codigo_edocs || null, norma_referencia: f.norma_referencia || null,
      observacao: f.observacao || null, itens: f.itens, historico: f.historico || [],
      updated_at: new Date().toISOString()
    }).eq('id', f.id);
    if (error) throw error;
  };
  const registrarHistorico = (f, evento, detalhe = '') => {
    f.historico = [...(f.historico || []), { data: Utils.hojeISO(), evento, detalhe }];
  };

  const novoFluxo = (box, escolasObj, preset = {}) => {
    const anoAtual = new Date().getFullYear();
    Modal.abrir({
      titulo: 'Novo fluxo de aprovação (calendário/regimento)',
      corpo: `
        <label class="form-label" for="cr-tipo">Tipo</label>
        <select id="cr-tipo" class="form-select mb-3">
          <option value="calendario" ${preset.tipo === 'calendario' ? 'selected' : ''}>Calendário escolar</option>
          <option value="regimento" ${preset.tipo === 'regimento' ? 'selected' : ''}>Regimento escolar específico</option>
        </select>
        <label class="form-label" for="cr-escola">Escola</label>
        <select id="cr-escola" class="form-select mb-3">
          <option value="">Selecione a escola…</option>
          ${escolasObj.map(e => `<option value="${e.id}">${Utils.esc(e.nome)}</option>`).join('')}
        </select>
        <label class="form-label" for="cr-ano">Ano letivo de referência</label>
        <input id="cr-ano" type="number" inputmode="numeric" class="form-control mb-3" value="${anoAtual + 1}">
        <label class="form-label" for="cr-modalidade">Modalidade (opcional)</label>
        <input id="cr-modalidade" class="form-control mb-3" placeholder="Ex.: regular, EJA, profissional">
        <label class="form-label" for="cr-prazo">Prazo (opcional)</label>
        <input id="cr-prazo" type="date" class="form-control mb-3">
        <label class="form-label" for="cr-edocs">Código E-Docs (se houver)</label>
        <input id="cr-edocs" class="form-control" placeholder="Ex.: 2026-XXXXX">`,
      rotuloSalvar: 'Criar fluxo',
      aoSalvar: async root => {
        const escolaId = root.querySelector('#cr-escola').value;
        if (!escolaId) { Utils.toast('Selecione a escola.', 'erro'); return false; }
        const escola = escolasObj.find(e => e.id === escolaId);
        const tipo = root.querySelector('#cr-tipo').value;
        const ano = Number(root.querySelector('#cr-ano').value) || null;
        const titulo = `${tipo === 'regimento' ? 'Regimento escolar' : 'Calendário escolar'}${ano ? ` ${ano}` : ''} — ${Utils.escolaCurta(escola.nome)}`;
        const { data: criado, error } = await Db.client.from('aprovacoes_calendario_regimento').insert({
          tipo, escola_id: escolaId, escola: escola.nome, titulo, ano_letivo: ano,
          modalidade: root.querySelector('#cr-modalidade').value.trim() || null,
          situacao: 'em_elaboracao',
          prazo: root.querySelector('#cr-prazo').value || null,
          codigo_edocs: root.querySelector('#cr-edocs').value.trim() || null,
          norma_referencia: tipo === 'regimento' ? 'Portaria SEDU 001-R/2026' : `Portaria SEDU 293-R/2026 (${ano || 'ano de referência'})`,
          itens: itensPadrao(tipo),
          historico: [{ data: Utils.hojeISO(), evento: 'Fluxo criado', detalhe: '' }]
        }).select().single();
        if (error) throw error;
        Utils.toast('Fluxo de aprovação criado.');
        abertoFluxoId = criado.id;
        renderFluxos(box, escolasObj);
      }
    });
  };

  const detalheFluxoHtml = f => {
    const itens = itensDoFluxo(f); const p = progressoFluxo(f);
    const marcosAno = marcos.filter(m => !f.ano_letivo || m.ano === f.ano_letivo);
    const grupos = [...new Set(itens.map(i => i.grupo))];
    return `
      <button type="button" class="btn btn-light btn-sm mb-2" id="cr-voltar"><i class="bi bi-arrow-left"></i> Todos os fluxos</button>
      <h2 class="h5">${Utils.esc(f.titulo)}</h2>
      <div class="item-meta mb-2">
        <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(f.escola))}</span>
        <span>${f.tipo === 'regimento' ? 'Regimento' : 'Calendário'}${f.ano_letivo ? ` · ${f.ano_letivo}` : ''}${f.modalidade ? ` · ${Utils.esc(f.modalidade)}` : ''}</span>
        <span>${Utils.esc(SIT_FLUXO[f.situacao] || f.situacao)}</span>
        ${fluxoAtrasado(f) ? `<span class="chip chip-alerta">Prazo vencido em ${Utils.fmtData(f.prazo)}</span>` : f.prazo && fluxoAberto(f) ? `<span>Prazo: ${Utils.fmtData(f.prazo)}</span>` : ''}
        ${f.codigo_edocs ? `<span class="chip chip-ok">E-Docs ${Utils.esc(f.codigo_edocs)}</span>` : ''}
      </div>
      <div class="prot-progresso-linha">${barra(p)}</div>
      ${f.tipo === 'calendario' ? `<p class="small text-secondary mt-2">Marcos de ${f.ano_letivo || 'referência'}: ${marcosAno.length} marco(s) na tela Calendário (calendario_marcos) — confira lá, sem duplicar aqui.
        <a href="#calendario" class="btn btn-sm btn-light prot-norma"><i class="bi bi-calendar3"></i> Abrir Calendário</a></p>` : ''}
      <div class="reg-campos my-2">
        <div><label class="form-label" for="cr-situacao">Situação</label>
          <select id="cr-situacao" class="form-select">
            ${Object.entries(SIT_FLUXO).map(([v, r]) => `<option value="${v}" ${f.situacao === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select></div>
        <div><label class="form-label" for="cr-ano-edit">Ano letivo</label>
          <input id="cr-ano-edit" type="number" inputmode="numeric" class="form-control" value="${Utils.esc(f.ano_letivo ?? '')}"></div>
        <div><label class="form-label" for="cr-recebimento">Data de recebimento</label>
          <input id="cr-recebimento" type="date" class="form-control" value="${Utils.esc(f.data_recebimento ?? '')}"></div>
        <div><label class="form-label" for="cr-prazo-edit">Prazo</label>
          <input id="cr-prazo-edit" type="date" class="form-control" value="${Utils.esc(f.prazo ?? '')}"></div>
        <div><label class="form-label" for="cr-aprovacao">Data da aprovação</label>
          <input id="cr-aprovacao" type="date" class="form-control" value="${Utils.esc(f.data_aprovacao ?? '')}"></div>
        <div><label class="form-label" for="cr-edocs-edit">Código E-Docs</label>
          <input id="cr-edocs-edit" class="form-control" value="${Utils.esc(f.codigo_edocs ?? '')}"></div>
        <div class="gv-campo-largo"><label class="form-label" for="cr-norma-edit">Norma de referência</label>
          <input id="cr-norma-edit" class="form-control" value="${Utils.esc(f.norma_referencia ?? '')}"></div>
        <div class="gv-campo-largo"><label class="form-label" for="cr-obs-edit">Observação</label>
          <textarea id="cr-obs-edit" class="form-control" rows="2">${Utils.esc(f.observacao ?? '')}</textarea></div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="cr-salvar-dados"><i class="bi bi-check-lg"></i> Salvar dados do fluxo</button>
        <button type="button" class="btn btn-outline-danger" id="cr-excluir"><i class="bi bi-trash"></i> Excluir fluxo</button>
      </div>
      ${grupos.map(grupo => `
        <h3 class="secao">${Utils.esc(grupo)}</h3>
        <ul class="prot-lista">
          ${itens.map((item, idx) => item.grupo !== grupo ? '' : `
          <li class="prot-item ${item.situacao === 'feito' ? 'prot-feito' : ''}" data-item-fluxo="${idx}">
            <strong>${Utils.esc(item.titulo)}</strong>
            ${item.data ? `<span class="chip chip-ok">${Utils.fmtData(item.data)}</span>` : ''}
            <p>${Utils.esc(item.descricao)}</p>
            <div class="prot-base">Fundamento: ${Utils.esc(item.base)} ${botaoNorma(item.norma_busca)}</div>
            <div class="gv-item-campos">
              <div><label class="form-label" for="cr-i-sit-${idx}">Situação do item</label>
                <select id="cr-i-sit-${idx}" class="form-select" data-campo="situacao">
                  ${Object.entries(SIT_ITEM).map(([v, r]) => `<option value="${v}" ${item.situacao === v ? 'selected' : ''}>${r}</option>`).join('')}
                </select></div>
              <div><label class="form-label" for="cr-i-data-${idx}">Data</label>
                <input id="cr-i-data-${idx}" type="date" class="form-control" data-campo="data" value="${Utils.esc(item.data ?? '')}"></div>
              <div class="gv-campo-largo"><label class="form-label" for="cr-i-obs-${idx}">Observação/diligência</label>
                <textarea id="cr-i-obs-${idx}" class="form-control" rows="2" data-campo="observacao" placeholder="O que foi conferido; se diligência, o ajuste pedido e o retorno">${Utils.esc(item.observacao ?? '')}</textarea></div>
            </div>
            <button type="button" class="btn btn-primary btn-sm mt-2" data-salvar-item-fluxo="${idx}"><i class="bi bi-check-lg"></i> Salvar item</button>
            ${(item.historico || []).length ? `<details class="gv-historico"><summary>Histórico deste item (${item.historico.length})</summary>
              <ul>${[...item.historico].reverse().map(h => `<li>${Utils.fmtData(h.data)} — ${Utils.esc(SIT_ITEM[h.situacao] || h.situacao)}${h.observacao ? ` · ${Utils.esc(h.observacao)}` : ''}</li>`).join('')}</ul></details>` : ''}
          </li>`).join('')}
        </ul>`).join('')}
      ${(f.historico || []).length ? `<h3 class="secao">Histórico do fluxo</h3>
        <ul class="gv-historico">${[...f.historico].reverse().map(h =>
          `<li>${Utils.fmtData(h.data)} — ${Utils.esc(h.evento)}${h.detalhe ? ` · ${Utils.esc(h.detalhe)}` : ''}</li>`).join('')}</ul>` : ''}`;
  };

  const renderFluxos = async (box, escolasObj) => {
    await carregarFluxos();
    const cabecalho = `
      <p class="small text-secondary">Aprovação por escola do calendário escolar e do regimento específico
        (Portaria SEDU 090-R/2022, art. 24): documentos, conferência com a norma vigente
        (calendário 2027: Portaria 293-R/2026; regimento: Portaria 001-R/2026 — Diretriz Regimental Comum),
        diligência/ajustes, aprovação e arquivamento/publicidade. Os marcos do ano ficam na tela Calendário,
        aqui só referenciados. Fluxo aberto/atrasado aparece na Gestão à Vista e no Hoje/Pendências. ${botaoNorma('090-R')}</p>
      ${aviso ? `<p class="aviso-offline">${Utils.esc(aviso)}</p>` : ''}`;
    const aberto = fluxos.find(f => f.id === abertoFluxoId);
    if (aberto) {
      aberto.itens = itensDoFluxo(aberto);
      box.innerHTML = cabecalho + detalheFluxoHtml(aberto);
      ligarNormas(box);
      box.querySelector('#cr-voltar').onclick = () => { abertoFluxoId = null; renderFluxos(box, escolasObj); };
      box.querySelector('#cr-salvar-dados').onclick = async e => {
        const situacaoNova = box.querySelector('#cr-situacao').value;
        if (situacaoNova !== aberto.situacao) registrarHistorico(aberto, `Situação: ${SIT_FLUXO[aberto.situacao] || aberto.situacao} → ${SIT_FLUXO[situacaoNova]}`);
        aberto.situacao = situacaoNova;
        aberto.ano_letivo = Number(box.querySelector('#cr-ano-edit').value) || null;
        aberto.data_recebimento = box.querySelector('#cr-recebimento').value || null;
        aberto.prazo = box.querySelector('#cr-prazo-edit').value || null;
        aberto.data_aprovacao = box.querySelector('#cr-aprovacao').value || null;
        aberto.codigo_edocs = box.querySelector('#cr-edocs-edit').value.trim() || null;
        aberto.norma_referencia = box.querySelector('#cr-norma-edit').value.trim() || null;
        aberto.observacao = box.querySelector('#cr-obs-edit').value.trim() || null;
        aberto.titulo = `${aberto.tipo === 'regimento' ? 'Regimento escolar' : 'Calendário escolar'}${aberto.ano_letivo ? ` ${aberto.ano_letivo}` : ''} — ${Utils.escolaCurta(aberto.escola)}`;
        e.currentTarget.disabled = true;
        try { await salvarFluxo(aberto); Utils.toast('Fluxo salvo.'); renderFluxos(box, escolasObj); }
        catch (err) { Utils.erro(err); e.currentTarget.disabled = false; }
      };
      box.querySelector('#cr-excluir').onclick = async () => {
        if (!confirm('Excluir este fluxo de aprovação? Essa ação não pode ser desfeita.')) return;
        const { error } = await Db.client.from('aprovacoes_calendario_regimento').delete().eq('id', aberto.id);
        if (error) { Utils.erro(error); return; }
        abertoFluxoId = null; Utils.toast('Fluxo excluído.'); renderFluxos(box, escolasObj);
      };
      box.querySelectorAll('[data-salvar-item-fluxo]').forEach(btn => {
        btn.onclick = async () => {
          const idx = +btn.dataset.salvarItemFluxo;
          const li = box.querySelector(`[data-item-fluxo="${idx}"]`);
          const item = aberto.itens[idx];
          const novo = {
            situacao: li.querySelector('[data-campo="situacao"]').value,
            observacao: li.querySelector('[data-campo="observacao"]').value.trim(),
            data: li.querySelector('[data-campo="data"]').value || Utils.hojeISO()
          };
          const mudou = ['situacao', 'observacao'].some(c => (item[c] || '') !== novo[c]);
          Object.assign(item, novo);
          if (mudou) {
            item.historico = [...(item.historico || []), { data: novo.data, situacao: novo.situacao, observacao: novo.observacao }];
            registrarHistorico(aberto, `${item.titulo}: ${SIT_ITEM[novo.situacao]}`, novo.observacao);
          }
          btn.disabled = true;
          try { await salvarFluxo(aberto); Utils.toast('Item salvo.'); renderFluxos(box, escolasObj); }
          catch (err) { Utils.erro(err); btn.disabled = false; }
        };
      });
      return;
    }
    const lista = fluxos.filter(f => !filtroTipo || f.tipo === filtroTipo);
    box.innerHTML = cabecalho + `
      <div class="gv-filtros"><div>
        <label class="form-label" for="cr-f-tipo">Tipo</label>
        <select id="cr-f-tipo" class="form-select">
          <option value="">Calendário e regimento</option>
          <option value="calendario" ${filtroTipo === 'calendario' ? 'selected' : ''}>Só calendário</option>
          <option value="regimento" ${filtroTipo === 'regimento' ? 'selected' : ''}>Só regimento</option>
        </select></div></div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="cr-novo-calendario"><i class="bi bi-plus-lg"></i> Novo fluxo de calendário</button>
        <button type="button" class="btn btn-light" id="cr-novo-regimento"><i class="bi bi-plus-lg"></i> Novo fluxo de regimento</button>
      </div>
      ${lista.length ? `<ul class="lista mt-2">${lista.map(f => {
        const p = progressoFluxo(f);
        return `<li class="item" data-id="${f.id}">
          <div class="item-corpo" data-acao="abrir-fluxo" role="button" tabindex="0">
            <div class="item-titulo">${Utils.esc(f.titulo)}</div>
            <div class="item-meta">
              <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(f.escola))}</span>
              <span>${Utils.esc(SIT_FLUXO[f.situacao] || f.situacao)}</span>
              ${fluxoAtrasado(f) ? `<span class="chip chip-alerta">Atrasado — prazo ${Utils.fmtData(f.prazo)}</span>` : f.prazo && fluxoAberto(f) ? `<span>Prazo: ${Utils.fmtData(f.prazo)}</span>` : ''}
              ${f.codigo_edocs ? `<span>E-Docs ${Utils.esc(f.codigo_edocs)}</span>` : ''}
            </div>
            <div class="prot-progresso-linha">${barra(p)}</div>
          </div></li>`;
      }).join('')}</ul>`
      : Utils.vazio('Nenhum fluxo de calendário/regimento ainda.',
          'Crie um fluxo por escola e ano letivo: o checklist traz documentos, conferência com a norma vigente, diligência, aprovação e arquivamento.')}`;
    ligarNormas(box);
    box.querySelector('#cr-f-tipo').onchange = e => { filtroTipo = e.target.value; renderFluxos(box, escolasObj); };
    box.querySelector('#cr-novo-calendario').onclick = () => novoFluxo(box, escolasObj, { tipo: 'calendario' });
    box.querySelector('#cr-novo-regimento').onclick = () => novoFluxo(box, escolasObj, { tipo: 'regimento' });
    box.querySelectorAll('[data-acao="abrir-fluxo"]').forEach(el => {
      const abrir = () => { abertoFluxoId = el.closest('.item').dataset.id; renderFluxos(box, escolasObj); };
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) abrir(); });
    });
  };

  // ---------- Vida escolar: guia, árvore e registro ----------
  const institutoHtml = chave => {
    const g = GUIA[chave]; if (!g) return '';
    return `<div class="prot-item" data-instituto-detalhe="${chave}">
      <strong>${Utils.esc(INSTITUTOS[chave])}</strong>
      <p><strong>Quando cabe:</strong> ${Utils.esc(g.quando)}</p>
      <p><strong>Quem decide:</strong> ${Utils.esc(g.quem)}</p>
      <p><strong>Documentos:</strong> ${Utils.esc(g.documentos)}</p>
      <p><strong>Passo a passo:</strong></p>
      <ol>${g.passos.map(p => `<li>${Utils.esc(p)}</li>`).join('')}</ol>
      <p><strong>Cuidados/vedações:</strong> ${Utils.esc(g.cuidados)}</p>
      <div class="prot-base">Fundamento: ${Utils.esc(g.fundamento)} ${botaoNorma(g.norma_busca)}</div>
      <button type="button" class="btn btn-light btn-sm mt-2" data-registrar-caso="${chave}"><i class="bi bi-journal-plus"></i> Registrar orientação deste instituto</button>
    </div>`;
  };

  const novoCaso = (box, escolasObj, instituto = 'outro') => {
    Modal.abrir({
      titulo: 'Registrar orientação de vida escolar',
      corpo: `
        <p class="small text-secondary"><strong>Não registre nome, documento ou dado que identifique o aluno.</strong>
          Descreva só a situação (ex.: “transferido do exterior sem histórico, 8º ano”). O registro nasce sigiloso.</p>
        <label class="form-label" for="ve-escola">Escola</label>
        <select id="ve-escola" class="form-select mb-3">
          <option value="">Sem escola específica / orientação geral</option>
          ${escolasObj.map(e => `<option value="${e.id}">${Utils.esc(e.nome)}</option>`).join('')}
        </select>
        <label class="form-label" for="ve-instituto">Instituto</label>
        <select id="ve-instituto" class="form-select mb-3">
          ${Object.entries(INSTITUTOS).map(([v, r]) => `<option value="${v}" ${v === instituto ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
        <label class="form-label" for="ve-resumo">Resumo do caso (sem identificar o aluno)</label>
        <textarea id="ve-resumo" class="form-control mb-3" rows="3"></textarea>
        <label class="form-label" for="ve-orientacao">Orientação dada</label>
        <textarea id="ve-orientacao" class="form-control mb-3" rows="3"></textarea>
        <label class="form-label" for="ve-data">Data</label>
        <input id="ve-data" type="date" class="form-control mb-3" value="${Utils.hojeISO()}">
        <label class="form-label" for="ve-situacao">Situação</label>
        <select id="ve-situacao" class="form-select">
          ${Object.entries(SIT_CASO).map(([v, r]) => `<option value="${v}" ${v === 'orientacao_dada' ? 'selected' : ''}>${r}</option>`).join('')}
        </select>`,
      rotuloSalvar: 'Registrar orientação',
      aoSalvar: async root => {
        const resumo = root.querySelector('#ve-resumo').value.trim();
        if (!resumo) { Utils.toast('Descreva o resumo do caso (sem identificar o aluno).', 'erro'); return false; }
        const escolaId = root.querySelector('#ve-escola').value || null;
        const escola = escolasObj.find(e => e.id === escolaId);
        const inst = root.querySelector('#ve-instituto').value;
        const { error } = await Db.client.from('casos_vida_escolar').insert({
          escola_id: escolaId, escola: escola ? escola.nome : null, instituto: inst,
          resumo, orientacao: root.querySelector('#ve-orientacao').value.trim() || null,
          fundamento: GUIA[inst] ? GUIA[inst].fundamento : 'Portaria SEDU 090-R/2022, art. 23, XXII',
          sigilo: 'sigiloso',
          data_orientacao: root.querySelector('#ve-data').value || Utils.hojeISO(),
          situacao: root.querySelector('#ve-situacao').value,
          historico: [{ data: Utils.hojeISO(), evento: 'Orientação registrada', detalhe: '' }]
        });
        if (error) throw error;
        Utils.toast('Orientação registrada (sigilosa).');
        renderVida(box, escolasObj);
      }
    });
  };

  const renderVida = async (box, escolasObj) => {
    await carregarCasos();
    const no = ARVORE[arvoreAtual];
    box.innerHTML = `
      <p class="small text-secondary">Guia de decisão da regularização da vida escolar
        (Portaria SEDU 090-R/2022, art. 23, XXII; ${BASE_VIDA}; LDB arts. 23, §1º, e 24).
        Responda às perguntas guiadas ou abra direto o instituto. O que a norma não confirmou está
        marcado “a confirmar com a GENPRO/SRE”. ${botaoNorma('168-R')}</p>
      ${aviso ? `<p class="aviso-offline">${Utils.esc(aviso)}</p>` : ''}
      <h3 class="secao">Perguntas guiadas</h3>
      <div class="prot-item" id="ve-arvore">
        ${arvoreResultado ? `
          <p>Instituto indicado: <strong>${Utils.esc(INSTITUTOS[arvoreResultado])}</strong></p>
          ${institutoHtml(arvoreResultado)}
          <button type="button" class="btn btn-light btn-sm mt-2" id="ve-arvore-recomecar"><i class="bi bi-arrow-counterclockwise"></i> Recomeçar perguntas</button>`
        : `
          <p><strong>${Utils.esc(no.pergunta)}</strong></p>
          <div class="gv-acoes">
            ${no.opcoes.map((o, i) => `<button type="button" class="btn btn-light" data-arvore-opcao="${i}">${Utils.esc(o.rotulo)}</button>`).join('')}
          </div>
          ${arvoreAtual !== 'inicio' ? '<button type="button" class="btn btn-light btn-sm" id="ve-arvore-recomecar"><i class="bi bi-arrow-counterclockwise"></i> Recomeçar</button>' : ''}`}
      </div>
      <h3 class="secao">Institutos</h3>
      <div class="gv-acoes">
        ${Object.keys(GUIA).map(chave =>
          `<button type="button" class="btn ${institutoAberto === chave ? 'btn-primary' : 'btn-light'}" data-instituto="${chave}">${Utils.esc(INSTITUTOS[chave])}</button>`).join('')}
      </div>
      <div id="ve-instituto-detalhe">${institutoAberto ? institutoHtml(institutoAberto) : ''}</div>
      <h3 class="secao">Orientações registradas (${casos.length})</h3>
      <p class="small text-secondary">Registro opcional, sigiloso e sem identificar o aluno:
        não aparece em painel, exportação ou compartilhamento além de contagem genérica.</p>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="ve-novo-caso"><i class="bi bi-plus-lg"></i> Registrar orientação</button>
      </div>
      ${casos.length ? `<ul class="lista mt-2">${casos.map(c => `
        <li class="item"><div class="item-corpo">
          <div class="item-titulo">${Utils.esc(INSTITUTOS[c.instituto] || c.instituto)} — ${Utils.esc(c.resumo)}</div>
          <div class="item-meta">
            ${c.escola ? `<span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(c.escola))}</span>` : ''}
            <span>${Utils.fmtData(c.data_orientacao)}</span>
            <span>${Utils.esc(SIT_CASO[c.situacao] || c.situacao)}</span>
            ${c.sigilo === 'sigiloso' ? '<span class="chip chip-alerta">Sigiloso</span>' : ''}
          </div>
          ${c.orientacao ? `<div class="item-obs">Orientação: ${Utils.esc(c.orientacao)}</div>` : ''}
          ${c.fundamento ? `<div class="item-obs">Fundamento: ${Utils.esc(c.fundamento)}</div>` : ''}
        </div>
        <div class="acoes">
          <button type="button" class="btn btn-light btn-sm" data-excluir-caso="${c.id}" aria-label="Excluir registro"><i class="bi bi-trash"></i></button>
        </div></li>`).join('')}</ul>`
      : Utils.vazio('Nenhuma orientação registrada.', 'O registro é opcional: use quando quiser guardar a orientação dada, sem nome/documento do aluno.')}`;
    ligarNormas(box);
    box.querySelectorAll('[data-arvore-opcao]').forEach(btn => {
      btn.onclick = () => {
        const destino = ARVORE[arvoreAtual].opcoes[+btn.dataset.arvoreOpcao].destino;
        if (GUIA[destino]) { arvoreResultado = destino; institutoAberto = destino; }
        else arvoreAtual = destino;
        renderVida(box, escolasObj);
      };
    });
    const recomecar = box.querySelector('#ve-arvore-recomecar');
    if (recomecar) recomecar.onclick = () => { arvoreAtual = 'inicio'; arvoreResultado = null; renderVida(box, escolasObj); };
    box.querySelectorAll('[data-instituto]').forEach(btn => {
      btn.onclick = () => { institutoAberto = institutoAberto === btn.dataset.instituto ? null : btn.dataset.instituto; renderVida(box, escolasObj); };
    });
    box.querySelectorAll('[data-registrar-caso]').forEach(btn => {
      btn.onclick = () => novoCaso(box, escolasObj, btn.dataset.registrarCaso);
    });
    box.querySelector('#ve-novo-caso').onclick = () => novoCaso(box, escolasObj, institutoAberto || 'outro');
    box.querySelectorAll('[data-excluir-caso]').forEach(btn => {
      btn.onclick = async () => {
        if (!confirm('Excluir este registro de orientação?')) return;
        const { error } = await Db.client.from('casos_vida_escolar').delete().eq('id', btn.dataset.excluirCaso);
        if (error) { Utils.erro(error); return; }
        Utils.toast('Registro excluído.');
        renderVida(box, escolasObj);
      };
    });
  };

  const abrirFluxo = id => { abertoFluxoId = id; };
  return { renderFluxos, renderVida, abrirFluxo, itensCalendario, itensRegimento,
    itensDoFluxo, progressoFluxo, fluxoAberto, fluxoAtrasado, GUIA, ARVORE, INSTITUTOS, SIT_FLUXO };
})();
