// Protocolo/guia de credenciamento e renovação das escolas estaduais.
// Conteúdo normativo (conferido em 22/12/2026):
// - Resolução CEE-ES 3.777/2014 (texto atualizado): legalização da
//   instituição pública (arts. 13–20), documentos de gestão (arts. 47–55),
//   instalações (art. 69), aprovação/renovação de curso/etapa/modalidade
//   pública (arts. 125–129), tramitação (art. 148, redação da Res.
//   9.140/2025), saneamento (art. 152), EJA (arts. 269–274, redação da
//   Res. 8.778/2025) e educação profissional (arts. 368–407).
// - Resolução CEE-ES 9.110/2025: protocolo na SRE em abril ou outubro,
//   via E-Docs, autuado pelo diretor da escola estadual; vigência do ato
//   no ano letivo subsequente (abril) ou no 2º semestre subsequente
//   (outubro); revoga a Res. 5.118/2018.
// - Compilados GENPRO/SEDU: Portaria SEDU 090-R/2022 compilada (versão
//   01.2026) — atribuições do supervisor, legalização das escolas
//   estaduais (arts. 23–27), códigos E-Docs do Anexo VIII, GENPRO como
//   interessada; Selecta GENPRO 2019–2022 (atos oficiais por ano).
// - Materiais orientativos do CEE-ES para instituições públicas
//   (credenciamento e legalização de cursos/etapas), com documentos,
//   instalações, limites por turma e periodicidades.
// Terminologia da rede pública: criação (portaria) + aprovação para
// credenciamento/renovação (instituição) + aprovação/renovação da
// aprovação (curso/etapa/modalidade). "Autorização" é termo da rede
// privada. Não foi localizado checklist GENPRO público específico de
// credenciamento nem a Instrução Técnica E-Docs/CI GENPRO nº 31 na
// íntegra: o guia remete às versões encaminhadas à SRE.
const Protocolo = (() => {
  const FONTES = [
    { titulo: 'Compilado GENPRO — Portaria SEDU nº 090-R/2022 e alterações (versão 01.2026)', url: 'https://SEDU.es.gov.br/media/Chamadas/compilado-genpro-portaria-090-r-2022.pdf', nota: 'Atribuições da SRE/supervisão, legalização das escolas estaduais e códigos E-Docs (Anexo VIII).' },
    { titulo: 'Selecta GENPRO 2022 — Compilado de Atos Oficiais de 2022', url: 'https://sedu.es.gov.br/media/pdf%20e%20Arquivos/selecta-genpro-2022.pdf?v=1794844128000', nota: 'Atos oficiais por ano (2019–2022 na página da SEDU); ajuda a localizar atos antigos.' },
    { titulo: 'Materiais orientativos do CEE-ES (resumos esquemáticos)', url: 'https://cee.es.gov.br/materiais-orientativos', nota: 'Checklists públicos do CEE-ES para legalização de instituições e de cursos/etapas.' },
    { titulo: 'Legalização das instituições públicas — criação, credenciamento e renovação (CEE-ES)', url: 'https://cee.es.gov.br/media/materiais-orientativos/credenciamento-de-instituicoes-publicas-de-ensino.pdf', nota: 'Arts. 13–20 da Res. 3.777/2014: documentos do credenciamento e da renovação.' },
    { titulo: 'Legalização de cursos, etapas e modalidades públicas — aprovação e renovação (CEE-ES)', url: 'https://cee.es.gov.br/media/materiais-orientativos/legalizacao-de-cursos-e-etapas-de-instituicao-publica.pdf', nota: 'Arts. 128–129 da Res. 3.777/2014: documentos, instalações, limites por turma e periodicidades.' },
    { titulo: 'Supervisores Escolares — manuais e compilados (SEDU/GENPRO)', url: 'https://sedu.es.gov.br/supervisores-escolares', nota: 'Página oficial com Selecta GENPRO, compilados e guias.' }
  ];

  const TIPOS = {
    credenciamento: { rotulo: 'Credenciamento (aprovação inicial da instituição)', curto: 'Credenciamento', codigo: '99.0317', validade: '5 anos' },
    renovacao_credenciamento: { rotulo: 'Renovação de credenciamento da instituição', curto: 'Renovação de credenciamento', codigo: '99.0062', validade: '5 anos' },
    aprovacao_oferta: { rotulo: 'Aprovação de curso/etapa/modalidade (oferta nova)', curto: 'Aprovação de oferta', codigo: '99.0329', validade: 'conforme a oferta' },
    renovacao_aprovacao: { rotulo: 'Renovação da aprovação de curso/etapa/modalidade', curto: 'Renovação da aprovação', codigo: '99.0330', validade: 'conforme a oferta' },
    regularizacao_tecnico: { rotulo: 'Regularização de curso técnico vencido (recriação + aprovação)', curto: 'Regularização de técnico vencido', codigo: '99.0328 + 99.0329', validade: '3 anos (concomitante/subsequente)' }
  };

  const MODALIDADES = {
    instituicao: { rotulo: 'Instituição (todas as ofertas)', validade: '5 anos' },
    ef_ai: { rotulo: 'Ensino Fundamental — anos iniciais', validade: '5 anos' },
    ef_af: { rotulo: 'Ensino Fundamental — anos finais', validade: '5 anos' },
    em: { rotulo: 'Ensino Médio regular', validade: '5 anos' },
    em_integrado: { rotulo: 'Ensino Médio integrado à educação profissional técnica', validade: '5 anos' },
    eja: { rotulo: 'EJA — Educação de Jovens e Adultos', validade: '5 anos (qualificação profissional: 3 anos)' },
    tempo_integral: { rotulo: 'Tempo integral (EF/EM)', validade: '5 anos, como a etapa' },
    tecnico: { rotulo: 'Curso técnico concomitante/subsequente', validade: '3 anos' }
  };

  const profissional = m => ['em_integrado', 'tecnico'].includes(m);
  const basica = m => !profissional(m);

  // Itens do guia/checklist conforme tipo de processo e modalidade.
  // Cada item: chave, fase, titulo, descricao, documentos, responsavel,
  // prazo, base (fundamento), norma_busca (termo na Biblioteca) e
  // norma_url (texto oficial direto, quando não está na Biblioteca).
  const gerarItens = (tipo, modalidade) => {
    const prof = profissional(modalidade);
    const renovacao = tipo.startsWith('renovacao');
    const cred = tipo === 'credenciamento' || tipo === 'renovacao_credenciamento';
    const itens = [];
    const add = (fase, chave, titulo, descricao, documentos, responsavel, prazo, base, norma_busca, norma_url) =>
      itens.push({ chave, fase, titulo, descricao, documentos, responsavel, prazo, base, norma_busca: norma_busca || '', norma_url: norma_url || '', feito: false, data: null, observacao: '' });

    // Fase 1 — Diagnóstico e planejamento
    add('1. Diagnóstico e janela', 'levantar-atos', 'Levantar os atos vigentes da escola e da oferta',
      'Localizar a resolução de credenciamento e a de aprovação de cada oferta (número, Diário Oficial, início e fim de vigência) na pasta da escola, na planilha de atos da SRE, no SEGES e nos Atos das escolas aqui do sistema. Ler a resolução artigo por artigo: cada oferta pode ter vigência própria. Não confiar só no PPP ou no histórico escolar.',
      'Resoluções do CEE-ES publicadas; portaria de criação da escola/oferta', 'Supervisor + direção', 'Antes de tudo',
      'Portaria SEDU 090-R/2022, arts. 23, VIII, e 24 (auditoria de vigência e planilha de atos)', '090-R');
    add('1. Diagnóstico e janela', 'janela', 'Definir a janela de protocolo (abril ou outubro) e a vigência resultante',
      'O protocolo é na SRE, em abril ou outubro. Ato de processo de abril vige do início do ano letivo subsequente; o de outubro, do 2º semestre subsequente. Para ato que vence no fim do ano, o protocolo seguro é abril do ano anterior ao vencimento — outubro do ano do vencimento deixa o 1º semestre seguinte descoberto no papel.',
      'Calendário do processo com janela e vigência esperada', 'Supervisor', 'Abril ou outubro',
      'Resolução CEE-ES 9.110/2025, arts. 2º, 5º e 6º', '9.110');
    if (tipo === 'regularizacao_tecnico') {
      add('1. Diagnóstico e janela', 'tecnico-vencido', 'Confirmar o vencimento e suspender nova matrícula na oferta vencida',
        'Curso técnico com prazo esgotado e sem renovação é considerado encerrado pelo CEE; diploma/certificado exige instituição credenciada e curso previamente aprovado, com SISTEC. Não matricular nova turma sem ato válido e sem orientação formal da SRE/GENPRO/CEE-ES. Registrar por escrito a comunicação à direção e à GENPRO (Gestão à Vista).',
        'Comunicação escrita à direção; registro na Gestão à Vista', 'Supervisor → direção/SRE/GENPRO', 'Imediatamente',
        'Res. CEE 3.777/2014, arts. 141, §3º, 143, 392, IX, e 405; Portaria 090-R/2022, art. 24, §§5º–6º', '3.777');
    }
    add('1. Diagnóstico e janela', 'comunicar-escola', 'Comunicar a escola por escrito e solicitar os documentos',
      'Ofício/e-mail à direção com a lista de documentos, responsáveis e prazos internos, deixando margem para análise da SRE e visita antes do fim da janela. Irregularidade de ato detectada deve ser informada por escrito, de imediato, com as providências.',
      'Comunicação escrita com lista e prazos', 'Supervisor → direção', 'Cerca de 6 meses antes da janela (prática)',
      'Portaria SEDU 090-R/2022, art. 23, §2º', '090-R');

    // Fase 2 — Criação (quando aplicável)
    if (tipo === 'credenciamento' || tipo === 'aprovacao_oferta' || tipo === 'regularizacao_tecnico') {
      add('2. Criação (portaria)', 'criacao', cred ? 'Ato de criação da instituição publicado' : 'Portaria de criação do curso/etapa/modalidade publicada',
        'A criação de instituição ou de oferta pública é ato do Poder Executivo e registra denominação, localização, oferta, faixa etária (educação infantil), vagas e previsão de início. Na rede estadual, a solicitação da portaria segue a Portaria SEDU 083-R/2020. Publicado o ato, orientar a escola a protocolizar a aprovação, respeitada a janela abril/outubro.',
        'Portaria de criação publicada no Diário Oficial', 'SEDU (solicitação via SRE/escola)', tipo === 'credenciamento' ? '180 dias antes do início das atividades' : 'Antes do protocolo de aprovação',
        'Res. CEE 3.777/2014, arts. 15–16 e 127; Portaria SEDU 083-R/2020; Portaria 090-R/2022, art. 24, §1º', '083-R');
    }

    // Fase 3 — Documentos pedagógicos e de gestão
    add('3. Documentos', 'regimento', 'Regimento escolar atualizado e aprovado pela SRE',
      'O regimento da educação básica é aprovado pela SRE antes do envio ao CEE-ES, alinhado à Diretriz Regimental Comum da rede estadual. Na renovação, juntar também o relatório de alterações/inovações do regimento.',
      'Regimento aprovado pela SRE' + (renovacao ? ' + relatório de alterações' : ''), 'Escola + SRE', 'Antes do protocolo',
      'Res. CEE 3.777/2014, arts. 17, I, e 53, §2º; Portaria SEDU 001-R/2026', '001-R');
    if (basica(modalidade) || modalidade === 'instituicao' || modalidade === 'em_integrado') {
      add('3. Documentos', 'ppp', renovacao ? 'PPP novo para o interstício, demonstrando a evolução institucional' : 'Projeto Político-Pedagógico (PPP) elaborado',
        'PPP conforme o art. 47, I: identificação e caracterização da escola, contexto/comunidade, gestão democrática, recursos, apoio ao estudante, educação inclusiva, proposta pedagógica (matrizes, componentes e cargas horárias, metodologias e avaliação), plano de ação/metas e autoavaliação com escuta da comunidade. Plano de metas e sustentabilidade para 5 anos.',
        'PPP atualizado', 'Escola', 'Antes do protocolo',
        'Res. CEE 3.777/2014, arts. 17, III, 20, 47, I, e 138', '3.777');
    }
    if (prof || modalidade === 'instituicao') {
      add('3. Documentos', 'pdi-pai', 'PDI e PAI da educação profissional atualizados',
        'Plano de Desenvolvimento Institucional (art. 47, II) e Plano de Autoavaliação Institucional (arts. 48–51). Escola que oferta educação básica e profissional protocoliza PPP para a básica e PDI/PAI para a profissional.',
        'PDI + PAI', 'Escola', 'Antes do protocolo',
        'Res. CEE 3.777/2014, arts. 17, IV–V, e 47, §1º', '3.777');
      add('3. Documentos', 'plano-curso', 'Plano de Curso por habilitação, conforme o CNCT',
        'Identificação do curso e eixo tecnológico, justificativa/objetivos, requisitos de acesso, perfil do egresso, organização curricular com ementas e bibliografia, metodologia, avaliação e aproveitamento, prática profissional, estágio supervisionado quando previsto, infraestrutura, pessoal e certificados/diplomas. Conferir carga horária do Catálogo Nacional de Cursos Técnicos.',
        'Plano(s) de Curso', 'Escola (coordenador de curso)', 'Antes do protocolo',
        'Res. CEE 3.777/2014, arts. 17, VI, e 389; CNCT', '3.777');
    }
    if (renovacao) {
      add('3. Documentos', 'autoavaliacao', cred ? 'Relatório sintético de autoavaliação institucional' : 'Comprovação da evolução da oferta a partir da autoavaliação',
        'Relatório com medidas de melhoria contínua; o novo PPP/PDI e o relatório devem demonstrar a evolução e o desenvolvimento institucional no período.',
        'Relatório sintético de autoavaliação', 'Escola', 'Antes do protocolo',
        cred ? 'Res. CEE 3.777/2014, art. 20' : 'Res. CEE 3.777/2014, art. 129', '3.777');
    }
    if (cred) {
      add('3. Documentos', 'pspn', 'Comprovação do cumprimento do piso nacional do magistério (PSPN)',
        'Documento que comprova o cumprimento da Lei do Piso Salarial Profissional Nacional.',
        'Comprovação do PSPN', 'Escola/SEDU', 'Antes do protocolo',
        'Res. CEE 3.777/2014, art. 17, VII', '3.777');
    }
    if (!cred) {
      add('3. Documentos', 'plano-operacional', 'Plano operacional da instituição',
        'Calendário escolar garantindo dias letivos e carga horária da LDB (exames finais, recuperação, conselho de classe, formação continuada, feriados e férias) e plano de funcionamento (organização do espaço/horário frente à infraestrutura física e tecnológica).',
        'Plano operacional (calendário + funcionamento)', 'Escola', 'Antes do protocolo',
        'Res. CEE 3.777/2014, arts. 54–55', '3.777');
    }
    add('3. Documentos', 'arf-laac', 'Declaração ARF/LAAC emitida pela SRE',
      'Declaração de regularidade das atas de resultados finais (ARF) e lista de alunos concluintes (LAAC), emitida pela SRE conforme a CI/SEDU/SEPLA/GENPRO nº 31 (citada pelo CEE-ES; geralmente a própria SRE inclui no processo).',
      'Declaração ARF/LAAC', 'SRE', 'Antes do protocolo',
      'CI/SEDU/SEPLA/GENPRO nº 31 (citada nos materiais do CEE-ES)', '');

    // Especificidades por modalidade
    const especifico = {
      ef_ai: ['Conferir condições dos anos iniciais', 'Docentes com Pedagogia/Normal; limites de 25 alunos (1º–3º ano) e 30 (4º–5º); sala com 1,20 m² por estudante; laboratórios de ciências e informática (fixo ou móvel); biblioteca com acervo atualizado.', 'Res. CEE 3.777/2014, arts. 69, 138, §2º, e 56–65', '3.777'],
      ef_af: ['Conferir condições dos anos finais', 'Docentes habilitados por área; limite de 35 alunos por turma; laboratórios de ciências e informática; biblioteca; quadra ou espaço adequado de educação física.', 'Res. CEE 3.777/2014, arts. 69, 138, §2º, e 56–65', '3.777'],
      em: ['Conferir matriz do Ensino Médio', 'Organização curricular conforme a Lei 14.945/2024 e a Resolução CEE/ES 8.777/2025 (formação geral básica e itinerários); limite de 40 por turma; laboratórios de informática e de física/química/biologia; biblioteca.', 'Lei 14.945/2024; Res. CEE/ES 8.777/2025', '8.777'],
      em_integrado: ['Conferir o integrado: cargas, laboratórios técnicos e SISTEC', 'Carga total mínima conforme o CNCT (3.000/3.100/3.200h no articulado integrado); laboratórios técnicos específicos do CNCT; biblioteca física ou virtual; coordenador de curso da área; cadastro do curso no SISTEC. Validade da aprovação: 5 anos — sempre confirmar no ato da oferta.', 'Res. CEE 3.777/2014, arts. 377, 389, 392, IX, e 395', '3.777'],
      eja: ['Conferir a EJA: segmentos, cargas, idades e formas de oferta', 'Aprovação prévia do CEE (exceto 1º segmento do EF criado pela SEDU); idades mínimas de 15 anos (EF) e 18 anos (EM); cargas por segmento do art. 273 (redação da Res. 8.778/2025); formas do art. 274 (EaD só no 3º segmento, até 40%); DCEJA e ciclos de aprendizagem. Qualificação profissional da EJA renova a cada 3 anos.', 'Res. CEE 3.777/2014, arts. 270–274; Res. 7.948/2024; Res. 8.778/2025', '8.778'],
      tempo_integral: ['Conferir o tempo integral como qualificador da etapa', 'Não há credenciamento autônomo de tempo integral: a aprovação é da etapa em tempo integral. Demonstrar no PPP/plano operacional a jornada ampliada, refeições, espaços de vivência e equipe do modelo, conforme a LC ES 928/2019 e a Lei 14.640/2023. Confirmar exigências específicas na instrução vigente da GENPRO/SEDU.', 'LC ES 928/2019; Lei 14.640/2023', '928'],
      tecnico: ['Conferir o técnico concomitante/subsequente', 'Subsequente só para quem concluiu o EM; concomitante com matrículas distintas (projeto unificado exige convênio). Cargas mínimas de 800/1.000/1.200h conforme o CNCT; laboratórios técnicos; coordenador de curso; SISTEC. Renovação a cada 3 anos.', 'Res. CEE 3.777/2014, arts. 377–380 e 397', '3.777'],
      instituicao: ['Conferir instalações, biblioteca, AEE e profissionais', 'Ambientes administrativos e de alimentação, acessibilidade, sanitários (1 + 1 lavatório por pavimento a cada 40 estudantes/turno, + 2 acessíveis), salas dentro dos limites por turma, biblioteca, sala de recursos multifuncionais e profissionais habilitados (docentes, especialistas e administrativos; secretário escolar com curso de 120h). Currículos ficam na escola, à disposição do controle.', 'Res. CEE 3.777/2014, arts. 56–69 e 149; Res. 5.077/2018; Res. 8.200/2024', '5.077']
    }[modalidade];
    add('3. Documentos', 'especifico-modalidade', especifico[0], especifico[1],
      'Evidências/registros fotográficos dos ambientes, quando úteis', 'Escola + supervisor', 'Antes do protocolo', especifico[2], especifico[3]);

    // Fase 4 — Protocolo
    add('4. Protocolo no E-Docs', 'requerimento', 'Requerimento ao Secretário de Estado da Educação',
      cred
        ? 'Requerimento de ' + (renovacao ? 'renovação de credenciamento' : 'aprovação para credenciamento') + ' acompanhado da documentação. Modelos oficiais não foram localizados publicamente: usar o modelo vigente da SRE/GENPRO/CEE-ES.'
        : 'Requerimento de ' + (renovacao ? 'renovação da aprovação' : 'aprovação') + ' da oferta, assinado pelo diretor/representante legal, caracterizando a oferta (nº de vagas e turno). Modelos oficiais não foram localizados publicamente: usar o modelo vigente da SRE/GENPRO/CEE-ES.' + (renovacao ? ' Alteração de organização curricular e de vagas só se pede na renovação.' : ''),
      'Requerimento assinado', 'Direção da escola', 'Na janela (abril/outubro)',
      'Res. CEE 9.110/2025, arts. 3º e 7º; Res. 3.777/2014, arts. 128–129', '9.110');
    add('4. Protocolo no E-Docs', 'autuar-edocs', 'Autuar o processo no E-Docs e protocolar na SRE',
      'Na rede estadual, o diretor autua o processo no E-Docs e encaminha à SRE da jurisdição, na janela de abril ou outubro, seguindo a Instrução Técnica da GENPRO e o código do Anexo VIII da Portaria 090-R/2022 (' + TIPOS[tipo].codigo + '). Registrar aqui o código do processo. A GENPRO consta como interessada para monitoramento.',
      'Processo E-Docs autuado (código registrado)', 'Direção da escola', 'Abril ou outubro',
      'Res. CEE 9.110/2025, arts. 2º–3º; Portaria 090-R/2022, art. 27 e Anexo VIII', '090-R');

    // Fase 5 — Análise, visita e diligências
    add('5. Análise e visita', 'analise-sre', 'Análise na SRE com verificação in loco e relatório',
      'A SRE analisa com instrumentos próprios e verificação in loco por comissão de, no mínimo, dois supervisores, observando instalações (art. 69), regimento, organização curricular e profissionais. Prazo da SRE: até 60 dias do recebimento para visita, relatório e encaminhamento ao CEE, nas janelas abril–junho e outubro–dezembro. Falta de documento impede a tramitação e arquiva o processo.',
      'Relatório/parecer da comissão da SRE', 'SRE (supervisores)', 'Até 60 dias; encaminhamento abr–jun ou out–dez',
      'Res. CEE 3.777/2014, art. 148, §§1º–7º; Res. 9.110/2025, art. 4º', '3.777');
    add('5. Análise e visita', 'diligencias', 'Responder diligências e cumprir Termo de Compromisso, se houver',
      'Deficiências sanáveis podem virar Termo de Compromisso com obrigações e prazo de saneamento de até 12 meses, com nova verificação in loco da SRE ao final. Acompanhar a tramitação no E-Docs e não deixar pendência documental vencer.',
      'Respostas às diligências; evidências do saneamento', 'Escola + supervisor', 'Nos prazos fixados',
      'Res. CEE 3.777/2014, art. 152', '3.777');

    // Fase 6 — CEE, publicação e pós-publicação
    add('6. CEE e publicação', 'cee-plenaria', 'Comissão, relator, plenária e homologação no CEE-ES',
      'Distribuição à comissão específica, análise do relator, decisão da comissão, deliberação em plenária, homologação pelo Secretário de Estado da Educação e publicação no Diário Oficial. Acompanhar o parecer e a resolução.',
      'Parecer CEE-ES; resolução homologada', 'CEE-ES/SEDU', 'Após o encaminhamento da SRE',
      'Res. CEE 3.777/2014, art. 148, V–IX', '3.777');
    add('6. CEE e publicação', 'publicacao', 'Conferir a publicação e a vigência do novo ato',
      'Ler a resolução publicada artigo por artigo: vigência do credenciamento e de cada oferta, vagas/turnos e eventuais retroações ou condições. Vigência esperada: ano letivo subsequente (protocolo de abril) ou 2º semestre subsequente (outubro), salvo o que a própria resolução dispuser.',
      'Resolução publicada no Diário Oficial', 'Supervisor', 'Na publicação',
      'Res. CEE 9.110/2025, arts. 5º–6º', '9.110');
    add('6. CEE e publicação', 'pos-publicacao', 'Atualizar registros: pasta da escola, planilha de atos, SEGES e documentos escolares',
      'Inserir o ato publicado na pasta da escola, atualizar a planilha de atos da SRE e a Gestão à Vista à GENPRO, cadastrar o ato no SEGES e ajustar PPP/regimento/calendário e documentos escolares (histórico/certificado/diploma com o ato mais recente). Para curso técnico, atualizar o SISTEC.',
      'Ato arquivado e cadastrado; documentos atualizados', 'SRE + escola', 'Imediatamente após a publicação',
      'Portaria 090-R/2022, arts. 24, §2º, 26 e 27; Res. 3.777/2014, art. 392, IX', '090-R');
    add('6. CEE e publicação', 'proximo-vencimento', 'Agendar o próximo vencimento e encerrar o acompanhamento',
      'Registrar a nova data de vencimento (' + MODALIDADES[modalidade].validade + ') nos Atos das escolas e criar a tarefa de abertura do próximo ciclo com antecedência para a janela de abril anterior ao vencimento.',
      'Vencimento registrado; tarefa futura criada', 'Supervisor', 'No encerramento',
      'Res. CEE 3.777/2014, art. 18; material orientativo do CEE-ES (periodicidades)', '3.777');

    return itens;
  };

  let acompanhamentos = [];
  let escolas = [];
  let renovacoes = [];
  let aba = 'guia';
  let guiaTipo = 'renovacao_credenciamento';
  let guiaModalidade = 'instituicao';
  let abertoId = null;

  const progresso = a => {
    const total = (a.itens || []).length;
    const feitas = (a.itens || []).filter(i => i.feito).length;
    return { feitas, total, pct: total ? Math.round(feitas * 100 / total) : 0 };
  };

  const carregar = async () => {
    const [ra, re, rr] = await Promise.all([
      Db.client.from('protocolo_acompanhamentos').select('*').order('vencimento_data', { ascending: true, nullsFirst: false }),
      Db.client.from('escolas').select('id,nome').eq('ativa', true).order('nome'),
      Db.client.from('renovacoes').select('id,titulo,escola,status').order('vencimento_data', { ascending: true, nullsFirst: false })
    ]);
    if (ra.error) throw ra.error;
    acompanhamentos = ra.data || [];
    escolas = re.data || [];
    renovacoes = rr.data || [];
  };

  const salvar = async a => {
    const { error } = await Db.client.from('protocolo_acompanhamentos')
      .update({ itens: a.itens, status: a.status, codigo_edocs: a.codigo_edocs, janela_protocolo: a.janela_protocolo, vencimento_data: a.vencimento_data, renovacao_id: a.renovacao_id, observacao: a.observacao, updated_at: new Date().toISOString() })
      .eq('id', a.id);
    if (error) throw error;
  };

  const barra = p => `
    <div class="prot-progresso" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso do checklist">
      <div class="prot-progresso-barra" style="width:${p.pct}%"></div>
    </div>
    <span class="prot-progresso-rotulo">${p.feitas}/${p.total} itens · ${p.pct}%</span>`;

  const itemGuiaHtml = (item, numero) => `
    <li class="prot-item">
      <div class="prot-item-topo"><span class="prot-numero">${numero}</span><strong>${Utils.esc(item.titulo)}</strong></div>
      <p>${Utils.esc(item.descricao)}</p>
      <div class="item-meta">
        <span><i class="bi bi-person"></i> ${Utils.esc(item.responsavel)}</span>
        <span><i class="bi bi-clock"></i> ${Utils.esc(item.prazo)}</span>
      </div>
      <div class="prot-docs"><i class="bi bi-folder2-open"></i> ${Utils.esc(item.documentos)}</div>
      <div class="prot-base">Fundamento: ${Utils.esc(item.base)}
        ${item.norma_busca ? `<button type="button" class="btn btn-sm btn-light prot-norma" data-norma="${Utils.esc(item.norma_busca)}"><i class="bi bi-book"></i> Ver na Biblioteca</button>` : ''}
        ${item.norma_url ? `<a class="btn btn-sm btn-light" href="${Utils.esc(item.norma_url)}" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right"></i> Texto oficial</a>` : ''}
      </div>
    </li>`;

  const fasesHtml = itens => {
    const fases = [...new Set(itens.map(i => i.fase))];
    let n = 0;
    return fases.map(fase => `
      <h3 class="secao">${Utils.esc(fase)}</h3>
      <ol class="prot-lista">${itens.filter(i => i.fase === fase).map(i => itemGuiaHtml(i, ++n)).join('')}</ol>`).join('');
  };

  const ligarNormas = box => {
    box.querySelectorAll('[data-norma]').forEach(b => b.onclick = () => {
      if (typeof Legislacoes !== 'undefined' && Legislacoes.buscar) Legislacoes.buscar(b.dataset.norma);
      Biblioteca.abrir('legislacoes');
    });
  };

  const formularioNovo = (tipo, modalidade, recarregar) => {
    Modal.abrir({
      titulo: 'Novo checklist do protocolo',
      corpo: `
        <label class="form-label" for="prot-escola">Escola</label>
        <select id="prot-escola" class="form-select mb-3">
          <option value="">Selecione a escola…</option>
          ${escolas.map(e => `<option value="${e.id}">${Utils.esc(e.nome)}</option>`).join('')}
        </select>
        <div class="row g-2">
          <div class="col-12 col-sm-6">
            <label class="form-label" for="prot-tipo">Tipo de processo</label>
            <select id="prot-tipo" class="form-select">
              ${Object.entries(TIPOS).map(([v, t]) => `<option value="${v}" ${v === tipo ? 'selected' : ''}>${t.rotulo}</option>`).join('')}
            </select>
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label" for="prot-modalidade">Modalidade/oferta</label>
            <select id="prot-modalidade" class="form-select">
              ${Object.entries(MODALIDADES).map(([v, m]) => `<option value="${v}" ${v === modalidade ? 'selected' : ''}>${m.rotulo}</option>`).join('')}
            </select>
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label" for="prot-oferta">Oferta detalhada (opcional)</label>
            <input id="prot-oferta" class="form-control" placeholder="Ex.: Técnico em Informática para Internet integrado">
          </div>
          <div class="col-6 col-sm-3">
            <label class="form-label" for="prot-vencimento">Vencimento do ato</label>
            <input id="prot-vencimento" type="date" class="form-control">
          </div>
          <div class="col-6 col-sm-3">
            <label class="form-label" for="prot-janela">Janela de protocolo</label>
            <input id="prot-janela" class="form-control" placeholder="Ex.: abril/2027">
          </div>
          <div class="col-12">
            <label class="form-label" for="prot-renovacao">Vincular a uma renovação existente (opcional)</label>
            <select id="prot-renovacao" class="form-select">
              <option value="">Sem vínculo</option>
              ${renovacoes.map(r => `<option value="${r.id}">${Utils.esc(r.titulo)}</option>`).join('')}
            </select>
          </div>
        </div>`,
      rotuloSalvar: 'Criar checklist',
      aoSalvar: async root => {
        const escolaId = root.querySelector('#prot-escola').value;
        if (!escolaId) { Utils.toast('Selecione a escola.', 'erro'); return false; }
        const escola = escolas.find(e => e.id === escolaId);
        const t = root.querySelector('#prot-tipo').value;
        const m = root.querySelector('#prot-modalidade').value;
        const oferta = root.querySelector('#prot-oferta').value.trim();
        const { data, error } = await Db.client.from('protocolo_acompanhamentos').insert({
          escola_id: escolaId,
          escola: escola.nome,
          titulo: `${TIPOS[t].curto} — ${Utils.escolaCurta(escola.nome)}${oferta ? ` (${oferta})` : m !== 'instituicao' ? ` (${MODALIDADES[m].rotulo})` : ''}`,
          tipo_processo: t,
          modalidade: m,
          oferta: oferta || null,
          vencimento_data: root.querySelector('#prot-vencimento').value || null,
          janela_protocolo: root.querySelector('#prot-janela').value.trim() || null,
          renovacao_id: root.querySelector('#prot-renovacao').value || null,
          itens: gerarItens(t, m)
        }).select().single();
        if (error) throw error;
        Utils.toast('Checklist criado.');
        aba = 'checklists';
        abertoId = data.id;
        recarregar();
      }
    });
  };

  const detalheHtml = a => {
    const p = progresso(a);
    const fases = [...new Set((a.itens || []).map(i => i.fase))];
    return `
      <button type="button" class="btn btn-light btn-sm mb-2" id="prot-voltar"><i class="bi bi-arrow-left"></i> Todos os checklists</button>
      <h2 class="h5">${Utils.esc(a.titulo)}</h2>
      <div class="item-meta mb-2">
        <span class="chip chip-tipo">${Utils.esc(TIPOS[a.tipo_processo]?.curto || a.tipo_processo)}</span>
        <span>${Utils.esc(MODALIDADES[a.modalidade]?.rotulo || a.modalidade)}</span>
        ${a.vencimento_data ? `<span>Vencimento: ${Utils.fmtData(a.vencimento_data)}</span>` : ''}
        ${a.janela_protocolo ? `<span>Protocolo: ${Utils.esc(a.janela_protocolo)}</span>` : ''}
        ${a.codigo_edocs ? `<span>E-Docs ${Utils.esc(a.codigo_edocs)}</span>` : ''}
      </div>
      <div class="prot-progresso-linha" id="prot-progresso">${barra(p)}</div>
      <div class="row g-2 my-2">
        <div class="col-12 col-sm-4">
          <label class="form-label" for="prot-d-edocs">Código no E-Docs</label>
          <input id="prot-d-edocs" class="form-control" value="${Utils.esc(a.codigo_edocs)}" placeholder="Ex.: 2027-XXXXXX">
        </div>
        <div class="col-6 col-sm-4">
          <label class="form-label" for="prot-d-status">Situação</label>
          <select id="prot-d-status" class="form-select">
            ${[['em_andamento', 'Em andamento'], ['aguardando_escola', 'Aguardando a escola'], ['protocolado', 'Protocolado'], ['concluido', 'Concluído'], ['arquivado', 'Arquivado']].map(([v, r]) => `<option value="${v}" ${a.status === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div class="col-6 col-sm-4 d-flex align-items-end">
          <button type="button" class="btn btn-outline-danger" id="prot-excluir"><i class="bi bi-trash"></i> Excluir checklist</button>
        </div>
      </div>
      ${fases.map(fase => `
        <h3 class="secao">${Utils.esc(fase)}</h3>
        <ul class="prot-lista">
          ${(a.itens || []).map((item, idx) => item.fase !== fase ? '' : `
          <li class="prot-item ${item.feito ? 'prot-feito' : ''}" data-item="${idx}">
            <label class="prot-check">
              <input type="checkbox" class="form-check-input" data-campo="feito" ${item.feito ? 'checked' : ''}>
              <span><strong>${Utils.esc(item.titulo)}</strong>${item.data ? ` <span class="chip chip-ok">${Utils.fmtData(item.data)}</span>` : ''}</span>
            </label>
            <p>${Utils.esc(item.descricao)}</p>
            <div class="item-meta"><span><i class="bi bi-person"></i> ${Utils.esc(item.responsavel)}</span><span><i class="bi bi-clock"></i> ${Utils.esc(item.prazo)}</span></div>
            <div class="prot-docs"><i class="bi bi-folder2-open"></i> ${Utils.esc(item.documentos)}</div>
            <div class="prot-base">Fundamento: ${Utils.esc(item.base)}
              ${item.norma_busca ? `<button type="button" class="btn btn-sm btn-light prot-norma" data-norma="${Utils.esc(item.norma_busca)}"><i class="bi bi-book"></i> Ver na Biblioteca</button>` : ''}
            </div>
            <input class="form-control prot-obs" data-campo="observacao" value="${Utils.esc(item.observacao)}" placeholder="Anotação deste item (salva ao sair do campo)" aria-label="Anotação do item">
          </li>`).join('')}
        </ul>`).join('')}`;
  };

  const render = async box => {
    await carregar();
    const aberto = acompanhamentos.find(a => a.id === abertoId);
    box.innerHTML = `
      <div class="cabecalho"><h1>Protocolo</h1>
        <button type="button" class="btn btn-primary" id="prot-novo"><i class="bi bi-plus-lg"></i> Novo checklist</button>
      </div>
      <p class="small text-secondary">Guia passo a passo de credenciamento, renovação de credenciamento e aprovação/renovação de ofertas das escolas estaduais, com checklist salvo por escola. Na rede pública o ato da oferta se chama <strong>aprovação</strong> (não autorização, termo da rede privada).</p>
      <div class="abas" role="tablist">
        <button role="tab" data-aba="guia" class="${aba === 'guia' ? 'ativa' : ''}" aria-selected="${aba === 'guia'}">Guia passo a passo</button>
        <button role="tab" data-aba="checklists" class="${aba === 'checklists' ? 'ativa' : ''}" aria-selected="${aba === 'checklists'}">Meus checklists (${acompanhamentos.length})</button>
      </div>
      <div id="prot-conteudo"></div>`;
    const conteudo = box.querySelector('#prot-conteudo');
    box.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { aba = b.dataset.aba; abertoId = null; render(box); });
    box.querySelector('#prot-novo').onclick = () => formularioNovo(guiaTipo, guiaModalidade, () => render(box));

    if (aba === 'guia') {
      const itens = gerarItens(guiaTipo, guiaModalidade);
      conteudo.innerHTML = `
        <div class="row g-2 my-2">
          <div class="col-12 col-sm-6">
            <label class="form-label" for="guia-tipo">Tipo de processo</label>
            <select id="guia-tipo" class="form-select">
              ${Object.entries(TIPOS).map(([v, t]) => `<option value="${v}" ${v === guiaTipo ? 'selected' : ''}>${t.rotulo}</option>`).join('')}
            </select>
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label" for="guia-modalidade">Modalidade/oferta</label>
            <select id="guia-modalidade" class="form-select">
              ${Object.entries(MODALIDADES).map(([v, m]) => `<option value="${v}" ${v === guiaModalidade ? 'selected' : ''}>${m.rotulo} — validade ${m.validade}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="prot-resumo">
          <strong>Resumo:</strong> protocolo na SRE em <strong>abril ou outubro</strong>, via E-Docs autuado pelo diretor (código ${TIPOS[guiaTipo].codigo});
          análise e visita da SRE em até 60 dias; encaminhamento ao CEE-ES de abril a junho ou outubro a dezembro;
          ato de abril vige do ano letivo subsequente, o de outubro do 2º semestre subsequente.
          <button type="button" class="btn btn-sm btn-primary ms-1" id="guia-criar"><i class="bi bi-list-check"></i> Criar checklist deste guia</button>
        </div>
        ${fasesHtml(itens)}
        <h3 class="secao">Fontes (GENPRO e CEE-ES)</h3>
        <ul class="lista">
          ${FONTES.map(f => `<li class="item"><div class="item-corpo">
            <div class="item-titulo"><a href="${Utils.esc(f.url)}" target="_blank" rel="noopener">${Utils.esc(f.titulo)}</a></div>
            <div class="item-meta"><span>${Utils.esc(f.nota)}</span></div></div></li>`).join('')}
        </ul>
        <p class="small text-secondary mt-2">Não foi localizado checklist GENPRO público específico de credenciamento, nem a Instrução Técnica do E-Docs e a CI GENPRO nº 31 na íntegra: siga as versões encaminhadas à SRE. Retroação de ato vencido é deliberação caso a caso do CEE-ES, não garantia do processo atrasado.</p>`;
      conteudo.querySelector('#guia-tipo').onchange = e => { guiaTipo = e.target.value; render(box); };
      conteudo.querySelector('#guia-modalidade').onchange = e => { guiaModalidade = e.target.value; render(box); };
      conteudo.querySelector('#guia-criar').onclick = () => formularioNovo(guiaTipo, guiaModalidade, () => render(box));
      ligarNormas(conteudo);
      return;
    }

    if (aberto) {
      conteudo.innerHTML = detalheHtml(aberto);
      ligarNormas(conteudo);
      conteudo.querySelector('#prot-voltar').onclick = () => { abertoId = null; render(box); };
      const atualizarProgresso = () => {
        conteudo.querySelector('#prot-progresso').innerHTML = barra(progresso(aberto));
      };
      conteudo.querySelectorAll('[data-item]').forEach(li => {
        const item = aberto.itens[+li.dataset.item];
        const check = li.querySelector('[data-campo="feito"]');
        check.onchange = async () => {
          item.feito = check.checked;
          item.data = check.checked ? Utils.hojeISO() : null;
          li.classList.toggle('prot-feito', item.feito);
          atualizarProgresso();
          try { await salvar(aberto); Utils.toast(item.feito ? 'Item marcado e salvo.' : 'Item desmarcado e salvo.'); render(box); }
          catch (e) { Utils.erro(e); }
        };
        const obs = li.querySelector('[data-campo="observacao"]');
        obs.onchange = async () => {
          item.observacao = obs.value.trim();
          try { await salvar(aberto); Utils.toast('Anotação salva.'); } catch (e) { Utils.erro(e); }
        };
      });
      conteudo.querySelector('#prot-d-edocs').onchange = async e => {
        aberto.codigo_edocs = e.target.value.trim() || null;
        try { await salvar(aberto); Utils.toast('Código do E-Docs salvo.'); } catch (err) { Utils.erro(err); }
      };
      conteudo.querySelector('#prot-d-status').onchange = async e => {
        aberto.status = e.target.value;
        try { await salvar(aberto); Utils.toast('Situação salva.'); } catch (err) { Utils.erro(err); }
      };
      conteudo.querySelector('#prot-excluir').onclick = async () => {
        if (!confirm('Excluir este checklist? Essa ação não pode ser desfeita.')) return;
        const { error } = await Db.client.from('protocolo_acompanhamentos').delete().eq('id', aberto.id);
        if (error) { Utils.erro(error); return; }
        abertoId = null;
        Utils.toast('Checklist excluído.');
        render(box);
      };
      return;
    }

    conteudo.innerHTML = acompanhamentos.length ? `
      <ul class="lista mt-2">
        ${acompanhamentos.map(a => { const p = progresso(a); return `
        <li class="item" data-id="${a.id}">
          <div class="item-corpo" data-acao="abrir" role="button" tabindex="0">
            <div class="item-titulo">${Utils.esc(a.titulo)}</div>
            <div class="item-meta">
              <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(a.escola))}</span>
              <span>${Utils.esc(TIPOS[a.tipo_processo]?.curto || a.tipo_processo)}</span>
              ${a.vencimento_data ? `<span>Vence ${Utils.fmtData(a.vencimento_data)}</span>` : ''}
              ${a.janela_protocolo ? `<span>Protocolo: ${Utils.esc(a.janela_protocolo)}</span>` : ''}
            </div>
            <div class="prot-progresso-linha">${barra(p)}</div>
          </div>
        </li>`; }).join('')}
      </ul>`
      : '<p class="small text-secondary mt-3">Nenhum checklist ainda. Crie o primeiro pelo botão “Novo checklist” — por exemplo, a renovação de credenciamento do Fioravante Caliman (vencimento em 31/12/2027, janela de abril/2027) ou a regularização do técnico vencido.</p>';
    conteudo.querySelectorAll('[data-acao="abrir"]').forEach(el => {
      const abrir = () => { abertoId = el.closest('.item').dataset.id; render(box); };
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) abrir(); });
    });
  };

  return { render, gerarItens, TIPOS, MODALIDADES, progresso };
})();
