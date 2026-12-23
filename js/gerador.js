// Gerador de documentos dentro do supervisao: os mesmos 13 tipos, campos,
// validações e autopreenchimentos do gerador avulso (supervisaodownload),
// que continua no ar para os colegas. O documento é produzido pela mesma
// Cloud Function, com o mesmo e-mail de geração usado no avulso (é ele que
// tem acesso aos modelos e à pasta do Drive), e cada sucesso é registrado
// no histórico Biblioteca › Gerados (documentos_gerados, status
// "aguardando" para o vigia do E-Docs), sem duplicar o histórico.
// Nome do supervisor e escolas vêm do perfil do supervisao.
const Gerador = (() => {
  const EMAIL_GERACAO = 'eder.ramos@educador.edu.es.gov.br';
  const URL_GERACAO = 'https://southamerica-east1-sistema-documentos-sreac.cloudfunctions.net/supervisaoSp';
  const CAMPOS_COMUNS = ['Nome da Escola', 'Escola de Interesse', 'Nome do Supervisor', 'Data'];
  const CAMPOS_ESCOLA = ['Nome da Escola', 'Escola de Interesse'];

  const ESCOLAS = [
    {"nome": "CEEFMTI AFONSO CLÁUDIO", "municipio": "Afonso Cláudio", "diretor": "Allan Dyoni Dehete Many"},
    {"nome": "CEEFMTI ELISA PAIVA", "municipio": "Conceição do Castelo", "diretor": "Rosangela Vargas Davel Pinto"},
    {"nome": "EEEFM DOMINGOS PERIM", "municipio": "Venda Nova do Imigrante", "diretor": "Maristela Broedel"},
    {"nome": "EEEFM ALTO RIO POSSMOSER", "municipio": "Santa Maria de Jetibá", "diretor": "Adriana da Conceição Tesch"},
    {"nome": "EEEFM ÁLVARO CASTELO", "municipio": "Brejetuba", "diretor": "Rose Fabrícia Moretto"},
    {"nome": "EEEFM ELVIRA BARROS", "municipio": "Afonso Cláudio", "diretor": "Andrea Gomes Klug"},
    {"nome": "EEEFM FAZENDA CAMPORÊS", "municipio": "Brejetuba", "diretor": "Emerson Ungarato"},
    {"nome": "EEEFM FAZENDA EMÍLIO SCHROEDER", "municipio": "Santa Maria de Jetibá", "diretor": "Jorge Schneider"},
    {"nome": "EEEFM FIORAVANTE CALIMAN", "municipio": "Venda Nova do Imigrante", "diretor": "Celina Januário Moreira"},
    {"nome": "EEEFM FREDERICO BOLDT", "municipio": "Santa Maria de Jetibá", "diretor": "David Felberg"},
    {"nome": "EEEFM GISELA SALLOKER FAYET", "municipio": "Domingos Martins", "diretor": "Maxwel Augusto Neves"},
    {"nome": "EEEFM GRAÇA ARANHA", "municipio": "Santa Maria de Jetibá", "diretor": "Camilo Pauli Dominicini"},
    {"nome": "EEEFM JOAQUIM CAETANO DE PAIVA", "municipio": "Laranja da Terra", "diretor": "Miriam Klitzke Seibel"},
    {"nome": "EEEFM JOSE CUPERTINO", "municipio": "Afonso Cláudio", "diretor": "Nilzeti Silva da Cruz Coutinho"},
    {"nome": "EEEFM JOSE GIESTAS", "municipio": "Afonso Cláudio", "diretor": "Gederson Vargas Dazilio"},
    {"nome": "EEEFM JOSÉ ROBERTO CHRISTO", "municipio": "Afonso Cláudio", "diretor": "Andressa Silva Dias"},
    {"nome": "EEEFM LEOGILDO SEVERIANO DE SOUZA", "municipio": "Brejetuba", "diretor": "Adalberto Carlos Araújo Chaves"},
    {"nome": "EEEFM LUIZ JOUFFROY", "municipio": "Laranja da Terra", "diretor": "Nilza Abel Gumz"},
    {"nome": "EEEFM MARIA DE ABREU ALVIM", "municipio": "Afonso Cláudio", "diretor": "Maria das Graças Fabio Costa"},
    {"nome": "EE MÁRIO BERGAMIN", "municipio": "Venda Nova do Imigrante", "diretor": "CELINA JANUÁRIO MOREIRA"},
    {"nome": "EEEFM MARLENE BRANDÃO", "municipio": "Brejetuba", "diretor": "Paulynne Ayres Tatagiba Gonçalves"},
    {"nome": "EEEFM PEDRA AZUL", "municipio": "Domingos Martins", "diretor": "Elizabeth Drumond Ambrósio Filgueiras"},
    {"nome": "EEEFM PONTO DO ALTO", "municipio": "Domingos Martins", "diretor": "Marcelo Ribett"},
    {"nome": "EEEFM PROFª ALDY SOARES MERÇON VARGAS", "municipio": "Conceição do Castelo", "diretor": "Israel Augusto Moreira Borges"},
    {"nome": "EEEFM PROF HERMANN BERGER", "municipio": "Santa Maria de Jetibá", "diretor": "Eliane Raasch Bicalho"},
    {"nome": "EEEFM SÃO JORGE", "municipio": "Brejetuba", "diretor": "Jormi Maria da Silva"},
    {"nome": "EEEFM SÃO LUÍS", "municipio": "Santa Maria de Jetibá", "diretor": "Valdirene Mageski Cordeiro Magri"},
    {"nome": "EEEFM TEOFILO PAULINO", "municipio": "Domingos Martins", "diretor": "Delfina Schneider Stein"},
    {"nome": "EEEM FRANCISCO GUILHERME", "municipio": "Santa Maria de Jetibá", "diretor": "Jonatas André Drescher"},
    {"nome": "EE IVANA CASAGRANDE SCABELO", "municipio": "Venda Nova do Imigrante", "diretor": "Sirlene Maria Ferreira Augusto Mazzocco"},
    {"nome": "EE SEVERINO PASTE", "municipio": "Venda Nova do Imigrante", "diretor": "Maristela Broedel"},
    {"nome": "EEEM MATA FRIA", "municipio": "Afonso Cláudio", "diretor": "Jonatas André Drescher"},
    {"nome": "EEEM SOBREIRO", "municipio": "Laranja da Terra", "diretor": "Jonatas André Drescher"}
  ];
  const OPCOES = {"Motivo da contratação": ["lista esgotada"], "Oferta": ["Regular", "EJA/Neeja", "Técnico"], "Série": ["1º ano", "2º ano", "3º ano", "4º ano", "5º ano", "6º ano", "7º ano", "8º ano", "9º ano", "1ª série", "2ª série", "3ª série"], "Etapa de Ensino": ["Ensino Fundamental - Anos Iniciais", "Ensino Fundamental - Anos Finais", "Ensino Médio", "Ensino Fundamental - Anos Iniciais e Anos Finais", "Ensino Fundamental e Ensino Médio", "Todas as Etapas de Ensino"], "Turno": ["Matutino", "Vespertino", "Noturno", "Integral"], "Área do Conhecimento": ["Linguagens e Códigos", "Ciências da Natureza e Matemática", "Ciências Humanas"]};
  const ETAPA_SUBTOPICOS = {"Planejamento I": ["Diagnóstico e identificação de desafios", "Aprimoramento do Plano de Ação", "Aspectos da Regulação Escolar"], "Execução I": ["Análise da execução do Plano de Ação", "Aspectos da Regulação Escolar", "Reflexão sobre a incidência das ações", "Específica para as Escolas em Tempo Integral", "Exclusiva para as Escolas Prioritárias"], "SMAR I": ["Análise dos resultados"], "Correção de Rotas I": ["Revisão do Plano de Ação"], "Execução II": ["Aspectos da Regulação Escolar", "Reflexão sobre a incidência das ações", "Específica para as Escolas em Tempo Integral", "Exclusiva para as Escolas Prioritárias"], "SMAR II": ["Análise dos resultados"], "Correção de Rotas II": ["Revisão do Plano de Ação"], "Execução III": ["Aspectos da regulação escolar", "Reflexão da incidência das ações", "Balanço da Execução do Plano de Ação", "Exclusiva para as Escolas Prioritárias"]};
  const SERIE_ETAPA = {"1º ano": "Ensino Fundamental - Anos Iniciais", "2º ano": "Ensino Fundamental - Anos Iniciais", "3º ano": "Ensino Fundamental - Anos Iniciais", "4º ano": "Ensino Fundamental - Anos Iniciais", "5º ano": "Ensino Fundamental - Anos Iniciais", "6º ano": "Ensino Fundamental - Anos Finais", "7º ano": "Ensino Fundamental - Anos Finais", "8º ano": "Ensino Fundamental - Anos Finais", "9º ano": "Ensino Fundamental - Anos Finais", "1ª série": "Ensino Médio", "2ª série": "Ensino Médio", "3ª série": "Ensino Médio"};
  const TIPOS = [
    {"id": "cuidador", "rotulo": "Cuidador", "icone": "bi-person-heart", "descricao": "Parecer para processo de contratação de profissional de apoio escolar.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola", "auto": {"campo": "Nome do Município", "fonte": "school", "propriedade": "city"}},
      {"nome": "Nome do Município", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Número do Ofício", "tipo": "text", "obrigatorio": true, "placeholder": "Ex.: 013"},
      {"nome": "Nome do(a) Aluno(a)", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome completo do aluno"},
      {"nome": "Série", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a série", "auto": {"campo": "Etapa de Ensino", "fonte": "serie", "propriedade": "etapa"}},
      {"nome": "Etapa de Ensino", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true},
      {"nome": "Diagnóstico", "tipo": "textarea", "obrigatorio": true, "placeholder": "Descreva o diagnóstico do aluno"},
      {"nome": "CID", "tipo": "text", "obrigatorio": true, "placeholder": "Ex: F84.0"}
    ]},
    {"id": "justificativa", "rotulo": "Justificativa", "icone": "bi-file-earmark-check", "descricao": "Parecer para contratação de professores que se enquadram nos editais de processo seletivo.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Função", "tipo": "text", "obrigatorio": true, "placeholder": "Ex: Professor de Matemática"},
      {"nome": "Nome indicado", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome do indicado"},
      {"nome": "Número Funcional", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o número funcional"},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true}
    ]},
    {"id": "parecer", "rotulo": "Parecer", "icone": "bi-file-earmark-text", "descricao": "Parecer para contratação de professores que não se enquadram nos editais de processo seletivo.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola", "auto": {"campo": "Nome do Município", "fonte": "school", "propriedade": "city"}},
      {"nome": "Nome do Município", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true},
      {"nome": "Nome do Diretor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "school", "propriedade": "director"}},
      {"nome": "Função", "tipo": "text", "obrigatorio": true, "placeholder": "Ex.: Professor de História"},
      {"nome": "Motivo da contratação", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione o motivo"},
      {"nome": "Oferta", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a oferta"},
      {"nome": "Nome indicado", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome do indicado"},
      {"nome": "Componente Curricular", "tipo": "text", "obrigatorio": true, "placeholder": "Ex: Matemática"},
      {"nome": "Formação", "tipo": "text", "obrigatorio": true, "placeholder": "Ex.: Licenciatura em Língua Portuguesa"},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}}
    ]},
    {"id": "regularizacao_aee", "rotulo": "Regularização AEE", "icone": "bi-universal-access", "descricao": "Parecer para processo de regularização de atendimento educacional especializado.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola", "auto": {"campo": "Nome do Município", "fonte": "school", "propriedade": "city"}},
      {"nome": "Nome do Município", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Número do Ofício", "tipo": "text", "obrigatorio": true, "placeholder": "Ex.: 027"},
      {"nome": "Data do Ofício", "tipo": "date", "obrigatorio": true, "placeholder": "Data do ofício original"},
      {"nome": "Nome do(a) Aluno(a)", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome completo do aluno"},
      {"nome": "Série", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a série", "auto": {"campo": "Etapa de Ensino", "fonte": "serie", "propriedade": "etapa"}},
      {"nome": "Etapa de Ensino", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true},
      {"nome": "Diagnóstico", "tipo": "textarea", "obrigatorio": true, "placeholder": "Descreva o diagnóstico do aluno"},
      {"nome": "CID", "tipo": "text", "obrigatorio": true, "placeholder": "Ex: F84.0"}
    ]},
    {"id": "viagem_pedagogica", "rotulo": "Viagem Pedagógica", "icone": "bi-bus-front", "descricao": "Parecer pedagógico para viagens escolares.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Nome do Projeto", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome do projeto"},
      {"nome": "Local de Visitação", "tipo": "text", "obrigatorio": true, "placeholder": "Ex.: Ruínas da Igreja de São José de Queimado"}
    ]},
    {"id": "manifestacao", "rotulo": "Manifestação", "icone": "bi-chat-left-text", "descricao": "Resposta às ouvidorias/manifestações.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Relato", "tipo": "textarea", "obrigatorio": true, "placeholder": "Descreva detalhadamente a manifestação", "linhas": 6},
      {"nome": "Número da Manifestação", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o número da manifestação"}
    ]},
    {"id": "eletivas", "rotulo": "Eletivas", "icone": "bi-book", "descricao": "Parecer para aprovação de Eletivas.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Nome das Eletivas", "tipo": "textarea", "obrigatorio": true, "placeholder": "Liste as eletivas oferecidas", "linhas": 4},
      {"nome": "Número Edocs", "tipo": "text", "obrigatorio": true, "placeholder": "Ex.: 2025-00XXX0"}
    ]},
    {"id": "projeto", "rotulo": "Projeto", "icone": "bi-diagram-3", "descricao": "Parecer pedagógico relacionado aos projetos escolares.", "campos": [
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Nome do Projeto", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome do projeto"}
    ]},
    {"id": "localizacao_provisoria", "rotulo": "Localização Provisória", "icone": "bi-geo-alt", "descricao": "Parecer pedagógico a respeito de localização provisória de professores.", "campos": [
      {"nome": "Escola de Interesse", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola de interesse", "auto": {"campo": "Município da Escola de Interesse", "fonte": "school", "propriedade": "city"}},
      {"nome": "Município da Escola de Interesse", "tipo": "text", "obrigatorio": true, "placeholder": "Cidade preenchida automaticamente", "somenteLeitura": true},
      {"nome": "Nome do Professor", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome completo do professor"},
      {"nome": "Número Funcional", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o número funcional do professor"},
      {"nome": "Nome da Escola", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome da escola atual do professor"},
      {"nome": "Nome do Município", "tipo": "text", "obrigatorio": true, "placeholder": "Digite a cidade da escola atual"},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "placeholder": "Data do documento", "padraoHoje": true},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}}
    ]},
    {"id": "atividade_pesquisa", "rotulo": "Atividade de Pesquisa", "icone": "bi-search", "descricao": "Parecer Pedagógico para atividade de pesquisa.", "campos": [
      {"nome": "Nome do Projeto", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome do projeto"},
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola", "auto": {"campo": "Nome do Município", "fonte": "school", "propriedade": "city"}},
      {"nome": "Nome do Município", "tipo": "text", "obrigatorio": false, "placeholder": "Cidade preenchida automaticamente", "somenteLeitura": true},
      {"nome": "Etapa de Ensino", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a etapa de ensino"},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "placeholder": "Data do documento", "padraoHoje": true},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}}
    ]},
    {"id": "pca", "rotulo": "PCA", "icone": "bi-person-workspace", "descricao": "Parecer pedagógico para atribuição de cargo de PCA.", "campos": [
      {"nome": "Nome do Professor", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome completo do professor"},
      {"nome": "Número Funcional", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o número funcional"},
      {"nome": "Área do Conhecimento", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a área do conhecimento"},
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "placeholder": "Data do documento", "padraoHoje": true},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}}
    ]},
    {"id": "coordenacao_escolar", "rotulo": "Coordenação Escolar", "icone": "bi-person-badge", "descricao": "Parecer pedagógico para atribuição de cargo de Coordenador Escolar.", "campos": [
      {"nome": "Número Edocs", "tipo": "text", "obrigatorio": true, "placeholder": "Ex.: 2026-NQ15FP"},
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Nome do Professor", "tipo": "text", "obrigatorio": true, "placeholder": "Digite o nome completo do(a) servidor(a)"},
      {"nome": "Turno", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione o turno"},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}}
    ]},
    {"id": "ata_circuito_gestao", "rotulo": "Ata de Reunião do Circuito de Gestão", "icone": "bi-people", "descricao": "Ata das reuniões do Circuito de Gestão realizadas na escola.", "campos": [
      {"nome": "Etapa do Circuito", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a etapa", "opcoes": ["Planejamento I", "Execução I", "SMAR I", "Correção de Rotas I", "Execução II", "SMAR II", "Correção de Rotas II", "Execução III"]},
      {"nome": "Subtópico", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione primeiro a etapa", "dependeDe": "Etapa do Circuito"},
      {"nome": "Data", "tipo": "date", "obrigatorio": true, "padraoHoje": true},
      {"nome": "Nome do Supervisor", "tipo": "text", "obrigatorio": true, "placeholder": "Preenchido automaticamente", "somenteLeitura": true, "auto": {"fonte": "config", "propriedade": "supervisorName"}},
      {"nome": "Nome da Escola", "tipo": "dropdown", "obrigatorio": true, "placeholder": "Selecione a escola"},
      {"nome": "Nome do Participante", "tipo": "text", "obrigatorio": true, "placeholder": "Ex: João Silva - Diretor"},
      {"nome": "Assunto", "tipo": "textarea", "obrigatorio": true, "placeholder": "Descreva os assuntos discutidos na reunião", "linhas": 6}
    ]}
  ];

  const esc = t => Utils.esc(t);
  const dobrar = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  const tipoPorId = id => TIPOS.find(t => t.id === id);
  const escolaPorNome = nome => ESCOLAS.find(e => e.nome === nome) || null;
  // Nome da escola no supervisao ("EEEFM Pedra Azul") -> nome do catálogo
  // do gerador ("EEEFM PEDRA AZUL"), que é o que vai escrito no documento.
  const nomeCatalogo = nome => ESCOLAS.find(e => dobrar(e.nome) === dobrar(nome))?.nome || null;

  // ---------- Perfil (nome e minhas escolas) ----------
  let perfilCache = null; // { userId, nome, escolas: [nomes do catálogo] }
  const carregarPerfil = async () => {
    let userId = null;
    try {
      const { data } = await Db.client.auth.getUser();
      userId = data?.user?.id || null;
    } catch (_) { /* sem sessão legível: segue sem pré-preenchimento */ }
    if (perfilCache && perfilCache.userId === userId) return perfilCache;
    const perfil = { userId, nome: '', escolas: [] };
    if (userId) {
      try {
        const [{ data: p }, { data: se }] = await Promise.all([
          Db.client.from('perfis').select('nome').eq('user_id', userId).maybeSingle(),
          Db.client.from('supervisor_escolas').select('escola_id').eq('user_id', userId)
        ]);
        perfil.nome = p?.nome || '';
        if (se?.length) {
          const { data: es } = await Db.client.from('escolas').select('nome').in('id', se.map(r => r.escola_id));
          perfil.escolas = (es || []).map(e => nomeCatalogo(e.nome)).filter(Boolean);
        }
      } catch (e) { console.warn('Gerador: não foi possível carregar o perfil.', e); }
    }
    perfilCache = perfil;
    return perfil;
  };
  const perfilAtual = () => perfilCache || { nome: '', escolas: [] };

  // ---------- Lógica pura (espelha o gerador avulso) ----------
  const opcoesDoCampo = (campo, dados) => {
    if (campo.nome === 'Subtópico') return ETAPA_SUBTOPICOS[(dados || {})['Etapa do Circuito']] || [];
    if (Array.isArray(campo.opcoes)) return campo.opcoes.slice();
    if (CAMPOS_ESCOLA.includes(campo.nome)) return ESCOLAS.map(e => e.nome);
    return (OPCOES[campo.nome] || []).slice();
  };

  // Município/diretor a partir da escola, etapa a partir da série,
  // supervisor do perfil e subtópico único da etapa do Circuito.
  const aplicarAuto = (campos, dados) => {
    const nomes = campos.map(c => c.nome);
    campos.forEach(campo => {
      const a = campo.auto;
      if (!a) return;
      if (a.fonte === 'config' && a.propriedade === 'supervisorName') {
        if (perfilAtual().nome) dados[campo.nome] = perfilAtual().nome;
      } else if (a.fonte === 'school' && a.campo && nomes.includes(a.campo)) {
        const escola = escolaPorNome(dados[campo.nome]);
        dados[a.campo] = escola ? (escola[a.propriedade === 'city' ? 'municipio' : 'diretor'] || '') : '';
      } else if (a.fonte === 'serie' && a.campo && nomes.includes(a.campo)) {
        dados[a.campo] = SERIE_ETAPA[dados[campo.nome]] || '';
      }
    });
    if (nomes.includes('Nome do Diretor') && nomes.includes('Nome da Escola')) {
      dados['Nome do Diretor'] = escolaPorNome(dados['Nome da Escola'])?.diretor || '';
    }
    if (nomes.includes('Subtópico') && nomes.includes('Etapa do Circuito')) {
      const opcoes = opcoesDoCampo({ nome: 'Subtópico' }, dados);
      if (opcoes.length === 1) dados['Subtópico'] = opcoes[0];
      else if (!opcoes.includes(dados['Subtópico'])) dados['Subtópico'] = '';
    }
    return dados;
  };

  const dadosIniciais = (campos, comuns = {}) => {
    const dados = {};
    campos.forEach(campo => {
      dados[campo.nome] = campo.padraoHoje ? Utils.hojeISO() : '';
    });
    Object.keys(comuns).forEach(nome => {
      if (nome in dados && comuns[nome]) dados[nome] = comuns[nome];
    });
    // Com uma única escola no perfil, ela já vem selecionada.
    const minhas = perfilAtual().escolas;
    if (minhas.length === 1) {
      CAMPOS_ESCOLA.forEach(nome => {
        const campo = campos.find(c => c.nome === nome);
        if (campo && campo.tipo === 'dropdown' && !dados[nome]) dados[nome] = minhas[0];
      });
    }
    return aplicarAuto(campos, dados);
  };

  const faltando = (campos, dados) =>
    campos.filter(c => c.obrigatorio && !String(dados[c.nome] || '').trim()).map(c => c.nome);

  // ---------- Motor de geração (mesma Cloud Function do avulso) ----------
  const gerarDocumento = async (tipoId, formData) => {
    const resp = await fetch(URL_GERACAO, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documentType: tipoId, formData, userEmail: EMAIL_GERACAO })
    });
    let json = null;
    try { json = await resp.json(); } catch (_) { /* resposta sem JSON */ }
    if (!resp.ok) throw new Error(json?.error || `Erro HTTP: ${resp.status} ao gerar o documento.`);
    if (json?.success === false) throw new Error(json.error || 'Erro ao gerar o documento.');
    const d = json?.data ?? json ?? {};
    if (d.success === false) throw new Error(d.error || 'Erro ao gerar o documento.');
    return {
      success: true,
      filename: d.filename || `${tipoPorId(tipoId)?.rotulo || 'Documento'}_${Date.now()}.pdf`,
      url: d.pdfUrl || d.url || '',
      previewUrl: d.previewUrl || '',
      editableUrl: d.editableUrl || '',
      documentId: d.documentId || ''
    };
  };

  // ---------- Histórico (Biblioteca › Gerados) ----------
  const textoOuNull = v => (String(v ?? '').trim() || null);
  const montarPayloadHistorico = (tipoId, formData, resultado) => {
    const dados = { ...(formData || {}) };
    const dataDoc = /^\d{4}-\d{2}-\d{2}$/.test(String(dados.Data || '').trim())
      ? String(dados.Data).trim() : Utils.hojeISO();
    return {
      tipo: tipoId,
      escola_nome: textoOuNull(dados['Nome da Escola'] || dados['Escola de Interesse']),
      supervisor: textoOuNull(dados['Nome do Supervisor'] || perfilAtual().nome),
      email: EMAIL_GERACAO,
      data_documento: dataDoc,
      dados,
      nome_arquivo: textoOuNull(resultado?.filename),
      pdf_url: textoOuNull(resultado?.url),
      editavel_url: textoOuNull(resultado?.editableUrl),
      status_edocs: 'aguardando'
    };
  };

  // Falha no histórico nunca invalida o documento gerado.
  const registrarHistorico = async (tipoId, formData, resultado) => {
    const payload = montarPayloadHistorico(tipoId, formData, resultado);
    try {
      const { error } = await Db.client.from('documentos_gerados').insert(payload);
      if (!error) return { ok: true };
      // Reserva: o mesmo caminho do gerador avulso (insert anon restrito).
      const resp = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/documentos_gerados`, {
        method: 'POST',
        headers: {
          apikey: CONFIG.SUPABASE_KEY,
          Authorization: `Bearer ${CONFIG.SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify(payload)
      });
      if (resp.ok) return { ok: true };
      console.warn('Gerador: histórico não registrado.', error);
      return { ok: false, erro: error };
    } catch (e) {
      console.warn('Gerador: histórico não registrado.', e);
      return { ok: false, erro: e };
    }
  };

  const gerarERegistrar = async (tipoId, formData) => {
    const resultado = await gerarDocumento(tipoId, formData);
    const historico = await registrarHistorico(tipoId, formData, resultado);
    return { resultado, historicoOk: historico.ok };
  };

  // Um por vez, pulando os já gerados (igual ao lote do avulso).
  const gerarSequencial = async (itens, gerarFn, aoMudar) => {
    for (const item of itens) {
      if (item.status === 'ok') continue;
      item.status = 'gerando';
      item.erro = '';
      aoMudar?.(item);
      try {
        await gerarFn(item);
        item.status = 'ok';
      } catch (e) {
        item.status = 'erro';
        item.erro = e?.message || 'Erro ao gerar documento.';
      }
      aoMudar?.(item);
    }
    return itens;
  };

  // ---------- Tela ----------
  let view = null;
  let tipoAtual = null;
  let modo = 'individual';
  let linhas = [];
  let proximoId = 1;
  let gerando = false;
  let semeadoDoIndividual = false;
  let resultadoIndividual = null;
  let dadosInd = null;

  const campoEl = (raiz, nome) =>
    [...raiz.querySelectorAll('[data-campo]')].find(el => el.dataset.campo === nome) || null;

  const opcoesEscolaHtml = valor => {
    const minhas = perfilAtual().escolas;
    const opt = nome => `<option value="${esc(nome)}" ${nome === valor ? 'selected' : ''}>${esc(nome)}</option>`;
    if (!minhas.length) return ESCOLAS.map(e => opt(e.nome)).join('');
    const outras = ESCOLAS.map(e => e.nome).filter(n => !minhas.includes(n));
    return `<optgroup label="Minhas escolas">${minhas.map(opt).join('')}</optgroup>` +
      `<optgroup label="Todas as escolas">${outras.map(opt).join('')}</optgroup>`;
  };

  const campoHtml = (campo, valor, dados, extra = '') => {
    const id = `ger-${extra}${campo.nome.replace(/\s+/g, '-').toLowerCase()}`;
    const supervisorDoPerfil = campo.auto?.fonte === 'config' && perfilAtual().nome;
    const somenteLeitura = campo.somenteLeitura && (campo.auto?.fonte !== 'config' || supervisorDoPerfil);
    const placeholder = campo.auto?.fonte === 'config' && !supervisorDoPerfil
      ? 'Digite o nome do supervisor' : (campo.placeholder || '');
    let controle;
    if (campo.tipo === 'dropdown') {
      const opcoes = CAMPOS_ESCOLA.includes(campo.nome)
        ? opcoesEscolaHtml(valor)
        : opcoesDoCampo(campo, dados).map(o =>
            `<option value="${esc(o)}" ${o === valor ? 'selected' : ''}>${esc(o)}</option>`).join('');
      controle = `<select id="${id}" class="form-select" data-campo="${esc(campo.nome)}" ${campo.obrigatorio ? 'required' : ''} ${gerando ? 'disabled' : ''}>
        <option value="">${esc(placeholder || `Selecione ${campo.nome}`)}</option>${opcoes}</select>`;
    } else if (campo.tipo === 'textarea') {
      controle = `<textarea id="${id}" class="form-control" data-campo="${esc(campo.nome)}" rows="${campo.linhas || 4}"
        placeholder="${esc(placeholder)}" ${campo.obrigatorio ? 'required' : ''} ${somenteLeitura ? 'readonly' : ''} ${gerando ? 'disabled' : ''}>${esc(valor)}</textarea>`;
    } else {
      controle = `<input id="${id}" type="${campo.tipo === 'date' ? 'date' : 'text'}" class="form-control" data-campo="${esc(campo.nome)}"
        value="${esc(valor)}" placeholder="${esc(placeholder)}" ${campo.obrigatorio ? 'required' : ''} ${somenteLeitura ? 'readonly' : ''} ${gerando ? 'disabled' : ''}>`;
    }
    const oculto = campo.dependeDe && !opcoesDoCampo(campo, dados).length;
    return `<div class="ger-campo" data-grupo="${esc(campo.nome)}" ${oculto ? 'hidden' : ''}>
      <label class="form-label" for="${id}">${esc(campo.nome)}${campo.obrigatorio ? ' <span class="text-danger" aria-hidden="true">*</span>' : ''}</label>
      ${controle}</div>`;
  };

  // Reflete os autopreenchimentos nos demais campos sem perder o foco.
  const refletirAuto = (raiz, campos, dados, origem) => {
    campos.forEach(campo => {
      const el = campoEl(raiz, campo.nome);
      if (!el || el === origem) return;
      if (campo.nome === 'Subtópico' && el.tagName === 'SELECT') {
        const atual = dados[campo.nome] || '';
        el.innerHTML = '<option value="">Selecione o subtópico</option>' +
          opcoesDoCampo(campo, dados).map(o =>
            `<option value="${esc(o)}" ${o === atual ? 'selected' : ''}>${esc(o)}</option>`).join('');
        el.value = atual;
        const grupo = el.closest('[data-grupo]');
        if (grupo) grupo.hidden = !opcoesDoCampo(campo, dados).length;
      } else if (el.value !== (dados[campo.nome] || '')) {
        el.value = dados[campo.nome] || '';
      }
    });
  };

  const coletar = (raiz, campos) => {
    const dados = {};
    campos.forEach(campo => { dados[campo.nome] = campoEl(raiz, campo.nome)?.value.trim() || ''; });
    return aplicarAuto(campos, dados);
  };

  const marcarFaltando = (raiz, nomes) => {
    raiz.querySelectorAll('[data-campo]').forEach(el => el.classList.remove('is-invalid'));
    nomes.forEach(nome => campoEl(raiz, nome)?.classList.add('is-invalid'));
    if (nomes.length) campoEl(raiz, nomes[0])?.focus();
  };

  const previewDe = resultado => {
    if (resultado.previewUrl) return resultado.previewUrl;
    const m = String(resultado.url || '').match(/[-\w]{25,}/);
    return m && String(resultado.url).includes('drive.google.com')
      ? `https://drive.google.com/file/d/${m[0]}/preview` : '';
  };

  const linksResultado = (resultado, historicoOk) => `
    <div class="ger-resultado" role="status">
      <p class="mb-1"><i class="bi bi-check-circle text-success"></i> <strong>Documento gerado:</strong> ${esc(resultado.filename)}</p>
      <p class="small text-secondary mb-2">${historicoOk
        ? 'Registrado no histórico (Biblioteca › Gerados), aguardando localização no E-Docs.'
        : 'Não foi possível registrar no histórico; o documento acima está válido.'}</p>
      <div class="ger-acoes">
        ${resultado.url ? `<a class="btn btn-primary" href="${esc(resultado.url)}" target="_blank" rel="noopener noreferrer"><i class="bi bi-file-earmark-pdf"></i> Baixar PDF</a>` : ''}
        ${resultado.editableUrl ? `<a class="btn btn-light" href="${esc(resultado.editableUrl)}" target="_blank" rel="noopener noreferrer"><i class="bi bi-file-earmark-text"></i> Editar no Google Docs</a>` : ''}
        <button type="button" class="btn btn-light" data-acao="historico"><i class="bi bi-clock-history"></i> Ver no histórico</button>
      </div>
      ${previewDe(resultado) ? `<iframe class="ger-preview" title="Pré-visualização do documento" loading="lazy" src="${esc(previewDe(resultado))}"></iframe>
      <p class="small text-secondary mt-2 mb-0">Se editar o documento, baixe o PDF atualizado direto pelo Google Docs (Arquivo &gt; Fazer download &gt; PDF).</p>` : ''}
    </div>`;

  const ligarHistorico = raiz => {
    raiz.querySelector('[data-acao="historico"]')?.addEventListener('click', () => Biblioteca.abrir('gerados'));
  };

  // ----- Lista de tipos -----
  const telaTipos = () => {
    view.innerHTML = `
      <div class="cabecalho"><h1>Gerador</h1></div>
      <p class="text-secondary">Escolha o tipo de documento. Cada documento gerado entra no histórico
        <strong>Biblioteca › Gerados</strong>, aguardando localização no E-Docs.</p>
      <div class="ger-grade">
        ${TIPOS.map(t => `
          <button type="button" class="ger-tipo" data-tipo="${t.id}">
            <i class="bi ${t.icone}" aria-hidden="true"></i>
            <span class="ger-tipo-nome">${esc(t.rotulo)}</span>
            <span class="ger-tipo-desc">${esc(t.descricao)}</span>
          </button>`).join('')}
      </div>`;
    view.querySelectorAll('[data-tipo]').forEach(btn => {
      btn.onclick = () => abrirTipo(btn.dataset.tipo);
    });
  };

  const abrirTipo = id => {
    tipoAtual = tipoPorId(id);
    modo = 'individual';
    linhas = [];
    semeadoDoIndividual = false;
    resultadoIndividual = null;
    dadosInd = dadosIniciais(tipoAtual.campos);
    telaFormulario(dadosInd);
  };

  // ----- Formulário (individual | lote) -----
  const telaFormulario = dadosIndividual => {
    const t = tipoAtual;
    view.innerHTML = `
      <button type="button" class="btn btn-light mb-3" id="ger-voltar"><i class="bi bi-arrow-left"></i> Tipos de documento</button>
      <div class="cabecalho"><h1>${esc(t.rotulo)}</h1></div>
      <p class="text-secondary">${esc(t.descricao)}</p>
      <div class="ger-modo" role="group" aria-label="Modo de geração">
        <button type="button" id="ger-modo-individual" class="${modo === 'individual' ? 'ativa' : ''}" aria-pressed="${modo === 'individual'}">Individual</button>
        <button type="button" id="ger-modo-lote" class="${modo === 'lote' ? 'ativa' : ''}" aria-pressed="${modo === 'lote'}">Em lote</button>
      </div>
      <div id="ger-corpo"></div>`;
    view.querySelector('#ger-voltar').onclick = () => { tipoAtual = null; telaTipos(); };
    view.querySelector('#ger-modo-individual').onclick = () => {
      if (modo === 'individual') return;
      modo = 'individual';
      telaFormulario(dadosInd || dadosIniciais(t.campos));
    };
    view.querySelector('#ger-modo-lote').onclick = () => {
      if (modo === 'lote') return;
      const dados = coletar(view, t.campos);
      dadosInd = dados;
      modo = 'lote';
      if (!linhas.length) {
        linhas = [novaLinha()];
        const temAlgo = Object.entries(dados).some(([nome, v]) =>
          v && nome !== 'Nome do Supervisor' && nome !== 'Data');
        if (temAlgo && !semeadoDoIndividual) {
          linhas[0].dados = aplicarAuto(t.campos, { ...dadosIniciais(t.campos), ...dados });
        }
        semeadoDoIndividual = true;
      }
      telaFormulario(dados);
    };
    if (modo === 'individual') desenharIndividual(dadosIndividual);
    else desenharLote();
  };

  const desenharIndividual = dados => {
    const t = tipoAtual;
    const corpo = view.querySelector('#ger-corpo');
    corpo.innerHTML = `
      <form id="ger-form" novalidate>
        <div class="ger-campos">${t.campos.map(c => campoHtml(c, dados[c.nome] || '', dados)).join('')}</div>
        <div class="ger-acoes mt-3">
          <button type="submit" class="btn btn-primary" id="ger-gerar" ${gerando ? 'disabled' : ''}>
            <i class="bi bi-file-earmark-pdf"></i> ${gerando ? 'Gerando documento…' : 'Gerar documento'}</button>
          <button type="button" class="btn btn-light" id="ger-limpar" ${gerando ? 'disabled' : ''}>Limpar formulário</button>
        </div>
      </form>
      <div id="ger-resultado">${resultadoIndividual ? linksResultado(resultadoIndividual.resultado, resultadoIndividual.historicoOk) : ''}</div>`;
    ligarHistorico(corpo);
    const form = corpo.querySelector('#ger-form');
    form.addEventListener('input', e => {
      const atuais = coletar(form, t.campos);
      dadosInd = atuais;
      refletirAuto(form, t.campos, atuais, e.target);
      e.target.classList?.remove('is-invalid');
    });
    corpo.querySelector('#ger-limpar').onclick = () => {
      resultadoIndividual = null;
      dadosInd = dadosIniciais(t.campos);
      desenharIndividual(dadosInd);
    };
    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (gerando) return;
      const formData = coletar(form, t.campos);
      const falta = faltando(t.campos, formData);
      marcarFaltando(form, falta);
      if (falta.length) {
        Utils.toast(`Preencha os campos obrigatórios: ${falta.join(', ')}.`, 'erro');
        return;
      }
      gerando = true;
      desenharIndividual(formData);
      try {
        resultadoIndividual = await gerarERegistrar(t.id, formData);
        Utils.toast('Documento gerado com sucesso!');
      } catch (err) {
        resultadoIndividual = null;
        Utils.erro(err);
      } finally {
        gerando = false;
        desenharIndividual(formData);
      }
    });
  };

  // ----- Lote -----
  const novaLinha = dados => ({
    id: proximoId++,
    dados: dados || dadosIniciais(tipoAtual.campos, valoresComuns()),
    status: 'pendente', erro: '', resultado: null, historicoOk: null
  });

  const valoresComuns = () => {
    const comuns = {};
    view?.querySelectorAll('[data-comum]').forEach(el => { comuns[el.dataset.comum] = el.value.trim(); });
    return comuns;
  };

  const camposComuns = () => tipoAtual.campos.filter(c => CAMPOS_COMUNS.includes(c.nome));

  const rotuloStatus = linha => ({
    pendente: 'Pendente', gerando: 'Gerando…', ok: 'Gerado ✓', erro: 'Erro'
  }[linha.status] || linha.status);

  const desenharLote = () => {
    const t = tipoAtual;
    const corpo = view.querySelector('#ger-corpo');
    const comunsAtuais = valoresComuns();
    const iniciaisComuns = dadosIniciais(camposComuns(), comunsAtuais);
    const ok = linhas.filter(l => l.status === 'ok').length;
    const comErro = linhas.some(l => l.status === 'erro');
    const pendentes = linhas.some(l => l.status !== 'ok');
    corpo.innerHTML = `
      <div class="ger-comuns">
        <h2 class="secao mt-0">Campos comuns</h2>
        <p class="small text-secondary">Preencha uma vez e aplique a todas as linhas; cada linha continua editável depois.</p>
        <div class="ger-campos">
          ${camposComuns().map(c => campoHtml(c, comunsAtuais[c.nome] ?? iniciaisComuns[c.nome] ?? '', iniciaisComuns, 'comum-')
            .replace('data-campo=', `data-comum="${esc(c.nome)}" data-campo-comum=`)).join('')}
        </div>
        <button type="button" class="btn btn-light mt-2" id="ger-aplicar-comuns" ${gerando ? 'disabled' : ''}>Aplicar às linhas</button>
      </div>
      <p class="ger-progresso" aria-live="polite">${gerando
        ? `Gerando… (${ok} de ${linhas.length} pronto(s))`
        : `${ok} de ${linhas.length} documento(s) gerado(s)${comErro ? ', com erro em alguma linha.' : '.'}`}</p>
      <div id="ger-linhas">
        ${linhas.map((linha, i) => `
        <section class="ger-linha ${linha.status === 'ok' ? 'ger-linha-ok' : ''}" data-linha="${linha.id}">
          <div class="ger-linha-topo">
            <strong>Documento ${i + 1}</strong>
            <span class="chip ${linha.status === 'ok' ? 'chip-ok' : linha.status === 'erro' ? 'chip-cancelado' : linha.status === 'gerando' ? 'chip-alerta' : ''}">${rotuloStatus(linha)}</span>
            <span class="ger-linha-acoes">
              <button type="button" class="btn btn-sm btn-light" data-acao="duplicar" ${gerando ? 'disabled' : ''}>Duplicar</button>
              <button type="button" class="btn btn-sm btn-light" data-acao="remover" ${gerando || linhas.length <= 1 ? 'disabled' : ''}>Remover</button>
            </span>
          </div>
          <div class="ger-campos">${t.campos.map(c => campoHtml(c, linha.dados[c.nome] || '', linha.dados, `linha${linha.id}-`)).join('')}</div>
          ${linha.status === 'ok' && linha.resultado ? `
            <p class="small mt-2 mb-0"><i class="bi bi-check-circle text-success"></i> ${esc(linha.resultado.filename)}
              ${linha.historicoOk ? '· registrado no histórico, aguardando E-Docs' : '· <span class="text-danger">não registrado no histórico</span>'}</p>
            <div class="ger-acoes mt-2">
              ${linha.resultado.url ? `<a class="btn btn-light" href="${esc(linha.resultado.url)}" target="_blank" rel="noopener noreferrer"><i class="bi bi-file-earmark-pdf"></i> PDF</a>` : ''}
              ${linha.resultado.editableUrl ? `<a class="btn btn-light" href="${esc(linha.resultado.editableUrl)}" target="_blank" rel="noopener noreferrer"><i class="bi bi-file-earmark-text"></i> Editável</a>` : ''}
            </div>` : ''}
          ${linha.status === 'erro' ? `<p class="small text-danger mt-2 mb-0">${esc(linha.erro)} Corrija e tente de novo só os que falharam.</p>` : ''}
        </section>`).join('')}
      </div>
      <div class="ger-acoes mt-3">
        <button type="button" class="btn btn-light" id="ger-add-linha" ${gerando ? 'disabled' : ''}><i class="bi bi-plus-lg"></i> Adicionar documento</button>
        <button type="button" class="btn btn-primary" id="ger-gerar-lote" ${gerando || !pendentes ? 'disabled' : ''}>
          <i class="bi bi-collection"></i> ${ok ? 'Gerar os restantes' : 'Gerar todos'}</button>
        ${comErro && !gerando ? '<button type="button" class="btn btn-outline-primary" id="ger-retry">Tentar de novo só os que falharam</button>' : ''}
        ${ok ? '<button type="button" class="btn btn-light" data-acao="historico"><i class="bi bi-clock-history"></i> Ver no histórico</button>' : ''}
      </div>`;
    ligarHistorico(corpo);

    corpo.querySelector('#ger-aplicar-comuns').onclick = () => {
      const comuns = valoresComuns();
      let aplicadas = 0;
      linhas.forEach(linha => {
        if (linha.status === 'ok') return;
        Object.keys(comuns).forEach(nome => { if (nome in linha.dados) linha.dados[nome] = comuns[nome]; });
        aplicarAuto(t.campos, linha.dados);
        if (linha.status === 'erro') { linha.status = 'pendente'; linha.erro = ''; }
        aplicadas++;
      });
      desenharLote();
      Utils.toast(`Campos comuns aplicados a ${aplicadas} linha(s).`);
    };
    corpo.querySelector('#ger-add-linha').onclick = () => { linhas.push(novaLinha()); desenharLote(); };
    corpo.querySelector('#ger-gerar-lote').onclick = gerarLote;
    corpo.querySelector('#ger-retry')?.addEventListener('click', gerarLote);

    const area = corpo.querySelector('#ger-linhas');
    area.addEventListener('input', e => {
      const el = e.target.closest('[data-campo]');
      if (!el) return;
      const secao = el.closest('[data-linha]');
      const linha = linhas.find(l => l.id === Number(secao.dataset.linha));
      if (!linha) return;
      linha.dados[el.dataset.campo] = el.value;
      el.classList.remove('is-invalid');
      if (linha.status === 'erro') { linha.status = 'pendente'; linha.erro = ''; }
      aplicarAuto(t.campos, linha.dados);
      refletirAuto(secao, t.campos, linha.dados, el);
    });
    area.addEventListener('click', e => {
      const btn = e.target.closest('[data-acao]');
      if (!btn || gerando) return;
      const secao = btn.closest('[data-linha]');
      const indice = linhas.findIndex(l => l.id === Number(secao.dataset.linha));
      if (indice < 0) return;
      if (btn.dataset.acao === 'duplicar') {
        linhas.splice(indice + 1, 0, novaLinha({ ...linhas[indice].dados }));
      } else if (btn.dataset.acao === 'remover' && linhas.length > 1) {
        linhas.splice(indice, 1);
      }
      desenharLote();
    });
  };

  const gerarLote = async () => {
    if (gerando) return;
    const t = tipoAtual;
    const pendentes = linhas.filter(l => l.status !== 'ok');
    const problemas = pendentes
      .map(linha => ({ linha, falta: faltando(t.campos, linha.dados) }))
      .filter(p => p.falta.length);
    if (problemas.length) {
      problemas.forEach(({ linha, falta }) => {
        const secao = view.querySelector(`[data-linha="${linha.id}"]`);
        if (secao) marcarFaltando(secao, falta);
      });
      const resumo = problemas.map(({ linha, falta }) =>
        `documento ${linhas.indexOf(linha) + 1} (falta: ${falta.join(', ')})`).join('; ');
      Utils.toast(`Preencha os campos obrigatórios: ${resumo}`, 'erro');
      return;
    }
    gerando = true;
    desenharLote();
    await gerarSequencial(linhas, async linha => {
      const formData = {};
      t.campos.forEach(c => { formData[c.nome] = String(linha.dados[c.nome] || '').trim(); });
      aplicarAuto(t.campos, formData);
      const { resultado, historicoOk } = await gerarERegistrar(t.id, formData);
      linha.resultado = resultado;
      linha.historicoOk = historicoOk;
    }, () => desenharLote());
    gerando = false;
    desenharLote();
    const ok = linhas.filter(l => l.status === 'ok').length;
    const erros = linhas.filter(l => l.status === 'erro').length;
    Utils.toast(erros === 0
      ? `${ok} documento(s) gerado(s) com sucesso!`
      : `${ok} gerado(s), ${erros} com erro. Corrija e tente de novo só os que falharam.`,
      erros === 0 ? 'ok' : 'erro');
  };

  const render = async el => {
    view = el;
    tipoAtual = null;
    modo = 'individual';
    linhas = [];
    resultadoIndividual = null;
    dadosInd = null;
    await carregarPerfil();
    telaTipos();
  };

  return {
    render,
    // Lógica pura exposta para teste (jsdom), sem efeito na tela.
    _test: {
      TIPOS, ESCOLAS, opcoesDoCampo, aplicarAuto, dadosIniciais, faltando,
      montarPayloadHistorico, gerarDocumento, gerarSequencial, nomeCatalogo,
      definirPerfil: p => { perfilCache = { userId: 'teste', nome: '', escolas: [], ...p }; }
    }
  };
})();
