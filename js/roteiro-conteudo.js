// Conteúdo dos roteiros de visita (Cadernos Formativos ForSuper, GENPRO/SEDU, 2024).
//
// IMPORTANTE: as respostas salvas em cada visita guardam o id do item (ex.: "pront.3").
// Por isso NÃO mude o id de itens existentes nem reordene a numeração: para
// acrescentar um item, use o próximo número livre da seção (a ordem de exibição
// é a ordem da lista). Para tirar um item, apague-o; respostas antigas são ignoradas.
const RoteiroConteudo = (() => {
  const S = (id, titulo, itens, extra = {}) => ({
    id, titulo, ...extra,
    itens: itens.map((texto, i) => ({ id: `${id}.${i + 1}`, texto }))
  });

  // ---------- Blocos reaproveitados nos roteiros da rede estadual ----------
  const B = {
    prontuarios: S('pront', 'Prontuários dos estudantes', [
      'Ficha de Matrícula do SEGES no prontuário, com telefone de contato e as 3 assinaturas (Diretor, ASE e responsável). Matrícula anterior a 2016: conferir se a ficha traz alguma especificidade da época',
      'Menor matriculado por quem não é responsável legal: há Termo de Compromisso de guarda e ele tem menos de 30 dias (se passou, levar ao gestor para ajuste de prazo)',
      'Idade mínima legal respeitada (1º ano do fundamental, EJA fundamental e EJA médio)',
      'Programa Sucesso Escolar: alunos do 6º/7º ano são mesmo público-alvo (distorção idade-série)',
      'Menor no turno noturno: "Declaração para Adolescente Trabalhador" assinada pelos responsáveis',
      'Aluno com NEE: laudo médico no prontuário e professor da educação especial na escola',
      'Atendimento domiciliar: atestados médicos, registro de entrega de atividades e faltas justificadas no SEGES',
      'Documentos pessoais: certidão/RG/passaporte, CPF (e do responsável, se menor), 2 fotos 3x4, comprovante de residência, cartão de vacinação ou declaração da unidade de saúde (até 18 anos)',
      'Histórico escolar parcial: sem rasuras, ano/série coerente com o SEGES, atos autorizativos do CEE de origem, carga horária e componentes, complementação curricular, lacunas na trajetória',
      'Declaração de escolaridade: original sem rasuras, emissão há menos de 30 dias, regime de progressão parcial, ano/série coerente',
      'Item obrigatório de matrícula não entregue: Termo de Compromisso lavrado; prazo de 30 dias monitorado; prazo legal do ajustamento pedagógico não está vencendo (evitar RVE)',
      'Termo de Uso de Imagem assinado pelo estudante e responsável'
    ]),

    ajustamento: S('ajust', 'Ajustamento pedagógico (Classificação, Reclassificação, Avanço)', [
      'Prontuário do aluno tem cópia da ata do ajustamento e a Ata Especial assinada (professores, equipe pedagógica, direção e CASF)',
      'Provas arquivadas no prontuário e, na escola, por 6 meses em local adequado',
      'Processos feitos conforme Res. CEE-ES 3.777/2014 e Portaria SEDU 168-R/2020',
      'Livro de ajustamento: termos de abertura/encerramento, escrituração completa (aluno, ano/série de origem e de destino, data, pedagogo, assinatura do Diretor) e a observação exigida sobre Ata Especial enviada à SRE',
      'Registro do ajustamento escriturado nos Diários de Classe (origem e destino, quando ocorre durante o ano)'
    ]),

    diarios: S('diario', 'Diários de Classe Digitais (SEGES)', [
      'Registro de conteúdos e metodologias de ensino e avaliação',
      'Registro da recuperação paralela (com mudança de pontuação) e da recuperação trimestral',
      'Alinhamento entre Plano de Ensino e Diário de Classe',
      'Registro de alunos promovidos por Classificação, Reclassificação ou Avanço',
      'Registro de alunos amparados por lei quanto às faltas',
      'Diários do trimestre impressos, assinados e arquivados em local que preserva a integridade',
      'Inconformidades já apresentadas aos docentes para correção'
    ]),

    ponto: S('ponto', 'Livros de Ponto (eletrônico, E-docs - Portaria SEDU 018-R/2024)', [
      'Folhas de todos os dias de trabalho do período lançadas e nomeadas corretamente, com modelos adequados',
      'Todos os profissionais relacionados assinaram',
      'Dias lançados conferem com o calendário escolar',
      'Observações e ocorrências diárias preenchidas; atestados médicos e demais documentos entranhados',
      'Termo de abertura (1º dia útil) e de encerramento (último dia útil) entranhados; processos encerrados pelo Diretor ao final do ano'
    ]),

    conselho: S('conselho', 'Atas de Conselho de Classe', [
      'Livro de Atas existe, conforme o Regimento Escolar',
      'Termo de abertura e de encerramento (livros encerrados)',
      'Escrituração descritiva, com detalhe dos alunos promovidos excepcionalmente por decisão do Conselho',
      'Sem rasuras; com data e assinatura dos participantes'
    ]),

    outrosLivros: S('livros', 'Livros e pastas da escola', [
      'Livro/pasta de ocorrências de alunos escriturado pelo Coordenador de turno, conforme o Regimento; atendimentos aos responsáveis arquivados no prontuário',
      'Atas de reunião de pais: termo de abertura/encerramento, objetivos, fatos decididos e assinaturas dos presentes',
      'Pastas de professores e do corpo técnico-pedagógico (contato, formação, documentos e diplomas); Quadros 2 e 3 do automonitoramento preenchidos'
    ]),

    higiene: S('higiene', 'Estrutura, higiene e segurança', [
      'Condições de higiene e segurança conferidas (Quadro 4, Anexo IV do automonitoramento)',
      'Secretaria escolar: acervo documental organizado, em local seguro e salubre, prontuários em ordem alfabética'
    ]),

    docsEscolares: S('docs', 'Escrituração, entrega e registro de documentos escolares (semestral)', [
      'Base legal dos Históricos, Certificados e Diplomas é a vigente à época em que o aluno cursou',
      'Pasta com todos os atos oficiais da escola publicados no DOES, atualizada; atos conferem com o carimbo da escola e estão corretos no SEGES',
      'Nenhum curso, etapa ou modalidade sem ato oficial ou com ato a renovar; Anexo 1 (atos autorizativos) preenchido',
      'Modelos conformes ao Guia de Documentos Escolares (Portaria SEDU 020-R/2023)',
      'Livro de Registro e Controle de entrega de Certificados/Diplomas/Históricos: termos, folhas rubricadas, dados do titulado, assinaturas, data de entrega'
    ]),

    calendarioOrg: S('calorg', 'Calendário e Organização Curricular (início do ano e do semestre na EJA)', [
      'Calendário Escolar do ano aprovado pelo Supervisor Referência e assinado no E-docs; calendários de anos anteriores impressos e arquivados',
      'Organizações Curriculares de todas as etapas e modalidades conforme Portaria SEDU 279-R/2021 e atualizações, lançadas corretamente no SEGES; as de anos anteriores arquivadas',
      'Cursos técnicos: pasta de cada curso com resoluções de autorização/renovação e pareceres',
      'CEEJA (quando houver): documentação conferida'
    ]),

    anuais: S('anual', 'Itens anuais', [
      'Atas de Resultados Finais e Lista de Alunos Concluintes: base legal vigente e prazos da Portaria SEDU 163-R/2018 (envio à SRE até 30/04)',
      'Regimento Escolar elaborado com participação da comunidade e coerente com o PPP e as normas da rede',
      'PPP com todos os elementos (identificação, contexto, gestão, educação inclusiva, proposta pedagógica, plano de ação, autoavaliação)',
      'PAI: relatório do ano vigente, instrumentos aplicados e tabulados, resultados divulgados e ações de melhoria registradas',
      'PDI (somente educação profissional/superior): elementos exigidos presentes'
    ])
  };

  const finalizarRelatorio = S('relat', 'Relatório anual de regulação (fim do ano)', [
    'Relatório reúne os registros de regulação das Atas das VTs e visitas complementares',
    'Assinado pelo Supervisor, equipe gestora (Diretor, CASF e CP), Assessor Pedagógico e Superintendente',
    'Arquivado no drive da SRE e da escola e enviado à GENPRO pelo link da CI do fim do ano'
  ]);

  const ROTEIROS = {
    est_planejamento: {
      nome: 'Rede estadual · Planejamento (VT-3)',
      curto: 'Estadual · Planejamento',
      grupo: 'Rede estadual',
      quando: 'Início do ano, na VT-3 da etapa de Planejamento.',
      fonte: 'Caderno 3, bloco B (itens 3 e 4)',
      secoes: [
        S('est-pl-antes', 'Antes da visita', [
          'Analisar o instrumento de automonitoramento preenchido pela escola',
          'Extrair do SEGES o Mapa de Classe Anual e o Quadro Totalizador (nº de alunos por sala conforme Res. CEE-ES 3.777/2014)',
          'Ter em mãos o instrumento de monitoramento do Supervisor (I.M.R.) para preencher'
        ]),
        S('est-pl-foco', 'Orientações desta visita', [
          'Orientar a equipe gestora sobre a atualização do PPP',
          'Orientar a produção das Atas de Resultados Finais e das Listas de Alunos Concluintes',
          'Verificar a escrituração dos Livros de Ponto (registro eletrônico no E-docs)',
          'Registrar os encaminhamentos de cada situação apresentada, orientando a equipe sobre o automonitoramento'
        ]),
        B.prontuarios, B.ajustamento, B.ponto, B.calendarioOrg, B.anuais,
        S('est-pl-depois', 'Depois da visita', [
          'Preencher o instrumento de monitoramento sobre aspectos de regulação das escolas estaduais',
          'Anexar o instrumento à Ata da VT-3 no Sigae'
        ])
      ]
    },

    est_execucao: {
      nome: 'Rede estadual · Execução (VT-2 e VT-1)',
      curto: 'Estadual · Execução',
      grupo: 'Rede estadual',
      quando: 'Em cada trimestre letivo, nas VT-2 e VT-1 da etapa de Execução.',
      fonte: 'Caderno 3, bloco B (itens 3 e 4)',
      secoes: [
        S('est-ex-antes', 'Antes da visita', [
          'Analisar novamente o instrumento de automonitoramento da escola',
          'Rever os encaminhamentos da visita anterior e o que ficou pendente'
        ]),
        S('est-ex-foco', 'Orientações desta visita', [
          'Verificar os documentos dos estudantes',
          'Orientar sobre ajustamento pedagógico e regularização de vida escolar',
          'Buscar informações sobre a produção das Listas de Alunos Concluintes e das Atas de Resultados Finais',
          'Verificar o ponto eletrônico da escola'
        ]),
        B.prontuarios, B.ajustamento, B.diarios, B.ponto, B.conselho, B.outrosLivros, B.higiene,
        { ...B.docsEscolares, titulo: 'Se for início de semestre: documentos escolares' },
        { ...B.calendarioOrg, titulo: 'Se for início de semestre (EJA): calendário e organização curricular' },
        S('est-ex-depois', 'Depois da visita', [
          'Orientações necessárias dadas e registradas',
          'Preencher o instrumento de monitoramento e anexá-lo à Ata de Reunião no Sigae',
          'Transformar as pendências em tarefas com prazo (botão abaixo)'
        ])
      ]
    },

    est_correcao: {
      nome: 'Rede estadual · Correção de Rotas',
      curto: 'Estadual · Correção de Rotas',
      grupo: 'Rede estadual',
      quando: 'Ao longo do 2º e 3º trimestres.',
      fonte: 'Caderno 3, bloco B (item 3)',
      secoes: [
        S('est-cr-foco', 'Nesta visita', [
          'Orientar a equipe gestora quanto à finalização da atualização do PPP',
          'Verificar o ponto eletrônico da escola',
          'Conferir se as pendências das visitas anteriores foram resolvidas'
        ]),
        B.ponto,
        S('est-cr-depois', 'Depois da visita', [
          'Preencher o instrumento de monitoramento e anexá-lo à Ata no Sigae'
        ]),
        finalizarRelatorio
      ]
    }
  };

  const itensDe = r => r.secoes.flatMap(s => s.itens.map(i => ({ ...i, secao: s.titulo })));

  return { ROTEIROS, itensDe };
})();
