// Regulação: visita in loco à secretaria escolar + pasta documental
// da escola (Etapa 2 das melhorias GENPRO, aprovada pelo Eder em
// 22/12/2026).
//
// Base normativa: compilado GENPRO da Portaria SEDU 090-R/2022
// (versão 01.2026), arts. 22–23 — visita à secretaria com
// conferência de prontuários por amostragem, atas de resultados
// finais, listas anuais de concluintes, diários de classe, livro de
// ponto × aulas lançadas na plataforma, escrituração e guarda de
// documentos; e art. 23, VII (pasta documental da escola).
//
// Tabelas (migração
// 20261222_visitas_secretaria_pastas_documentais.sql):
// - visitas_secretaria: uma linha por visita, checklist em jsonb,
//   agendamento_id opcional vinculando à visita já existente na
//   Agenda (sem duplicar a agenda).
// - pastas_documentais: UMA linha por escola (índice único em
//   escola_id), conferida dentro da visita ou separadamente, sem
//   duplicar registro; ultima_visita_id guarda a última visita em
//   que foi conferida.
//
// As funções puras (itensVisita, itensPasta, progressoVisita,
// progressoPasta, gerarTermo) ficam expostas para as próximas
// etapas reaproveitarem (a Gestão à Vista já lê visitas/pastas com
// divergência ou falta aberta, sem duplicar registro).
//
// Etapa 3 GENPRO: as abas Notificações (art. 23, §2º) e Demandas
// (art. 28) vivem em js/notificacoes-demandas.js e são desenhadas
// aqui dentro, reaproveitando escolas/visitas/pastas já carregadas;
// item divergente/faltante ganha o botão "Gerar notificação".
const Regulacao = (() => {
  const dobrar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const BASE_VISITA = 'Portaria SEDU 090-R/2022, arts. 22–23';
  const BASE_PASTA = 'Portaria SEDU 090-R/2022, art. 23, VII';

  // ---------- Roteiro da visita à secretaria ----------
  // Conferência, não exigência nova: cada item registra o que foi
  // encontrado na secretaria. "Não se aplica" cobre a oferta que a
  // escola não tem (ex.: profissional, EJA).
  const itensVisita = () => [
    { chave: 'pront-3em-regular', grupo: 'Prontuários por amostragem', titulo: 'Prontuários da 3ª série do Ensino Médio regular',
      descricao: 'Amostra de prontuários de concluintes/concluindo: documentos de matrícula, histórico e registros de conclusão localizáveis e coerentes entre si.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'pront-3em-eja', grupo: 'Prontuários por amostragem', titulo: 'Prontuários da etapa final do Ensino Médio EJA',
      descricao: 'Amostra de prontuários da EJA de nível médio (3ª série/etapa equivalente): matrícula, aproveitamento e conclusão registrados. Sem essa oferta, marcar “Não se aplica”.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'pront-profissional', grupo: 'Prontuários por amostragem', titulo: 'Prontuários de concluintes da educação profissional',
      descricao: 'Amostra de prontuários de cursos técnicos/qualificação: matrícula, frequência/estágio quando houver e conclusão. Sem essa oferta, marcar “Não se aplica”.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'pront-5ef', grupo: 'Prontuários por amostragem', titulo: 'Prontuários do 5º ano do Ensino Fundamental',
      descricao: 'Amostra de prontuários do 5º ano: documentos de matrícula e registros de escolaridade localizáveis e coerentes.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'pront-9ef', grupo: 'Prontuários por amostragem', titulo: 'Prontuários do 9º ano do Ensino Fundamental',
      descricao: 'Amostra de prontuários do 9º ano/concluintes do EF: matrícula, histórico e conclusão registrados.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'pront-eja-ef', grupo: 'Prontuários por amostragem', titulo: 'Prontuários da etapa final do Ensino Fundamental EJA',
      descricao: 'Amostra de prontuários da EJA de nível fundamental (equivalente ao 9º ano): matrícula, aproveitamento e conclusão. Sem essa oferta, marcar “Não se aplica”.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'atas-resultados', grupo: 'Atas e listas de concluintes', titulo: 'Atas de resultados finais conferidas',
      descricao: 'Atas de resultados finais dos anos/etapas conferidos localizadas, assinadas e coerentes com os prontuários da amostra.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'listas-concluintes', grupo: 'Atas e listas de concluintes', titulo: 'Listas anuais de concluintes conferidas',
      descricao: 'Lista anual de concluintes de cada oferta localizada e coerente com atas e prontuários; publicação quando prevista.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'diarios-classe', grupo: 'Diários e frequência docente', titulo: 'Diários de classe conferidos',
      descricao: 'Diários de classe das turmas amostradas localizados, com frequência e conteúdos lançados e coerentes com a escrituração.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'livro-ponto-plataforma', grupo: 'Diários e frequência docente', titulo: 'Livro de ponto × aulas lançadas na plataforma',
      descricao: 'Amostra de professores/dias: presença no livro de ponto confere com as aulas lançadas na plataforma (e vice-versa); divergências anotadas.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'escrituracao', grupo: 'Escrituração e guarda', titulo: 'Escrituração escolar em ordem',
      descricao: 'Livros e registros da secretaria (matrícula, atas, resultados e demais escrituração) localizáveis, atualizados e sem rasuras não ressalvadas.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'guarda-documentos', grupo: 'Escrituração e guarda', titulo: 'Guarda e organização dos documentos',
      descricao: 'Documentos guardados de forma organizada e localizável (pastas/arquivo identificados), com acesso controlado pela secretaria.',
      base: BASE_VISITA, norma_busca: '090-R' },
    { chave: 'pasta-documental', grupo: 'Escrituração e guarda', titulo: 'Pasta documental da escola conferida nesta visita',
      descricao: 'Conferir a pasta documental (art. 23, VII) pelo botão “Conferir pasta documental desta escola”, abaixo: é o mesmo registro da aba Pasta documental, sem duplicar.',
      base: BASE_PASTA, norma_busca: '090-R' }
  ].map(i => ({ ...i, situacao: 'pendente', observacao: '', providencia: '', prazo: null, data: null, historico: [] }));

  // ---------- Pasta documental da escola (art. 23, VII) ----------
  const itensPasta = () => [
    { chave: 'diarios-classe', grupo: 'Pasta documental', titulo: 'Diários de classe',
      descricao: 'Pasta/arquivo dos diários de classe localizado e identificado por ano/turma.' },
    { chave: 'livros-atas', grupo: 'Pasta documental', titulo: 'Livros/pastas de atas',
      descricao: 'Livros ou pastas de atas da escola localizados e identificados.' },
    { chave: 'fluxo-resultados', grupo: 'Pasta documental', titulo: 'Fluxo e resultados dos estudantes',
      descricao: 'Registros de fluxo (matrícula, transferência, evasão) e de resultados dos estudantes localizados.' },
    { chave: 'termos-visita', grupo: 'Pasta documental', titulo: 'Termos de visita',
      descricao: 'Termos/registros das visitas de supervisão/regulação arquivados na pasta.' },
    { chave: 'autoavaliacao', grupo: 'Pasta documental', titulo: 'Autoavaliação institucional',
      descricao: 'Autoavaliação institucional localizada na pasta.' },
    { chave: 'professores', grupo: 'Pasta documental', titulo: 'Professores',
      descricao: 'Pasta/documentação dos professores localizada e identificada.' },
    { chave: 'atas-resultados-finais', grupo: 'Pasta documental', titulo: 'Atas de resultados finais',
      descricao: 'Atas de resultados finais arquivadas por ano/etapa.' },
    { chave: 'lista-concluintes-publicada', grupo: 'Pasta documental', titulo: 'Lista anual de concluintes publicada',
      descricao: 'Lista anual de concluintes publicada e arquivada na pasta.' },
    { chave: 'cursos-tecnicos', grupo: 'Pasta documental', titulo: 'Documentação de cursos técnicos/qualificação',
      descricao: 'Documentação dos cursos técnicos/de qualificação localizada. Sem essa oferta, marcar “Não se aplica”.' },
    { chave: 'calendarios-aprovados', grupo: 'Pasta documental', titulo: 'Calendários aprovados',
      descricao: 'Calendários escolares aprovados arquivados (vigente e anteriores guardados).' },
    { chave: 'organizacoes-curriculares', grupo: 'Pasta documental', titulo: 'Organizações curriculares anteriores e vigente',
      descricao: 'Organização curricular vigente e as anteriores localizadas na pasta.' }
  ].map(i => ({ ...i, base: BASE_PASTA, norma_busca: '090-R',
    situacao: 'pendente', observacao: '', data_conferencia: null, historico: [] }));

  // Itens salvos + itens novos do roteiro (extensível: item novo
  // entra como pendente sem apagar o que já foi conferido).
  const mesclar = (salvos, padrao) => {
    const porChave = new Map((salvos || []).map(i => [i.chave, i]));
    const lista = padrao.map(p => ({ ...p, ...(porChave.get(p.chave) || {}) }));
    for (const s of salvos || []) if (!padrao.some(p => p.chave === s.chave)) lista.push(s);
    return lista;
  };
  const itensDaVisita = v => mesclar(v?.itens, itensVisita());
  const itensDaPasta = p => mesclar(p?.itens, itensPasta());

  const progressoVisita = v => {
    const itens = itensDaVisita(v);
    const conferidos = itens.filter(i => i.situacao && i.situacao !== 'pendente').length;
    const divergentes = itens.filter(i => i.situacao === 'divergente').length;
    return { total: itens.length, conferidos, divergentes,
      conformes: itens.filter(i => i.situacao === 'conforme').length,
      pct: itens.length ? Math.round(conferidos * 100 / itens.length) : 0 };
  };

  const progressoPasta = p => {
    const itens = itensDaPasta(p);
    const conferidos = itens.filter(i => i.situacao && i.situacao !== 'pendente').length;
    const faltam = itens.filter(i => i.situacao === 'falta').length;
    const datas = itens.map(i => i.data_conferencia).filter(Boolean).sort();
    return { total: itens.length, conferidos, faltam,
      existem: itens.filter(i => i.situacao === 'existe').length,
      ultimaConferencia: datas.length ? datas[datas.length - 1] : null,
      pct: itens.length ? Math.round(conferidos * 100 / itens.length) : 0 };
  };

  // ---------- Termo/registro da visita (texto copiável) ----------
  const SIT_VISITA = { pendente: 'Não verificado', conforme: 'Conforme', divergente: 'Divergente', nao_aplica: 'Não se aplica' };
  const SIT_PASTA = { pendente: 'Não conferido', existe: 'Existe', falta: 'Falta', nao_aplica: 'Não se aplica' };

  const gerarTermo = (visita, pasta = null, agendamento = null) => {
    const itens = itensDaVisita(visita);
    const p = progressoVisita(visita);
    const linhas = [
      'TERMO/REGISTRO DE VISITA À SECRETARIA ESCOLAR',
      `Escola: ${visita.escola}`,
      `Data da visita: ${Utils.fmtData(visita.data_visita)}`,
      `Fundamento: ${BASE_VISITA} (compilado GENPRO da Portaria SEDU 090-R/2022)`,
      agendamento ? `Visita vinculada à Agenda: ${Utils.fmtData(agendamento.data)}${agendamento.hora_inicio ? `, ${Utils.fmtHora(agendamento.hora_inicio)}` : ''}${agendamento.finalidade ? ` — ${agendamento.finalidade}` : ''}` : '',
      visita.participantes ? `Participantes: ${visita.participantes}` : '',
      visita.observacao ? `Observação geral: ${visita.observacao}` : '',
      '',
      `Resumo: ${p.conferidos}/${p.total} itens verificados · ${p.conformes} conforme(s) · ${p.divergentes} divergência(s) · ${p.total - p.conferidos} não verificado(s).`,
      ''
    ].filter(l => l !== '');
    const grupos = [...new Set(itens.map(i => i.grupo))];
    for (const grupo of grupos) {
      linhas.push(grupo.toUpperCase());
      for (const i of itens.filter(x => x.grupo === grupo)) {
        linhas.push(`- [${SIT_VISITA[i.situacao] || i.situacao}] ${i.titulo}`);
        if (i.observacao) linhas.push(`  Observação/divergência: ${i.observacao}`);
        if (i.providencia) linhas.push(`  Providência: ${i.providencia}`);
        if (i.prazo) linhas.push(`  Prazo: ${Utils.fmtData(i.prazo)}`);
      }
      linhas.push('');
    }
    if (pasta) {
      const pp = progressoPasta(pasta);
      linhas.push(`PASTA DOCUMENTAL DA ESCOLA (${BASE_PASTA})`);
      linhas.push(`Resumo: ${pp.conferidos}/${pp.total} pastas conferidas · ${pp.existem} existe(m) · ${pp.faltam} falta(m)${pp.ultimaConferencia ? ` · última conferência em ${Utils.fmtData(pp.ultimaConferencia)}` : ''}.`);
      for (const i of itensDaPasta(pasta)) {
        linhas.push(`- [${SIT_PASTA[i.situacao] || i.situacao}] ${i.titulo}${i.observacao ? ` — ${i.observacao}` : ''}`);
      }
      linhas.push('');
    }
    linhas.push('Supervisor escolar: ______________________________________');
    linhas.push('Escola (ciência): ______________________________________');
    return linhas.join('\n').trim() + '\n';
  };

  // ---------- Tela ----------
  let aba = 'visita';
  let dados = null;
  let aviso = '';
  let abertoVisitaId = null;
  let abertoPastaId = null;
  let filtroEscola = '';

  const carregar = async () => {
    const [re, rv, rp, rag] = await Promise.all([
      Db.client.from('escolas').select('id,nome').eq('ativa', true).order('nome'),
      Db.client.from('visitas_secretaria').select('*').order('data_visita', { ascending: false }),
      Db.client.from('pastas_documentais').select('*').order('escola'),
      Db.client.from('agendamentos').select('id,escola_id,data,hora_inicio,hora_fim,finalidade,tipo,cancelado')
        .order('data', { ascending: false }).limit(200)
    ]);
    if (re.error) throw re.error;
    aviso = (rv.error || rp.error)
      ? 'As tabelas de regulação ainda não responderam; aplique a migração 20261222_visitas_secretaria_pastas_documentais.sql.'
      : '';

    // Escopo: as escolas do supervisor logado (supervisor_escolas);
    // sem vínculo, todas as escolas ativas.
    let escolas = re.data || [];
    try {
      const { data: u } = await Db.client.auth.getUser();
      if (u?.user) {
        const { data: vinculos } = await Db.client.from('supervisor_escolas')
          .select('escola_id').eq('user_id', u.user.id);
        const ids = new Set((vinculos || []).map(v => v.escola_id));
        const minhas = escolas.filter(e => ids.has(e.id));
        if (minhas.length) escolas = minhas;
      }
    } catch (_) { /* segue com todas as ativas */ }

    dados = {
      escolasObj: escolas,
      visitas: rv.error ? [] : (rv.data || []),
      pastas: rp.error ? [] : (rp.data || []),
      agendamentos: rag.error ? [] : (rag.data || [])
    };
    return dados;
  };

  const botaoNorma = termo =>
    `<button type="button" class="btn btn-sm btn-light prot-norma" data-norma="${Utils.esc(termo)}"><i class="bi bi-book"></i> Ver na Biblioteca</button>`;
  const ligarNormas = box => {
    box.querySelectorAll('[data-norma]').forEach(b => b.onclick = () => {
      if (typeof Legislacoes !== 'undefined' && Legislacoes.buscar) Legislacoes.buscar(b.dataset.norma);
      Biblioteca.abrir('legislacoes');
    });
  };

  const barra = (p, rotulo) => `
    <div class="prot-progresso" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${Utils.esc(rotulo)}">
      <div class="prot-progresso-barra" style="width:${p.pct}%"></div>
    </div>
    <span class="prot-progresso-rotulo">${p.conferidos}/${p.total} · ${p.pct}%</span>`;

  const agendamentoDe = v => (dados.agendamentos || []).find(a => a.id === v.agendamento_id) || null;
  const pastaDaEscola = escolaId => (dados.pastas || []).find(p => p.escola_id === escolaId) || null;
  const rotuloAgendamento = a =>
    `${Utils.fmtData(a.data)}${a.hora_inicio ? ` ${Utils.fmtHora(a.hora_inicio)}` : ''} — ${a.finalidade || a.tipo || 'Visita'}`;

  const opcoesAgendamento = (escolaId, selecionado) =>
    `<option value="">Sem vínculo com a Agenda</option>` +
    (dados.agendamentos || [])
      .filter(a => a.escola_id === escolaId && !a.cancelado)
      .map(a => `<option value="${a.id}" ${a.id === selecionado ? 'selected' : ''}>${Utils.esc(rotuloAgendamento(a))}</option>`).join('');

  const salvarVisita = async v => {
    const { error } = await Db.client.from('visitas_secretaria').update({
      titulo: v.titulo, data_visita: v.data_visita, status: v.status,
      agendamento_id: v.agendamento_id || null, participantes: v.participantes || null,
      observacao: v.observacao || null, itens: v.itens, updated_at: new Date().toISOString()
    }).eq('id', v.id);
    if (error) throw error;
  };

  const salvarPasta = async p => {
    const { error } = await Db.client.from('pastas_documentais').update({
      status: p.status, ultima_visita_id: p.ultima_visita_id || null,
      observacao: p.observacao || null, itens: p.itens, updated_at: new Date().toISOString()
    }).eq('id', p.id);
    if (error) throw error;
  };

  const criarPasta = async (escola, visitaId = null) => {
    const existente = pastaDaEscola(escola.id);
    if (existente) {
      if (visitaId && existente.ultima_visita_id !== visitaId) {
        existente.ultima_visita_id = visitaId;
        await salvarPasta(existente);
      }
      return existente;
    }
    const { data: criada, error } = await Db.client.from('pastas_documentais').insert({
      escola_id: escola.id, escola: escola.nome,
      titulo: `Pasta documental — ${Utils.escolaCurta(escola.nome)}`,
      status: 'em_andamento', ultima_visita_id: visitaId, itens: itensPasta()
    }).select().single();
    if (error) throw error;
    dados.pastas.push(criada);
    return criada;
  };

  // ---------- Visita à secretaria: lista e criação ----------
  const novaVisita = (box, preset = {}) => {
    Modal.abrir({
      titulo: 'Nova visita à secretaria',
      corpo: `
        <label class="form-label" for="reg-v-escola">Escola</label>
        <select id="reg-v-escola" class="form-select mb-3">
          <option value="">Selecione a escola…</option>
          ${dados.escolasObj.map(e => `<option value="${e.id}" ${e.id === preset.escola_id ? 'selected' : ''}>${Utils.esc(e.nome)}</option>`).join('')}
        </select>
        <label class="form-label" for="reg-v-data">Data da visita</label>
        <input id="reg-v-data" type="date" class="form-control mb-3" value="${Utils.hojeISO()}">
        <label class="form-label" for="reg-v-agendamento">Vincular a uma visita da Agenda (opcional)</label>
        <select id="reg-v-agendamento" class="form-select mb-3">${opcoesAgendamento(preset.escola_id || '', '')}</select>
        <label class="form-label" for="reg-v-participantes">Participantes (opcional)</label>
        <input id="reg-v-participantes" class="form-control mb-3" placeholder="Ex.: secretário(a) escolar, diretor(a)">
        <label class="form-label" for="reg-v-obs">Observação (opcional)</label>
        <input id="reg-v-obs" class="form-control" placeholder="Ex.: conferência do ano letivo de 2026">`,
      rotuloSalvar: 'Criar visita',
      aoSalvar: async root => {
        const escolaId = root.querySelector('#reg-v-escola').value;
        if (!escolaId) { Utils.toast('Selecione a escola.', 'erro'); return false; }
        const escola = dados.escolasObj.find(e => e.id === escolaId);
        const data = root.querySelector('#reg-v-data').value || Utils.hojeISO();
        const { data: criada, error } = await Db.client.from('visitas_secretaria').insert({
          escola_id: escolaId, escola: escola.nome,
          titulo: `Visita à secretaria — ${Utils.escolaCurta(escola.nome)} (${Utils.fmtData(data)})`,
          data_visita: data, status: 'em_andamento',
          agendamento_id: root.querySelector('#reg-v-agendamento').value || null,
          participantes: root.querySelector('#reg-v-participantes').value.trim() || null,
          observacao: root.querySelector('#reg-v-obs').value.trim() || null,
          itens: itensVisita()
        }).select().single();
        if (error) throw error;
        Utils.toast('Visita à secretaria criada.');
        abertoVisitaId = criada.id;
        render(box);
      }
    });
    const el = document.getElementById('modal');
    const selEscola = el.querySelector('#reg-v-escola');
    selEscola.onchange = () => {
      el.querySelector('#reg-v-agendamento').innerHTML = opcoesAgendamento(selEscola.value, '');
    };
  };

  const listaVisitasHtml = () => {
    const visitas = (dados.visitas || []).filter(v => !filtroEscola || v.escola === filtroEscola);
    if (!visitas.length) {
      return Utils.vazio('Nenhuma visita à secretaria registrada.',
        'Use “Nova visita” na escola: o roteiro traz prontuários por amostragem, atas, listas de concluintes, diários, livro de ponto × plataforma, escrituração e guarda.');
    }
    return `<ul class="lista mt-2">${visitas.map(v => {
      const p = progressoVisita(v); const ag = agendamentoDe(v);
      return `<li class="item" data-id="${v.id}">
        <div class="item-corpo" data-acao="abrir-visita" role="button" tabindex="0">
          <div class="item-titulo">${Utils.esc(v.titulo)}</div>
          <div class="item-meta">
            <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(v.escola))}</span>
            <span>${Utils.fmtData(v.data_visita)}</span>
            <span>${v.status === 'em_andamento' ? 'Em andamento' : v.status === 'concluida' ? 'Concluída' : 'Arquivada'}</span>
            ${ag ? `<span class="chip chip-ok"><i class="bi bi-calendar-event"></i> Agenda ${Utils.fmtData(ag.data)}</span>` : ''}
            ${p.divergentes ? `<span class="chip chip-alerta">${p.divergentes} divergência${p.divergentes > 1 ? 's' : ''}</span>` : ''}
          </div>
          <div class="prot-progresso-linha">${barra(p, 'Progresso da visita')}</div>
        </div>
      </li>`;
    }).join('')}</ul>`;
  };

  const detalheVisitaHtml = v => {
    const itens = itensDaVisita(v);
    const p = progressoVisita(v);
    const pasta = pastaDaEscola(v.escola_id);
    const termo = gerarTermo(v, pasta, agendamentoDe(v));
    const grupos = [...new Set(itens.map(i => i.grupo))];
    return `
      <button type="button" class="btn btn-light btn-sm mb-2" id="reg-v-voltar"><i class="bi bi-arrow-left"></i> Todas as visitas</button>
      <h2 class="h5">${Utils.esc(v.titulo)}</h2>
      <div class="item-meta mb-2">
        <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(v.escola))}</span>
        <span>${Utils.fmtData(v.data_visita)}</span>
        ${p.divergentes ? `<span class="chip chip-alerta">${p.divergentes} divergência${p.divergentes > 1 ? 's' : ''} aberta${p.divergentes > 1 ? 's' : ''}</span>` : ''}
      </div>
      <div class="prot-progresso-linha" id="reg-v-progresso">${barra(p, 'Progresso da visita')}
        <span class="small text-secondary">${p.conferidos} verificados${p.divergentes ? ` · ${p.divergentes} divergência${p.divergentes > 1 ? 's' : ''}` : ''}</span>
      </div>
      <div class="reg-campos my-2">
        <div>
          <label class="form-label" for="reg-v-status">Situação da visita</label>
          <select id="reg-v-status" class="form-select">
            ${[['em_andamento', 'Em andamento'], ['concluida', 'Concluída'], ['arquivada', 'Arquivada']]
              .map(([valor, r]) => `<option value="${valor}" ${v.status === valor ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="reg-v-data-edit">Data da visita</label>
          <input id="reg-v-data-edit" type="date" class="form-control" value="${Utils.esc(v.data_visita)}">
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="reg-v-agendamento-edit">Visita da Agenda vinculada</label>
          <select id="reg-v-agendamento-edit" class="form-select">${opcoesAgendamento(v.escola_id, v.agendamento_id || '')}</select>
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="reg-v-participantes-edit">Participantes</label>
          <input id="reg-v-participantes-edit" class="form-control" value="${Utils.esc(v.participantes)}" placeholder="Quem acompanhou na secretaria">
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="reg-v-obs-edit">Observação geral</label>
          <textarea id="reg-v-obs-edit" class="form-control" rows="2">${Utils.esc(v.observacao)}</textarea>
        </div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="reg-v-salvar-dados"><i class="bi bi-check-lg"></i> Salvar dados da visita</button>
        <button type="button" class="btn btn-light" id="reg-v-pasta"><i class="bi bi-folder2-open"></i> Conferir pasta documental desta escola</button>
        <button type="button" class="btn btn-outline-danger" id="reg-v-excluir"><i class="bi bi-trash"></i> Excluir visita</button>
      </div>
      ${grupos.map(grupo => `
        <h3 class="secao">${Utils.esc(grupo)}</h3>
        <ul class="prot-lista">
          ${itens.map((item, idx) => item.grupo !== grupo ? '' : `
          <li class="prot-item ${item.situacao === 'conforme' ? 'prot-feito' : ''}" data-item-visita="${idx}">
            <strong>${Utils.esc(item.titulo)}</strong>
            ${item.situacao === 'divergente' ? '<span class="chip chip-alerta">Divergência aberta</span>' : ''}
            ${item.data ? `<span class="chip chip-ok">${Utils.fmtData(item.data)}</span>` : ''}
            <p>${Utils.esc(item.descricao)}</p>
            <div class="prot-base">Fundamento: ${Utils.esc(item.base)} ${botaoNorma(item.norma_busca || '090-R')}</div>
            <div class="gv-item-campos">
              <div>
                <label class="form-label" for="reg-i-sit-${idx}">Conferência</label>
                <select id="reg-i-sit-${idx}" class="form-select" data-campo="situacao">
                  ${Object.entries(SIT_VISITA).map(([valor, r]) => `<option value="${valor}" ${item.situacao === valor ? 'selected' : ''}>${r === 'Não verificado' ? 'Pendente' : r}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="form-label" for="reg-i-data-${idx}">Data da conferência</label>
                <input id="reg-i-data-${idx}" type="date" class="form-control" data-campo="data" value="${Utils.esc(item.data)}">
              </div>
              <div class="gv-campo-largo">
                <label class="form-label" for="reg-i-obs-${idx}">Observação/divergência</label>
                <textarea id="reg-i-obs-${idx}" class="form-control" rows="2" data-campo="observacao" placeholder="O que foi encontrado; se divergente, o que não confere e onde">${Utils.esc(item.observacao)}</textarea>
              </div>
              <div>
                <label class="form-label" for="reg-i-prov-${idx}">Providência</label>
                <textarea id="reg-i-prov-${idx}" class="form-control" rows="2" data-campo="providencia" placeholder="O que será feito e por quem">${Utils.esc(item.providencia)}</textarea>
              </div>
              <div>
                <label class="form-label" for="reg-i-prazo-${idx}">Prazo da providência</label>
                <input id="reg-i-prazo-${idx}" type="date" class="form-control" data-campo="prazo" value="${Utils.esc(item.prazo)}">
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm mt-2" data-salvar-item-visita="${idx}"><i class="bi bi-check-lg"></i> Salvar item</button>
            ${item.situacao === 'divergente' ? `<button type="button" class="btn btn-light btn-sm mt-2" data-notificar-item-visita="${idx}"><i class="bi bi-envelope-exclamation"></i> Gerar notificação à direção</button>` : ''}
            ${(item.historico || []).length ? `
              <details class="gv-historico">
                <summary>Histórico deste item (${item.historico.length})</summary>
                <ul>${[...item.historico].reverse().map(h => `
                  <li>${Utils.fmtData(h.data)} — ${Utils.esc(SIT_VISITA[h.situacao] || h.situacao)}${h.observacao ? ` · ${Utils.esc(h.observacao)}` : ''}${h.providencia ? ` · Providência: ${Utils.esc(h.providencia)}` : ''}${h.prazo ? ` · Prazo: ${Utils.fmtData(h.prazo)}` : ''}</li>`).join('')}
                </ul>
              </details>` : ''}
          </li>`).join('')}
        </ul>`).join('')}
      <h3 class="secao">Termo/registro da visita</h3>
      <p class="small text-secondary">Gerado dos itens já salvos${pasta ? ' e da pasta documental desta escola' : ''}. Salve os itens antes de copiar/compartilhar.</p>
      <label class="form-label" for="reg-termo">Texto do termo</label>
      <textarea id="reg-termo" class="form-control reg-termo" rows="14" readonly>${Utils.esc(termo)}</textarea>
      <div class="gv-acoes mt-2">
        <button type="button" class="btn btn-primary" id="reg-termo-copiar"><i class="bi bi-clipboard"></i> Copiar termo</button>
        <button type="button" class="btn btn-light" id="reg-termo-compartilhar"><i class="bi bi-share"></i> Compartilhar termo</button>
      </div>`;
  };

  const desenharVisita = box => {
    const area = box.querySelector('#reg-conteudo');
    const aberta = (dados.visitas || []).find(v => v.id === abertoVisitaId);
    const cabecalho = `
      <p class="small text-secondary">Roteiro in loco da secretaria: prontuários por amostragem (3ª série EM regular/EJA/profissional,
        5º e 9º anos EF e equivalentes EJA), atas de resultados finais, listas anuais de concluintes, diários de classe,
        livro de ponto × aulas na plataforma, escrituração e guarda de documentos
        (${BASE_VISITA}). Vincule à visita da Agenda quando houver; ao final, gere o termo. ${botaoNorma('090-R')}</p>
      ${aviso ? `<p class="aviso-offline">${Utils.esc(aviso)}</p>` : ''}`;

    if (aberta) {
      aberta.itens = itensDaVisita(aberta);
      area.innerHTML = cabecalho + detalheVisitaHtml(aberta);
      ligarNormas(area);
      area.querySelector('#reg-v-voltar').onclick = () => { abertoVisitaId = null; render(box); };
      area.querySelector('#reg-v-salvar-dados').onclick = async e => {
        aberta.status = area.querySelector('#reg-v-status').value;
        aberta.data_visita = area.querySelector('#reg-v-data-edit').value || aberta.data_visita;
        aberta.agendamento_id = area.querySelector('#reg-v-agendamento-edit').value || null;
        aberta.participantes = area.querySelector('#reg-v-participantes-edit').value.trim() || null;
        aberta.observacao = area.querySelector('#reg-v-obs-edit').value.trim() || null;
        aberta.titulo = `Visita à secretaria — ${Utils.escolaCurta(aberta.escola)} (${Utils.fmtData(aberta.data_visita)})`;
        e.currentTarget.disabled = true;
        try { await salvarVisita(aberta); Utils.toast('Dados da visita salvos.'); render(box); }
        catch (err) { Utils.erro(err); e.currentTarget.disabled = false; }
      };
      area.querySelector('#reg-v-pasta').onclick = async e => {
        const escola = dados.escolasObj.find(x => x.id === aberta.escola_id) || { id: aberta.escola_id, nome: aberta.escola };
        e.currentTarget.disabled = true;
        try {
          const pasta = await criarPasta(escola, aberta.id);
          aba = 'pasta'; abertoPastaId = pasta.id;
          render(box);
        } catch (err) { Utils.erro(err); e.currentTarget.disabled = false; }
      };
      area.querySelector('#reg-v-excluir').onclick = async () => {
        if (!confirm('Excluir esta visita à secretaria? Essa ação não pode ser desfeita.')) return;
        const { error } = await Db.client.from('visitas_secretaria').delete().eq('id', aberta.id);
        if (error) { Utils.erro(error); return; }
        abertoVisitaId = null;
        Utils.toast('Visita excluída.');
        render(box);
      };
      area.querySelectorAll('[data-salvar-item-visita]').forEach(btn => {
        btn.onclick = async () => {
          const idx = +btn.dataset.salvarItemVisita;
          const li = area.querySelector(`[data-item-visita="${idx}"]`);
          const item = aberta.itens[idx];
          const novo = {
            situacao: li.querySelector('[data-campo="situacao"]').value,
            observacao: li.querySelector('[data-campo="observacao"]').value.trim(),
            providencia: li.querySelector('[data-campo="providencia"]').value.trim(),
            prazo: li.querySelector('[data-campo="prazo"]').value || null,
            data: li.querySelector('[data-campo="data"]').value || Utils.hojeISO()
          };
          if (novo.situacao === 'divergente' && !novo.observacao) {
            Utils.toast('Descreva a divergência encontrada antes de salvar.', 'erro');
            li.querySelector('[data-campo="observacao"]').focus();
            return;
          }
          const mudou = ['situacao', 'observacao', 'providencia', 'prazo']
            .some(c => (item[c] || '') !== (novo[c] || ''));
          Object.assign(item, novo);
          if (mudou) {
            item.historico = [...(item.historico || []),
              { data: novo.data, situacao: novo.situacao, observacao: novo.observacao, providencia: novo.providencia, prazo: novo.prazo }];
          }
          btn.disabled = true;
          try { await salvarVisita(aberta); Utils.toast('Item da visita salvo.'); render(box); }
          catch (err) { Utils.erro(err); btn.disabled = false; }
        };
      });
      area.querySelectorAll('[data-notificar-item-visita]').forEach(btn => {
        btn.onclick = () => {
          const item = aberta.itens[+btn.dataset.notificarItemVisita];
          NotificacoesDemandas.prepararNova({
            chave: `visita:${aberta.id}:${item.chave}`,
            escola_id: aberta.escola_id, escola: aberta.escola,
            origem_tipo: 'visita_secretaria', origem_id: aberta.id,
            origem_descricao: `Visita à secretaria de ${Utils.fmtData(aberta.data_visita)} — item “${item.titulo}”`,
            nao_conformidade: `${item.titulo}.${item.observacao ? ` Divergência encontrada: ${item.observacao}` : ''}`,
            fundamento: item.base || 'Portaria SEDU 090-R/2022, art. 23, §2º',
            providencias: item.providencia || '', prazo: item.prazo || null
          });
          aba = 'notificacoes';
          render(box);
        };
      });
      area.querySelector('#reg-termo-copiar').onclick = () =>
        Utils.copiar(area.querySelector('#reg-termo').value, 'Termo da visita copiado.');
      area.querySelector('#reg-termo-compartilhar').onclick = () =>
        Utils.compartilhar({ titulo: aberta.titulo, texto: area.querySelector('#reg-termo').value });
      return;
    }

    area.innerHTML = cabecalho + `
      <div class="gv-filtros">
        <div>
          <label class="form-label" for="reg-f-escola">Histórico por escola</label>
          <select id="reg-f-escola" class="form-select">
            <option value="">Todas as escolas acompanhadas</option>
            ${dados.escolasObj.map(e => `<option value="${Utils.esc(e.nome)}" ${filtroEscola === e.nome ? 'selected' : ''}>${Utils.esc(e.nome)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="reg-v-nova"><i class="bi bi-plus-lg"></i> Nova visita à secretaria</button>
      </div>
      <div id="reg-v-lista">${listaVisitasHtml()}</div>`;
    ligarNormas(area);
    area.querySelector('#reg-v-nova').onclick = () => novaVisita(box,
      filtroEscola ? { escola_id: dados.escolasObj.find(e => e.nome === filtroEscola)?.id } : {});
    area.querySelector('#reg-f-escola').onchange = e => {
      filtroEscola = e.target.value;
      area.querySelector('#reg-v-lista').innerHTML = listaVisitasHtml();
      ligarListaVisitas(area, box);
    };
    ligarListaVisitas(area, box);
  };

  const ligarListaVisitas = (area, box) => {
    area.querySelectorAll('[data-acao="abrir-visita"]').forEach(el => {
      const abrir = () => { abertoVisitaId = el.closest('.item').dataset.id; render(box); };
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) abrir(); });
    });
  };

  // ---------- Pasta documental: lista por escola e detalhe ----------
  const detalhePastaHtml = pasta => {
    const itens = itensDaPasta(pasta);
    const p = progressoPasta(pasta);
    const visita = (dados.visitas || []).find(v => v.id === pasta.ultima_visita_id) || null;
    return `
      <button type="button" class="btn btn-light btn-sm mb-2" id="reg-p-voltar"><i class="bi bi-arrow-left"></i> Pastas das escolas</button>
      <h2 class="h5">${Utils.esc(pasta.titulo)}</h2>
      <div class="item-meta mb-2">
        <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(pasta.escola))}</span>
        ${p.ultimaConferencia ? `<span>Última conferência: ${Utils.fmtData(p.ultimaConferencia)}</span>` : '<span>Nenhuma conferência ainda</span>'}
        ${p.faltam ? `<span class="chip chip-alerta">${p.faltam} falta${p.faltam > 1 ? 'm' : ''}</span>` : ''}
        ${visita ? `<span class="chip chip-ok"><i class="bi bi-clipboard-check"></i> Conferida na visita de ${Utils.fmtData(visita.data_visita)}</span>` : ''}
      </div>
      <div class="prot-progresso-linha">${barra(p, 'Progresso da pasta documental')}
        <span class="small text-secondary">${p.existem} existe(m) · ${p.faltam} falta(m)</span>
      </div>
      <div class="reg-campos my-2">
        <div>
          <label class="form-label" for="reg-p-status">Situação da pasta</label>
          <select id="reg-p-status" class="form-select">
            ${[['em_andamento', 'Em andamento'], ['concluida', 'Concluída'], ['arquivada', 'Arquivada']]
              .map(([valor, r]) => `<option value="${valor}" ${pasta.status === valor ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="reg-p-obs">Observação geral</label>
          <textarea id="reg-p-obs" class="form-control" rows="2">${Utils.esc(pasta.observacao)}</textarea>
        </div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="reg-p-salvar-dados"><i class="bi bi-check-lg"></i> Salvar dados da pasta</button>
        ${visita ? '<button type="button" class="btn btn-light" id="reg-p-visita"><i class="bi bi-arrow-left-circle"></i> Voltar à visita vinculada</button>' : ''}
        <button type="button" class="btn btn-light" id="reg-p-nova-visita"><i class="bi bi-plus-lg"></i> Nova visita nesta escola</button>
        <button type="button" class="btn btn-outline-danger" id="reg-p-excluir"><i class="bi bi-trash"></i> Excluir pasta</button>
      </div>
      <ul class="prot-lista">
        ${itens.map((item, idx) => `
        <li class="prot-item ${item.situacao === 'existe' ? 'prot-feito' : ''}" data-item-pasta="${idx}">
          <strong>${Utils.esc(item.titulo)}</strong>
          ${item.situacao === 'falta' ? '<span class="chip chip-alerta">Falta</span>' : ''}
          ${item.data_conferencia ? `<span class="chip chip-ok">${Utils.fmtData(item.data_conferencia)}</span>` : ''}
          <p>${Utils.esc(item.descricao)}</p>
          <div class="prot-base">Fundamento: ${Utils.esc(item.base || BASE_PASTA)} ${botaoNorma(item.norma_busca || '090-R')}</div>
          <div class="gv-item-campos">
            <div>
              <label class="form-label" for="reg-p-sit-${idx}">Situação</label>
              <select id="reg-p-sit-${idx}" class="form-select" data-campo="situacao">
                ${Object.entries(SIT_PASTA).map(([valor, r]) => `<option value="${valor}" ${item.situacao === valor ? 'selected' : ''}>${r === 'Não conferido' ? 'Pendente' : r}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="form-label" for="reg-p-data-${idx}">Data da conferência</label>
              <input id="reg-p-data-${idx}" type="date" class="form-control" data-campo="data_conferencia" value="${Utils.esc(item.data_conferencia)}">
            </div>
            <div class="gv-campo-largo">
              <label class="form-label" for="reg-p-obs-${idx}">Observação</label>
              <textarea id="reg-p-obs-${idx}" class="form-control" rows="2" data-campo="observacao" placeholder="Onde está guardada; se falta, o que foi combinado">${Utils.esc(item.observacao)}</textarea>
            </div>
          </div>
          <button type="button" class="btn btn-primary btn-sm mt-2" data-salvar-item-pasta="${idx}"><i class="bi bi-check-lg"></i> Salvar item</button>
          ${(item.historico || []).length ? `
            <details class="gv-historico">
              <summary>Histórico deste item (${item.historico.length})</summary>
              <ul>${[...item.historico].reverse().map(h => `
                <li>${Utils.fmtData(h.data)} — ${Utils.esc(SIT_PASTA[h.situacao] || h.situacao)}${h.observacao ? ` · ${Utils.esc(h.observacao)}` : ''}</li>`).join('')}
              </ul>
            </details>` : ''}
        </li>`).join('')}
      </ul>`;
  };

  const desenharPasta = box => {
    const area = box.querySelector('#reg-conteudo');
    const aberta = (dados.pastas || []).find(p => p.id === abertoPastaId);
    const cabecalho = `
      <p class="small text-secondary">Pastas obrigatórias da escola (${BASE_PASTA}): diários de classe, livros/pastas de atas,
        fluxo e resultados, termos de visita, autoavaliação institucional, professores, atas de resultados finais,
        lista anual de concluintes publicada, documentação de cursos técnicos/qualificação, calendários aprovados e
        organizações curriculares anteriores e vigente. Um registro por escola: conferir na visita ou aqui atualiza o mesmo. ${botaoNorma('090-R')}</p>
      ${aviso ? `<p class="aviso-offline">${Utils.esc(aviso)}</p>` : ''}`;

    if (aberta) {
      aberta.itens = itensDaPasta(aberta);
      area.innerHTML = cabecalho + detalhePastaHtml(aberta);
      ligarNormas(area);
      area.querySelector('#reg-p-voltar').onclick = () => { abertoPastaId = null; render(box); };
      area.querySelector('#reg-p-salvar-dados').onclick = async e => {
        aberta.status = area.querySelector('#reg-p-status').value;
        aberta.observacao = area.querySelector('#reg-p-obs').value.trim() || null;
        e.currentTarget.disabled = true;
        try { await salvarPasta(aberta); Utils.toast('Dados da pasta salvos.'); render(box); }
        catch (err) { Utils.erro(err); e.currentTarget.disabled = false; }
      };
      const btnVisita = area.querySelector('#reg-p-visita');
      if (btnVisita) btnVisita.onclick = () => { aba = 'visita'; abertoVisitaId = aberta.ultima_visita_id; render(box); };
      area.querySelector('#reg-p-nova-visita').onclick = () => { aba = 'visita'; render(box).then(() => novaVisita(box, { escola_id: aberta.escola_id })); };
      area.querySelector('#reg-p-excluir').onclick = async () => {
        if (!confirm('Excluir a pasta documental desta escola? Essa ação não pode ser desfeita.')) return;
        const { error } = await Db.client.from('pastas_documentais').delete().eq('id', aberta.id);
        if (error) { Utils.erro(error); return; }
        abertoPastaId = null;
        Utils.toast('Pasta excluída.');
        render(box);
      };
      area.querySelectorAll('[data-salvar-item-pasta]').forEach(btn => {
        btn.onclick = async () => {
          const idx = +btn.dataset.salvarItemPasta;
          const li = area.querySelector(`[data-item-pasta="${idx}"]`);
          const item = aberta.itens[idx];
          const novo = {
            situacao: li.querySelector('[data-campo="situacao"]').value,
            observacao: li.querySelector('[data-campo="observacao"]').value.trim(),
            data_conferencia: li.querySelector('[data-campo="data_conferencia"]').value || Utils.hojeISO()
          };
          const mudou = ['situacao', 'observacao'].some(c => (item[c] || '') !== novo[c]);
          Object.assign(item, novo);
          if (mudou) {
            item.historico = [...(item.historico || []),
              { data: novo.data_conferencia, situacao: novo.situacao, observacao: novo.observacao }];
          }
          btn.disabled = true;
          try { await salvarPasta(aberta); Utils.toast('Item da pasta salvo.'); render(box); }
          catch (err) { Utils.erro(err); btn.disabled = false; }
        };
      });
      area.querySelectorAll('[data-notificar-item-pasta]').forEach(btn => {
        btn.onclick = () => {
          const item = aberta.itens[+btn.dataset.notificarItemPasta];
          NotificacoesDemandas.prepararNova({
            chave: `pasta:${aberta.id}:${item.chave}`,
            escola_id: aberta.escola_id, escola: aberta.escola,
            origem_tipo: 'pasta_documental', origem_id: aberta.id,
            origem_descricao: `Pasta documental da escola — item “${item.titulo}” marcado como falta${item.data_conferencia ? ` em ${Utils.fmtData(item.data_conferencia)}` : ''}`,
            nao_conformidade: `Pasta documental faltante: ${item.titulo}.${item.observacao ? ` Observação da conferência: ${item.observacao}` : ''}`,
            fundamento: item.base || 'Portaria SEDU 090-R/2022, art. 23, VII',
            providencias: 'Constituir/localizar a pasta indicada, organizá-la e apresentá-la à supervisão para nova conferência.',
            prazo: null
          });
          aba = 'notificacoes';
          render(box);
        };
      });
      return;
    }

    area.innerHTML = cabecalho + `
      <ul class="lista mt-2">
        ${dados.escolasObj.map(escola => {
          const pasta = pastaDaEscola(escola.id);
          if (!pasta) return `<li class="item" data-escola="${escola.id}">
            <div class="item-corpo">
              <div class="item-titulo">${Utils.esc(escola.nome)}</div>
              <div class="item-meta"><span>Pasta documental ainda não criada</span></div>
            </div>
            <div class="acoes">
              <button type="button" class="btn btn-primary btn-sm" data-criar-pasta="${escola.id}"><i class="bi bi-plus-lg"></i> Criar pasta documental</button>
            </div>
          </li>`;
          const p = progressoPasta(pasta);
          return `<li class="item" data-id="${pasta.id}">
            <div class="item-corpo" data-acao="abrir-pasta" role="button" tabindex="0">
              <div class="item-titulo">${Utils.esc(pasta.titulo)}</div>
              <div class="item-meta">
                <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(pasta.escola))}</span>
                <span>${pasta.status === 'em_andamento' ? 'Em andamento' : pasta.status === 'concluida' ? 'Concluída' : 'Arquivada'}</span>
                ${p.ultimaConferencia ? `<span>Última conferência: ${Utils.fmtData(p.ultimaConferencia)}</span>` : ''}
                ${p.faltam ? `<span class="chip chip-alerta">${p.faltam} falta${p.faltam > 1 ? 'm' : ''}</span>` : ''}
              </div>
              <div class="prot-progresso-linha">${barra(p, 'Progresso da pasta documental')}</div>
            </div>
          </li>`;
        }).join('')}
      </ul>`;
    ligarNormas(area);
    area.querySelectorAll('[data-criar-pasta]').forEach(btn => {
      btn.onclick = async () => {
        const escola = dados.escolasObj.find(e => e.id === btn.dataset.criarPasta);
        btn.disabled = true;
        try {
          const pasta = await criarPasta(escola);
          Utils.toast('Pasta documental criada.');
          abertoPastaId = pasta.id;
          render(box);
        } catch (err) { Utils.erro(err); btn.disabled = false; }
      };
    });
    area.querySelectorAll('[data-acao="abrir-pasta"]').forEach(el => {
      const abrir = () => { abertoPastaId = el.closest('.item').dataset.id; render(box); };
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) abrir(); });
    });
  };

  const render = async box => {
    await carregar();
    box.innerHTML = `
      <div class="cabecalho"><h1>Regulação</h1></div>
      <div class="abas" role="tablist">
        <button role="tab" data-aba="visita" class="${aba === 'visita' ? 'ativa' : ''}" aria-selected="${aba === 'visita'}">Visita à secretaria (${(dados.visitas || []).length})</button>
        <button role="tab" data-aba="pasta" class="${aba === 'pasta' ? 'ativa' : ''}" aria-selected="${aba === 'pasta'}">Pasta documental</button>
        <button role="tab" data-aba="notificacoes" class="${aba === 'notificacoes' ? 'ativa' : ''}" aria-selected="${aba === 'notificacoes'}">Notificações</button>
        <button role="tab" data-aba="demandas" class="${aba === 'demandas' ? 'ativa' : ''}" aria-selected="${aba === 'demandas'}">Demandas</button>
        <button role="tab" data-aba="calendario-regimento" class="${aba === 'calendario-regimento' ? 'ativa' : ''}" aria-selected="${aba === 'calendario-regimento'}">Calendário/Regimento</button>
        <button role="tab" data-aba="vida-escolar" class="${aba === 'vida-escolar' ? 'ativa' : ''}" aria-selected="${aba === 'vida-escolar'}">Vida escolar</button>
      </div>
      <div id="reg-conteudo"></div>`;
    box.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { aba = b.dataset.aba; render(box); });
    if (aba === 'visita') desenharVisita(box);
    else if (aba === 'pasta') desenharPasta(box);
    else if (aba === 'calendario-regimento') await CalendarioRegimentoVida.renderFluxos(box.querySelector('#reg-conteudo'), dados.escolasObj);
    else if (aba === 'vida-escolar') await CalendarioRegimentoVida.renderVida(box.querySelector('#reg-conteudo'), dados.escolasObj);
    else await NotificacoesDemandas.desenhar(box.querySelector('#reg-conteudo'), aba, {
      escolasObj: dados.escolasObj, visitas: dados.visitas, pastas: dados.pastas
    });
  };

  // Entrada vinda da Gestão à Vista (abrir na origem, sem duplicar)
  const abrirVisita = id => { aba = 'visita'; abertoVisitaId = id; location.hash = '#regulacao'; };
  const abrirPasta = id => { aba = 'pasta'; abertoPastaId = id; location.hash = '#regulacao'; };
  const abrirNotificacoes = id => {
    aba = 'notificacoes';
    if (id) NotificacoesDemandas.abrirNotificacao(id);
    location.hash = '#regulacao';
  };
  const abrirCalendarioRegimento = id => {
    aba = 'calendario-regimento';
    if (id) CalendarioRegimentoVida.abrirFluxo(id);
    location.hash = '#regulacao';
  };
  const abrirVidaEscolar = () => { aba = 'vida-escolar'; location.hash = '#regulacao'; };
  const abrirDemandas = id => {
    aba = 'demandas';
    if (id) NotificacoesDemandas.abrirDemanda(id);
    location.hash = '#regulacao';
  };

  return { render, itensVisita, itensPasta, progressoVisita, progressoPasta, gerarTermo, abrirVisita, abrirPasta, abrirNotificacoes, abrirDemandas, abrirCalendarioRegimento, abrirVidaEscolar };
})();
