// Busca única: notas, pareceres, legislações, modelos, atos das escolas,
// registros do E-Docs e documentos gerados. Pergunta reconhecida em
// português (Etapa 4) ganha resposta direta com dados reais primeiro;
// a busca textual continua logo abaixo.
const Busca = (() => {
  const VALIDADE_MS = 60000;      // reaproveita os dados carregados por 1 minuto
  const POR_GRUPO = 8;            // resultados mostrados por grupo, antes de "ver todos"

  let consulta = '';
  let grupoAtivo = '';
  let dados = null;
  let carregadoEm = 0;

  // Ignora acentos e maiúsculas sem mudar o tamanho do texto (para destacar no original)
  const dobrar = s => String(s ?? '').split('').map(c => (c.normalize('NFD')[0] ?? c).toLowerCase()).join('');

  const GRUPOS = [
    {
      id: 'notas', rotulo: 'Notas', icone: 'bi-journal-text',
      campos: n => ({
        titulo: n.titulo,
        corpo: [n.conteudo, ...(n.audios ?? []).map(a => a.transcricao)].filter(Boolean).join('\n'),
        extra: n.escolas?.nome
      })
    },
    {
      id: 'pareceres', rotulo: 'Pareceres', icone: 'bi-file-earmark-text',
      campos: p => ({ titulo: p.titulo, corpo: p.observacao, extra: `${p.tema} ${p.escolas?.nome ?? ''} ${p.nome_arquivo}` })
    },
    {
      id: 'legislacoes', rotulo: 'Legislações', icone: 'bi-bank',
      campos: l => ({ titulo: l.titulo, corpo: l.ementa, extra: `${l.tipo} ${l.numero ?? ''} ${l.ano ?? ''} ${l.tema ?? ''} ${l.nome_arquivo} ${l.vigencia === 'historica' ? 'histórica historica não vigente' : ''}` })
    },
    {
      id: 'modelos', rotulo: 'Modelos', icone: 'bi-files',
      campos: m => ({ titulo: m.titulo, corpo: m.descricao, extra: `${m.categoria} ${m.nome_arquivo}` })
    },
    {
      id: 'atos', rotulo: 'Atos das escolas', icone: 'bi-award',
      campos: a => ({ titulo: a.ato, corpo: a.observacoes, extra: `${a.escola} ${a.municipio ?? ''} ${a.natureza ?? ''} ${a.modalidade ?? ''} ${a.alerta ?? ''} ${a._superadoPor ? `superado por ${a._superadoPor}` : ''}` })
    },
    {
      id: 'edocs', rotulo: 'E-Docs', icone: 'bi-archive',
      campos: e => ({ titulo: e.nome_arquivo || `${e.tipo} ${e.numero}`, corpo: '', extra: `${e.tipo} ${e.numero} ${e.escolas?.nome ?? ''}` })
    },
    {
      id: 'gerados', rotulo: 'Gerados', icone: 'bi-file-earmark-arrow-up',
      campos: g => ({ titulo: g.nome_arquivo || `${g.tipo} — ${g.escola_nome}`, corpo: '', extra: `${g.tipo} ${g.escola_nome} ${g.codigo_edocs ?? ''} ${g.status_edocs}` })
    }
  ];

  const carregar = async (forcar = false) => {
    if (!forcar && dados && Date.now() - carregadoEm < VALIDADE_MS) return dados;
    const respostas = await Promise.all([
      Db.client.from('notas').select(Notas.SELECAO).order('updated_at', { ascending: false }),
      Db.client.from('pareceres').select('*, escolas(nome)').order('data_documento', { ascending: false }),
      Db.client.from('legislacoes').select('*').order('ano', { ascending: false, nullsFirst: false }),
      Db.client.from('modelos').select('*').order('titulo'),
      Db.client.from('atos_autorizativos').select('*').order('escola'),
      Db.client.from('edocs').select('*, escolas(nome)').order('created_at', { ascending: false }),
      Db.client.from('documentos_gerados').select('*').order('gerado_em', { ascending: false })
    ]);
    respostas.forEach(r => { if (r.error) throw r.error; });
    const atos = respostas[4].data;
    atos.forEach(a => { a._superadoPor = Renovacoes.superadoPor(a, atos)?.ato ?? null; });
    dados = { notas: respostas[0].data, pareceres: respostas[1].data, legislacoes: respostas[2].data, modelos: respostas[3].data, atos, edocs: respostas[5].data, gerados: respostas[6].data };
    carregadoEm = Date.now();
    return dados;
  };

  // Todos os termos precisam aparecer; título pesa mais que o resto
  const pontuar = (grupo, reg, termos) => {
    const c = grupo.campos(reg);
    const t = dobrar(c.titulo), b = dobrar(c.corpo), x = dobrar(c.extra);
    let pontos = 0;
    for (const termo of termos) {
      const noTitulo = t.includes(termo), noResto = b.includes(termo) || x.includes(termo);
      if (!noTitulo && !noResto) return 0;
      pontos += (noTitulo ? 3 : 0) + (noResto ? 1 : 0);
    }
    return pontos;
  };

  const buscar = (base, termos) => Object.fromEntries(GRUPOS.map(g => [
    g.id,
    base[g.id].map(reg => ({ reg, pontos: pontuar(g, reg, termos) })).filter(r => r.pontos > 0)
      .sort((a, b) => b.pontos - a.pontos).map(r => r.reg)
  ]));

  const destacar = (texto, termos) => {
    const t = String(texto ?? '');
    const f = dobrar(t);
    const marcado = new Array(t.length).fill(false);
    for (const termo of termos) {
      let i = f.indexOf(termo);
      while (i !== -1) {
        marcado.fill(true, i, i + termo.length);
        i = f.indexOf(termo, i + termo.length);
      }
    }
    let saida = '', aberto = false;
    for (let i = 0; i < t.length; i++) {
      if (marcado[i] && !aberto) { saida += '<mark>'; aberto = true; }
      if (!marcado[i] && aberto) { saida += '</mark>'; aberto = false; }
      saida += Utils.esc(t[i]);
    }
    return aberto ? `${saida}</mark>` : saida;
  };

  // Trecho do texto em volta do primeiro termo encontrado
  const trecho = (texto, termos) => {
    const t = String(texto ?? '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    const f = dobrar(t);
    let pos = -1;
    for (const termo of termos) {
      const i = f.indexOf(termo);
      if (i !== -1 && (pos === -1 || i < pos)) pos = i;
    }
    if (pos === -1) return t.length > 140 ? `${t.slice(0, 140)}…` : t;
    const ini = Math.max(0, pos - 50), fim = Math.min(t.length, pos + 110);
    return `${ini > 0 ? '…' : ''}${t.slice(ini, fim)}${fim < t.length ? '…' : ''}`;
  };

  const linha = (g, reg, termos) => {
    const c = g.campos(reg);
    const titulo = destacar(c.titulo, termos);
    const resumo = c.corpo ? `<div class="snippet">${destacar(trecho(c.corpo, termos), termos)}</div>` : '';
    if (g.id === 'notas') {
      return `
        <li class="item resultado" data-g="notas" data-id="${reg.id}">
          <div class="item-corpo" role="button" tabindex="0">
            <div class="item-titulo">${titulo}</div>
            <div class="item-meta">
              ${reg.escolas ? `<span>${Utils.esc(Utils.escolaCurta(reg.escolas.nome))}</span>` : ''}
              ${reg.agendamentos ? `<span><i class="bi bi-calendar-event"></i> Visita ${Utils.fmtData(reg.agendamentos.data).slice(0, 5)}</span>` : ''}
              <span>${Utils.fmtData(reg.updated_at.slice(0, 10))}</span>
            </div>
            ${resumo}
          </div>
        </li>`;
    }
    const meta = {
      pareceres: `<span class="chip chip-tipo">${Utils.esc(reg.tema)}</span><span>${Utils.esc(Utils.escolaCurta(reg.escolas?.nome))}</span><span>${Utils.fmtData(reg.data_documento)}</span>`,
      legislacoes: `<span class="chip chip-tipo">${Utils.esc(`${reg.tipo}${reg.numero ? ` nº ${reg.numero}` : ''}${reg.ano ? `/${reg.ano}` : ''}`)}</span>${reg.vigencia === 'historica' ? '<span class="chip chip-historica" title="Legislação histórica: não está mais em vigor">Histórica</span>' : ''}${reg.tema ? `<span>${Utils.esc(reg.tema)}</span>` : ''}`,
      modelos: `<span class="chip chip-tipo">${Utils.esc(reg.categoria)}</span><span>${Utils.esc(reg.nome_arquivo)}</span>`,
      atos: `<span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(reg.escola))}</span>${reg._superadoPor ? '<span class="chip chip-historica" title="Ato histórico, já renovado por ato posterior vigente">Superado</span>' : ''}${reg.modalidade ? `<span>${Utils.esc(reg.modalidade)}</span>` : ''}${reg.vencimento ? `<span>Vencimento: ${Utils.esc(reg.vencimento)}</span>` : ''}`,
      edocs: `<span class="chip chip-tipo">${Utils.esc(reg.tipo)}</span><span>${Utils.esc(reg.numero)}</span>${reg.escolas ? `<span>${Utils.esc(Utils.escolaCurta(reg.escolas.nome))}</span>` : ''}`,
      gerados: `<span class="chip chip-tipo">${Utils.esc(reg.tipo)}</span><span>${Utils.esc(Utils.escolaCurta(reg.escola_nome))}</span><span>${reg.status_edocs === 'encontrado' ? `E-Docs ${Utils.esc(reg.codigo_edocs ?? '')}` : reg.status_edocs === 'aguardando' ? 'Aguardando E-Docs' : 'Não localizado no E-Docs'}</span>`
    }[g.id];
    return `
      <li class="item resultado" data-g="${g.id}" data-id="${reg.id}">
        <div class="item-corpo" role="button" tabindex="0">
          <div class="item-titulo">${titulo}</div>
          <div class="item-meta">${meta}</div>
          ${resumo}
        </div>
        ${['pareceres', 'legislacoes', 'modelos'].includes(g.id) ? Drive.botoesHtml(reg.titulo) : ''}
      </li>`;
  };

  // ---------- Busca que entende pergunta (Etapa 4) ----------
  // Sem IA externa: reconhece perguntas frequentes em português (com
  // ou sem acento/"?") e responde com os mesmos dados da Central de
  // prazos (Prazos.coletar — ato superado fora, demanda sigilosa só
  // como contagem) mais consultas seguras extras para processos,
  // demandas e tarefas. Não reconhecendo, a busca textual segue como
  // antes; reconhecendo, a resposta vem primeiro e a busca textual
  // continua logo abaixo.
  const MESES_PERGUNTA = {
    janeiro: 0, jan: 0, fevereiro: 1, fev: 1, marco: 2, mar: 2, abril: 3, abr: 3,
    maio: 4, mai: 4, junho: 5, jun: 5, julho: 6, jul: 6, agosto: 7, ago: 7,
    setembro: 8, set: 8, outubro: 9, out: 9, novembro: 10, nov: 10, dezembro: 11, dez: 11
  };
  const TIPOS_PERGUNTA = {
    ato: ['Atos', 'bi-award'], renovacao: ['Renovações', 'bi-arrow-repeat'],
    tarefa: ['Tarefas', 'bi-check2-square'], visita: ['Visitas', 'bi-calendar-event'],
    demanda: ['Demandas', 'bi-inbox'], calendario: ['Calendário', 'bi-calendar3'],
    documento: ['E-Docs', 'bi-file-earmark-arrow-up'],
    notificacao: ['Notificações', 'bi-envelope-exclamation'],
    protocolo: ['Protocolo', 'bi-clipboard2-check'],
    auditoria: ['Auditoria', 'bi-search'], fluxo: ['Calendário/regimento', 'bi-calendar3']
  };
  // O que "vence": prazos de verdade. Visita é compromisso e documento
  // aguardando E-Docs tem data de geração, não de vencimento — fora.
  const TIPOS_VENCIMENTO = ['ato', 'renovacao', 'tarefa', 'demanda', 'notificacao', 'calendario'];
  const DEMANDA_ABERTA = ['recebida', 'em_analise', 'aguardando_escola', 'aguardando_sedu'];
  const POR_RESPOSTA = 8;

  const normalizarPergunta = s => String(s ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[?!.…,;:()"']/g, ' ').replace(/-/g, ' ')
    .replace(/\s+/g, ' ').trim();

  const isoDe = (ano, mes, dia) => Utils.paraISO(new Date(ano, mes, dia, 12));
  const somarDias = (iso, n) => {
    const d = Utils.paraData(iso); d.setDate(d.getDate() + n); return Utils.paraISO(d);
  };
  // Semana de segunda a domingo que contém a data
  const semanaDe = iso => {
    const d = Utils.paraData(iso);
    const seg = somarDias(iso, -((d.getDay() + 6) % 7));
    return { de: seg, ate: somarDias(seg, 6) };
  };
  const rotuloPeriodo = (de, ate) =>
    `${Utils.fmtData(de)} a ${Utils.fmtData(ate)}`;

  // Período citado na pergunta (ano, mês, este mês, esta semana…)
  const periodoDaPergunta = (q, hoje) => {
    const anoHoje = Number(hoje.slice(0, 4)), mesHoje = Number(hoje.slice(5, 7)) - 1;
    const anoCit = q.match(/\b(20\d{2})\b/);
    const mesCit = Object.keys(MESES_PERGUNTA)
      .find(m => new RegExp(`\\b${m}\\b`).test(q));
    if (mesCit !== undefined) {
      const mes = MESES_PERGUNTA[mesCit];
      // Mês sem ano: o próximo que ainda vem (ou o atual)
      const ano = anoCit ? Number(anoCit[1]) : (mes < mesHoje ? anoHoje + 1 : anoHoje);
      const de = isoDe(ano, mes, 1), ate = isoDe(ano, mes + 1, 0);
      return { de, ate, rotulo: `em ${Utils.MESES[mes]} de ${ano}` };
    }
    if (anoCit) {
      const ano = Number(anoCit[1]);
      return { de: `${ano}-01-01`, ate: `${ano}-12-31`, rotulo: `em ${ano}` };
    }
    if (/\b(este|esse|no) mes\b|\bmes atual\b/.test(q)) {
      return { de: isoDe(anoHoje, mesHoje, 1), ate: isoDe(anoHoje, mesHoje + 1, 0),
        rotulo: `este mês (${Utils.MESES[mesHoje]} de ${anoHoje})` };
    }
    if (/\bmes que vem\b|\bproximo mes\b/.test(q)) {
      const de = isoDe(anoHoje, mesHoje + 1, 1), ate = isoDe(anoHoje, mesHoje + 2, 0);
      return { de, ate, rotulo: `no mês que vem (${Utils.MESES[Number(de.slice(5, 7)) - 1]} de ${de.slice(0, 4)})` };
    }
    if (/\bsemana que vem\b|\bproxima semana\b/.test(q)) {
      const s = semanaDe(somarDias(hoje, 7));
      return { ...s, rotulo: `na semana que vem (${rotuloPeriodo(s.de, s.ate)})` };
    }
    if (/\b(esta|essa) semana\b|\bsemana atual\b/.test(q)) {
      const s = semanaDe(hoje);
      return { ...s, rotulo: `esta semana (${rotuloPeriodo(s.de, s.ate)})` };
    }
    const diasCit = q.match(/\b(?:proximos?|em|nos proximos|dentro de)\s+(7|15|30|60|90)\s+dias\b/);
    if (diasCit) {
      const n = Number(diasCit[1]);
      return { de: hoje, ate: somarDias(hoje, n), rotulo: `nos próximos ${n} dias` };
    }
    if (/\bamanha\b/.test(q)) {
      const d = somarDias(hoje, 1);
      return { de: d, ate: d, rotulo: `amanhã (${Utils.fmtData(d)})` };
    }
    if (/\bhoje\b/.test(q)) return { de: hoje, ate: hoje, rotulo: 'hoje' };
    return null;
  };

  // Reconhece a pergunta; null = busca textual comum
  const interpretar = (texto, hoje = Utils.hojeISO()) => {
    const q = normalizarPergunta(texto);
    if (q.length < 3) return null;
    const periodo = periodoDaPergunta(q, hoje);

    if (/\be ?docs\b/.test(q) && /(aguardando|esperando|pendente|falta|localizar|nao localizado)/.test(q)) {
      return { tipo: 'edocs' };
    }
    if (/\bdemandas?\b/.test(q)) {
      return { tipo: 'demandas', vencidas: /(vencid|atrasad)/.test(q) };
    }
    if (/\bprocessos?\b/.test(q) && /(aberto|aberta|andamento|pendente|quais|quantos|lista)/.test(q)) {
      return { tipo: 'processos' };
    }
    if (/\batos?\b/.test(q) && /(vencid|atrasad)/.test(q)) {
      return { tipo: /\bescolas?\b/.test(q) ? 'escolasAtoVencido' : 'atosVencidos' };
    }
    if (/\btarefas?\b/.test(q)) {
      if (/(vencid|atrasad)/.test(q)) return { tipo: 'tarefas', filtro: 'vencidas' };
      if (periodo) return { tipo: 'tarefas', filtro: 'periodo', periodo };
      return { tipo: 'tarefas', filtro: 'abertas' };
    }
    if (/\b(visitas?|agenda|compromissos?)\b/.test(q)) {
      return { tipo: 'visitas', periodo };
    }
    if (/(proximos? vencimentos?|vencimentos? proximos?|vence primeiro|vence antes|qual.*vence|o que vence$)/.test(q)
        && !periodo) {
      return { tipo: 'proximos' };
    }
    if (/(vencid|atrasad|venceu|venceram)/.test(q) && !/\bvence\b/.test(q.replace(/vencid\w*/g, ''))) {
      return { tipo: 'vencidos' };
    }
    if (/\b(vence|vencem|vencimento|vencimentos|prazo|prazos)\b/.test(q)) {
      if (periodo) return { tipo: 'vencePeriodo', periodo };
      return { tipo: 'proximos' };
    }
    return null;
  };

  // Dados extras (só quando a pergunta precisa): processos, demandas
  // e tarefas. Sigilosa: a consulta busca só o prazo, como na Central
  // de prazos — assunto/escola/descrição nem saem do banco.
  let extrasCache = null, extrasEm = 0;
  const carregarExtras = async () => {
    if (extrasCache && Date.now() - extrasEm < VALIDADE_MS) return extrasCache;
    const falhas = [];
    const fonte = async (nome, fn) => {
      try { return await fn(); }
      catch (e) { console.error(nome, e); falhas.push(nome); return []; }
    };
    const buscar = async (tabela, colunas, ajustar) => {
      let consultaDb = Db.client.from(tabela).select(colunas);
      if (ajustar) consultaDb = ajustar(consultaDb);
      const { data, error } = await consultaDb;
      if (error) throw error;
      return data || [];
    };
    const [renovacoes, protocolos, auditorias, notificacoes, demandas, sigilosas, fluxos, tarefas] =
      await Promise.all([
        fonte('renovações', () => buscar('renovacoes',
          'id, titulo, escola, status, vencimento_data, janela_protocolo, codigo_edocs')),
        fonte('protocolo', () => buscar('protocolo_acompanhamentos',
          'id, escola, titulo, status, vencimento_data, janela_protocolo, codigo_edocs')),
        fonte('auditorias', () => buscar('auditorias_atos',
          'id, escola, titulo, status, data_auditoria')),
        fonte('notificações', () => buscar('notificacoes_nao_conformidade',
          'id, escola, titulo, status, prazo')),
        fonte('demandas', () => buscar('demandas_especificas',
          'id, assunto, escola, situacao, prazo_resposta, data_recebimento',
          c => c.neq('sigilo', 'sigiloso').in('situacao', DEMANDA_ABERTA))),
        fonte('demandas sigilosas', () => buscar('demandas_especificas',
          'prazo_resposta',
          c => c.eq('sigilo', 'sigiloso').in('situacao', DEMANDA_ABERTA))),
        fonte('calendário/regimento', () => buscar('aprovacoes_calendario_regimento',
          'id, tipo, escola, titulo, situacao, prazo, ano_letivo')),
        fonte('tarefas', () => buscar('tarefas', '*, escolas(nome)',
          c => c.eq('status', 'pendente')))
      ]);
    extrasCache = { renovacoes, protocolos, auditorias, notificacoes, demandas,
      sigilosas, fluxos, tarefas, falhas };
    extrasEm = Date.now();
    return extrasCache;
  };

  const diasEntre = (iso, hoje) =>
    Math.round((Utils.paraData(iso) - Utils.paraData(hoje)) / 864e5);
  const relativoPergunta = (iso, hoje) => {
    const d = diasEntre(iso, hoje);
    if (d < 0) return `vencido há ${-d} ${-d === 1 ? 'dia' : 'dias'}`;
    if (d === 0) return 'hoje';
    if (d === 1) return 'amanhã';
    return `em ${d} dias`;
  };
  const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

  // Item da Central de prazos → cartão da resposta (sigilosa vira
  // contagem agregada em agregarSigilosasPergunta)
  const cartaoPrazo = i => ({
    tipo: i.tipo, data: i.data, titulo: i.titulo, detalhe: i.detalhe || '',
    escolaNome: i.escolaNome || null, destino: i.destino, destinoId: i.destinoId || null,
    sigilosa: !!i.sigilosa, aguardando: !!i.aguardando, representa: 1
  });
  const agregarSigilosasPergunta = cartoes => {
    const sig = cartoes.filter(c => c.sigilosa);
    if (!sig.length) return cartoes;
    const resto = cartoes.filter(c => !c.sigilosa);
    const comPrazo = sig.map(c => c.data).filter(Boolean).sort();
    resto.push({
      tipo: 'demanda', data: comPrazo[0] || null, sigilosa: true, destino: 'demandas',
      titulo: `${plural(sig.length, 'demanda sigilosa', 'demandas sigilosas')}`,
      detalhe: 'Contagem genérica — detalhes só em Regulação → Demandas',
      escolaNome: null, representa: sig.length
    });
    return resto.sort((a, b) =>
      String(a.data || '9999-12-31').localeCompare(String(b.data || '9999-12-31')));
  };
  const detalheTipos = cartoes => {
    const cont = {};
    cartoes.forEach(c => { cont[c.tipo] = (cont[c.tipo] || 0) + (c.representa || 1); });
    return Object.entries(cont)
      .map(([t, n]) => `${n} ${(TIPOS_PERGUNTA[t]?.[0] || t).toLowerCase()}`)
      .join(' · ');
  };

  // Monta a resposta (puro/testável): intenção + itens da Central de
  // prazos + extras + base da busca textual (atos p/ agrupar escola)
  const responder = (intencao, prazos, extras, base, hoje = Utils.hojeISO()) => {
    const vencimentos = (prazos || [])
      .filter(i => TIPOS_VENCIMENTO.includes(i.tipo)).map(cartaoPrazo);
    const porData = (a, b) =>
      String(a.data || '9999-12-31').localeCompare(String(b.data || '9999-12-31'));
    const totalDe = cartoes => cartoes.reduce((s, c) => s + (c.representa || 1), 0);
    const resposta = (titulo, resumo, cartoes, verTudo) => ({
      titulo, resumo, cartoes: agregarSigilosasPergunta(cartoes),
      total: totalDe(cartoes), verTudo
    });
    const verPrazos = { rotulo: 'Ver na Central de prazos', destino: 'prazos' };

    if (intencao.tipo === 'vencePeriodo') {
      const { de, ate, rotulo } = intencao.periodo;
      const lista = vencimentos.filter(c => c.data >= de && c.data <= ate).sort(porData);
      const total = totalDe(lista);
      return resposta(`O que vence ${rotulo}`,
        total ? `${plural(total, 'prazo vence', 'prazos vencem')} ${rotulo}: ${detalheTipos(lista)}.`
              : `Nada vence ${rotulo}. Nenhum ato, renovação, tarefa, demanda, notificação ou marco de calendário com vencimento nesse período.`,
        lista, verPrazos);
    }
    if (intencao.tipo === 'vencidos') {
      const lista = vencimentos.filter(c => c.data < hoje).sort(porData);
      const total = totalDe(lista);
      const aguardando = (prazos || []).filter(i => i.tipo === 'documento').length;
      return resposta('O que está vencido',
        total ? `${plural(total, 'prazo vencido', 'prazos vencidos')}: ${detalheTipos(lista)}.${aguardando ? ` Além disso, ${plural(aguardando, 'documento aguarda', 'documentos aguardam')} E-Docs.` : ''}`
              : `Nada está vencido.${aguardando ? ` Só ${plural(aguardando, 'documento aguarda', 'documentos aguardam')} E-Docs.` : ''}`,
        lista, verPrazos);
    }
    if (intencao.tipo === 'proximos') {
      const lista = vencimentos.filter(c => c.data >= hoje).sort(porData);
      const vencidos = vencimentos.filter(c => c.data < hoje).length;
      const primeiro = lista.find(c => !c.sigilosa) || lista[0];
      return resposta('Próximos vencimentos',
        lista.length
          ? `O próximo vencimento é ${primeiro.sigilosa ? 'de uma demanda sigilosa' : `“${primeiro.titulo}”`} em ${Utils.fmtData(primeiro.data)} (${relativoPergunta(primeiro.data, hoje)}). São ${plural(totalDe(lista), 'prazo futuro', 'prazos futuros')} no total.${vencidos ? ` Atenção: ${plural(vencidos, 'prazo já vencido', 'prazos já vencidos')}.` : ''}`
          : 'Nenhum vencimento futuro registrado.',
        lista, verPrazos);
    }
    if (intencao.tipo === 'edocs') {
      const lista = (prazos || []).filter(i => i.tipo === 'documento')
        .map(cartaoPrazo).sort(porData);
      return resposta('Aguardando E-Docs',
        lista.length
          ? `${plural(lista.length, 'documento gerado aguarda', 'documentos gerados aguardam')} localização no E-Docs, do mais antigo para o mais novo.`
          : 'Nenhum documento aguardando E-Docs. Tudo que foi gerado já foi localizado.',
        lista, { rotulo: 'Ver em Biblioteca → Gerados', destino: 'gerados' });
    }
    if (intencao.tipo === 'atosVencidos' || intencao.tipo === 'escolasAtoVencido') {
      const atos = (base?.atos || [])
        .filter(a => !Renovacoes.ehSuperado(a, base.atos))
        .map(a => ({ a, venc: Renovacoes.vencimentoDe(a) }))
        .filter(x => x.venc && Utils.paraISO(x.venc.data) < hoje)
        .sort((x, y) => x.venc.data - y.venc.data);
      if (intencao.tipo === 'atosVencidos') {
        const lista = atos.map(({ a, venc }) => ({
          tipo: 'ato', data: Utils.paraISO(venc.data), destino: 'atos', representa: 1,
          titulo: `${Utils.escolaCurta(a.escola)} — ${a.modalidade && a.modalidade !== 'Instituição' ? a.modalidade : (a.natureza || 'Ato autorizativo')}`,
          detalhe: `${a.ato || 'Ato'}${venc.estimado ? ' · vencimento estimado' : ''}`,
          escolaNome: a.escola || null
        }));
        return resposta('Atos vencidos',
          lista.length
            ? `${plural(lista.length, 'ato vencido', 'atos vencidos')} (ato já renovado por ato posterior não entra).`
            : 'Nenhum ato vencido. Ato já renovado por ato posterior não conta como vencido.',
          lista, { rotulo: 'Ver em Biblioteca → Atos das escolas', destino: 'atos' });
      }
      const porEscola = new Map();
      atos.forEach(({ a, venc }) => {
        const nome = a.escola || 'Sem escola';
        if (!porEscola.has(nome)) porEscola.set(nome, []);
        porEscola.get(nome).push({ a, venc });
      });
      const lista = [...porEscola.entries()].map(([nome, itens]) => ({
        tipo: 'ato', data: Utils.paraISO(itens[0].venc.data), destino: 'atos',
        representa: 1, escolaNome: nome,
        titulo: Utils.escolaCurta(nome),
        detalhe: `${plural(itens.length, 'ato vencido', 'atos vencidos')}: ${itens.map(({ a }) => a.modalidade || a.natureza || a.ato).filter(Boolean).join(' · ')}`
      })).sort(porData);
      return resposta('Escolas com ato vencido',
        lista.length
          ? `${plural(lista.length, 'escola tem', 'escolas têm')} ato vencido, somando ${plural(atos.length, 'ato', 'atos')} (ato já renovado por ato posterior não entra).`
          : 'Nenhuma escola com ato vencido. Ato já renovado por ato posterior não conta.',
        lista, { rotulo: 'Ver em Biblioteca → Atos das escolas', destino: 'atos' });
    }
    if (intencao.tipo === 'visitas') {
      const todas = (prazos || []).filter(i => i.tipo === 'visita').map(cartaoPrazo).sort(porData);
      const p = intencao.periodo;
      const lista = p ? todas.filter(c => c.data >= (p.de > hoje ? p.de : hoje) && c.data <= p.ate) : todas;
      const rotulo = p ? p.rotulo : 'daqui para frente';
      return resposta(p ? `Visitas ${rotulo}` : 'Próximas visitas',
        lista.length
          ? `Você tem ${plural(lista.length, 'visita/compromisso', 'visitas/compromissos')} ${rotulo}.`
          : `Nenhuma visita ${rotulo}.`,
        lista, { rotulo: 'Ver na Agenda', destino: 'agenda' });
    }
    if (intencao.tipo === 'tarefas') {
      const pendentes = (typeof Tarefas !== 'undefined' && Tarefas.proximasDaSerie
        ? Tarefas.proximasDaSerie(extras?.tarefas || []) : (extras?.tarefas || []));
      let lista = pendentes.map(t => ({
        tipo: 'tarefa', data: t.prazo || null, titulo: t.titulo, destino: 'tarefas',
        detalhe: t.prioridade === 'alta' ? 'Prioridade alta' : (t.prazo ? '' : 'Sem prazo'),
        escolaNome: t.escolas?.nome || null, representa: 1
      }));
      let titulo, vazio;
      if (intencao.filtro === 'vencidas') {
        lista = lista.filter(c => c.data && c.data < hoje);
        titulo = 'Tarefas vencidas'; vazio = 'Nenhuma tarefa vencida.';
      } else if (intencao.filtro === 'periodo') {
        const { de, ate, rotulo } = intencao.periodo;
        lista = lista.filter(c => c.data && c.data >= de && c.data <= ate);
        titulo = `Tarefas ${rotulo}`; vazio = `Nenhuma tarefa com prazo ${rotulo}.`;
      } else {
        titulo = 'Tarefas abertas'; vazio = 'Nenhuma tarefa aberta.';
      }
      lista.sort(porData);
      return resposta(titulo,
        lista.length ? `${plural(lista.length, 'tarefa', 'tarefas')} — ${titulo.toLowerCase()}.` : vazio,
        lista, { rotulo: 'Ver em Tarefas', destino: 'tarefas' });
    }
    if (intencao.tipo === 'demandas') {
      const normais = (extras?.demandas || []).map(d => ({
        tipo: 'demanda', data: d.prazo_resposta || null, destino: 'demandas',
        destinoId: d.id, titulo: d.assunto || 'Demanda específica',
        detalhe: (typeof NotificacoesDemandas !== 'undefined'
          && NotificacoesDemandas.SITUACOES_DEMANDA[d.situacao]) || d.situacao,
        escolaNome: d.escola || null, representa: 1
      }));
      const sig = (extras?.sigilosas || []).map(d => ({
        tipo: 'demanda', data: d.prazo_resposta || null, sigilosa: true,
        titulo: '', detalhe: '', escolaNome: null, destino: 'demandas', representa: 1
      }));
      let lista = [...normais, ...sig];
      if (intencao.vencidas) lista = lista.filter(c => c.data && c.data < hoje);
      lista.sort(porData);
      const total = totalDe(lista), nSig = lista.filter(c => c.sigilosa).length;
      return resposta(intencao.vencidas ? 'Demandas vencidas' : 'Demandas abertas',
        total
          ? `${plural(total, 'demanda aberta', 'demandas abertas')}${intencao.vencidas ? ' com prazo vencido' : ''}${nSig ? `, sendo ${plural(nSig, 'sigilosa (só contagem)', 'sigilosas (só contagem)')}` : ''}.`
          : intencao.vencidas ? 'Nenhuma demanda aberta com prazo vencido.' : 'Nenhuma demanda aberta.',
        lista, { rotulo: 'Ver em Regulação → Demandas', destino: 'demandas' });
    }
    if (intencao.tipo === 'processos') {
      const cartoes = [];
      (extras?.renovacoes || []).filter(r => !Renovacoes.encerrada(r)).forEach(r => {
        cartoes.push({ tipo: 'renovacao', data: r.vencimento_data || null, destino: 'renovacoes',
          titulo: r.titulo, escolaNome: r.escola || null, representa: 1,
          detalhe: [Renovacoes.rotuloStatus(r.status),
            r.janela_protocolo ? `protocolo: ${r.janela_protocolo}` : '',
            r.codigo_edocs ? `E-Docs ${r.codigo_edocs}` : ''].filter(Boolean).join(' · ') });
      });
      const STATUS_PROTOCOLO = { em_andamento: 'Em andamento', aguardando_escola: 'Aguardando a escola',
        protocolado: 'Protocolado', concluido: 'Concluído', arquivado: 'Arquivado' };
      (extras?.protocolos || []).filter(p => !['concluido', 'arquivado'].includes(p.status))
        .forEach(p => cartoes.push({ tipo: 'protocolo', data: p.vencimento_data || null,
          destino: 'protocolo', titulo: p.titulo, escolaNome: p.escola || null, representa: 1,
          detalhe: [STATUS_PROTOCOLO[p.status] || p.status,
            p.janela_protocolo ? `protocolo: ${p.janela_protocolo}` : '',
            p.codigo_edocs ? `E-Docs ${p.codigo_edocs}` : ''].filter(Boolean).join(' · ') }));
      (extras?.auditorias || [])
        .filter(a => !['concluida', 'concluido', 'arquivada', 'arquivado'].includes(a.status))
        .forEach(a => cartoes.push({ tipo: 'auditoria', data: a.data_auditoria || null,
          destino: 'gestao', titulo: a.titulo, escolaNome: a.escola || null, representa: 1,
          detalhe: a.status === 'em_andamento' ? 'Em andamento' : (a.status || '') }));
      (extras?.notificacoes || []).filter(n => !['resolvida', 'arquivada'].includes(n.status))
        .forEach(n => {
          const st = typeof NotificacoesDemandas !== 'undefined'
            ? NotificacoesDemandas.statusEfetivo(n, hoje) : n.status;
          cartoes.push({ tipo: 'notificacao', data: n.prazo || null, destino: 'notificacoes',
            destinoId: n.id, titulo: n.titulo || `Notificação — ${Utils.escolaCurta(n.escola)}`,
            escolaNome: n.escola || null, representa: 1,
            detalhe: (typeof NotificacoesDemandas !== 'undefined'
              && NotificacoesDemandas.STATUS_NOTIF[st]) || st });
        });
      (extras?.fluxos || []).filter(f => !['aprovado', 'arquivado'].includes(f.situacao))
        .forEach(f => cartoes.push({ tipo: 'fluxo', data: f.prazo || null, destino: 'fluxo',
          destinoId: f.id, escolaNome: f.escola || null, representa: 1,
          titulo: f.titulo || `${Utils.escolaCurta(f.escola)} — ${f.tipo === 'regimento' ? 'regimento' : 'calendário'}${f.ano_letivo ? ` ${f.ano_letivo}` : ''}`,
          detalhe: f.situacao || '' }));
      (extras?.demandas || []).forEach(d => cartoes.push({
        tipo: 'demanda', data: d.prazo_resposta || null, destino: 'demandas', destinoId: d.id,
        titulo: d.assunto || 'Demanda específica', escolaNome: d.escola || null, representa: 1,
        detalhe: (typeof NotificacoesDemandas !== 'undefined'
          && NotificacoesDemandas.SITUACOES_DEMANDA[d.situacao]) || d.situacao }));
      (extras?.sigilosas || []).forEach(d => cartoes.push({
        tipo: 'demanda', data: d.prazo_resposta || null, sigilosa: true, titulo: '',
        detalhe: '', escolaNome: null, destino: 'demandas', representa: 1 }));
      cartoes.sort(porData);
      const total = totalDe(cartoes);
      return resposta('Processos abertos',
        total
          ? `${plural(total, 'processo aberto', 'processos abertos')}: ${detalheTipos(agregarSigilosasPergunta(cartoes))}. Renovações, protocolo, auditorias, notificações, calendário/regimento e demandas (sigilosa só como contagem).`
          : 'Nenhum processo aberto (renovação, protocolo, auditoria, notificação, calendário/regimento ou demanda).',
        cartoes, { rotulo: 'Ver na Gestão à Vista', destino: 'gestao' });
    }
    return null;
  };

  const irParaOrigemPergunta = (destino, id) => {
    if (['atos', 'renovacoes', 'gerados'].includes(destino)) Biblioteca.abrir(destino);
    else if (destino === 'demandas') Regulacao.abrirDemandas(id);
    else if (destino === 'notificacoes') Regulacao.abrirNotificacoes(id);
    else if (destino === 'fluxo') Regulacao.abrirCalendarioRegimento(id);
    else location.hash = `#${destino}`;   // prazos, tarefas, agenda, protocolo, gestao
  };

  const cartaoHtml = (c, hoje) => {
    const [rotulo, icone] = TIPOS_PERGUNTA[c.tipo] || [c.tipo, 'bi-dot'];
    const d = c.data ? diasEntre(c.data, hoje) : null;
    const selo = c.aguardando
      ? '<span class="chip chip-alerta">aguardando E-Docs</span>'
      : c.data ? `<span class="chip${d < 0 ? ' chip-alerta' : d === 0 ? ' chip-destaque' : ''}">${relativoPergunta(c.data, hoje)}</span>` : '';
    const bloco = c.data
      ? `<span class="data-bloco${d < 0 ? ' data-bloco-alerta' : ''}"><strong>${c.data.slice(8, 10)}</strong><span>${Utils.MESES_CURTOS[Number(c.data.slice(5, 7)) - 1]}</span></span>`
      : `<span class="data-bloco"><strong><i class="bi ${icone}"></i></strong><span>${Utils.esc(rotulo)}</span></span>`;
    return `
    <li>
      <button type="button" class="prazo-item pergunta-item${d !== null && d < 0 ? ' prazo-vencido' : d === 0 ? ' prazo-hoje' : ''}"
        data-destino="${Utils.esc(c.destino)}" ${c.destinoId ? `data-destino-id="${Utils.esc(c.destinoId)}"` : ''}
        aria-label="${Utils.esc(c.titulo)}${c.data ? ` — ${relativoPergunta(c.data, hoje)}, ${Utils.fmtData(c.data)}` : ''}. Abrir na origem.">
        ${bloco}
        <span class="prazo-corpo">
          <span class="item-titulo">${Utils.esc(c.titulo)}</span>
          <span class="item-meta">
            <span class="chip chip-tipo"><i class="bi ${icone}"></i> ${rotulo}</span>
            ${c.escolaNome ? `<span>${Utils.esc(Utils.escolaCurta(c.escolaNome))}</span>` : ''}
            ${c.data ? `<span>${Utils.fmtData(c.data)}</span>` : ''}
            ${selo}
            ${c.detalhe ? `<span>${Utils.esc(c.detalhe)}</span>` : ''}
          </span>
        </span>
        <i class="bi bi-chevron-right prazo-seta" aria-hidden="true"></i>
      </button>
    </li>`;
  };

  const respostaHtml = (resp, falhas = []) => {
    const hoje = Utils.hojeISO();
    const mostrar = resp.cartoes.slice(0, POR_RESPOSTA);
    const representados = mostrar.reduce((s, c) => s + (c.representa || 1), 0);
    const restantes = resp.total - representados;
    return `
    <section class="pergunta-resposta" aria-label="Resposta à pergunta">
      <h2 class="secao"><i class="bi bi-chat-left-text"></i> ${Utils.esc(resp.titulo)}
        ${resp.total ? `<span class="contagem">${resp.total}</span>` : ''}</h2>
      <p class="pergunta-resumo">${Utils.esc(resp.resumo)}</p>
      ${falhas.length ? `<p class="aviso-offline">Não foi possível carregar: ${Utils.esc(falhas.join(', '))}. A resposta pode estar incompleta.</p>` : ''}
      ${mostrar.length ? `<ul class="lista prazos-lista">${mostrar.map(c => cartaoHtml(c, hoje)).join('')}</ul>` : ''}
      <div class="pergunta-rodape">
        ${restantes > 0 ? `<button type="button" class="btn btn-light pergunta-mais" data-destino="${Utils.esc(resp.verTudo.destino)}">+ ${restantes} — ${Utils.esc(resp.verTudo.rotulo)}</button>`
          : `<button type="button" class="btn btn-sm btn-link pergunta-ver" data-destino="${Utils.esc(resp.verTudo.destino)}">${Utils.esc(resp.verTudo.rotulo)}</button>`}
      </div>
    </section>`;
  };

  const SUGESTOES = () => {
    const agora = new Date();
    const ano = agora.getMonth() >= 8 ? agora.getFullYear() + 1 : agora.getFullYear();
    return [
      `O que vence em ${ano}?`, 'O que está vencido?', 'Próximos vencimentos',
      'O que está aguardando E-Docs?', 'Quais processos estão abertos?',
      'Quais escolas têm ato vencido?', 'Quais tarefas estão vencidas?',
      'Quais visitas tenho esta semana?', 'Quantas demandas estão abertas?'
    ];
  };

  const render = async view => {
    view.innerHTML = `
      <div class="cabecalho"><h1>Buscar</h1></div>
      <div class="busca-campo">
        <i class="bi bi-search" aria-hidden="true"></i>
        <input id="busca-q" type="search" class="form-control" placeholder="Busque ou pergunte: o que vence em 2027?" autocomplete="off" aria-label="Buscar em tudo ou fazer uma pergunta" value="${Utils.esc(consulta)}">
      </div>
      <div class="pergunta-chips" role="group" aria-label="Perguntas sugeridas">
        ${SUGESTOES().map(s => `<button type="button" class="pergunta-chip" data-pergunta="${Utils.esc(s)}">${Utils.esc(s)}</button>`).join('')}
      </div>
      <div id="busca-corpo"><div class="carregando">Carregando…</div></div>`;

    const campo = view.querySelector('#busca-q');
    const corpo = view.querySelector('#busca-corpo');
    let base;
    try {
      base = await carregar(true);
    } catch (e) {
      console.error(e);
      corpo.innerHTML = `${Utils.vazio('Não foi possível carregar os dados.', 'Verifique a internet e tente de novo.')}<p class="text-center mt-2"><button class="btn btn-light" id="busca-tentar">Tentar de novo</button></p>`;
      corpo.querySelector('#busca-tentar').onclick = () => render(view);
      return;
    }

    const recarregarDados = async () => { dados = null; extrasCache = null; await render(view); };
    let desenhoAtual = 0;

    // Busca textual de sempre (agrupada por tipo); com pergunta
    // reconhecida ela continua logo abaixo da resposta direta
    const htmlTextual = (termos, comTitulo) => {
      const achados = buscar(base, termos);
      const total = GRUPOS.reduce((s, g) => s + achados[g.id].length, 0);
      if (!total) {
        return comTitulo
          ? '<p class="small text-secondary busca-textual-vazia">Na busca textual, nada encontrado para essas palavras.</p>'
          : Utils.vazio('Nada encontrado.', 'Tente outras palavras ou menos termos — ou toque numa pergunta sugerida acima.');
      }
      if (grupoAtivo && !achados[grupoAtivo]?.length) grupoAtivo = '';
      return `
        ${comTitulo ? '<h2 class="secao busca-textual-titulo"><i class="bi bi-search"></i> Busca textual</h2>' : ''}
        <div class="abas" role="tablist">
          <button role="tab" class="${!grupoAtivo ? 'ativa' : ''}" data-grupo="">Tudo <span class="contagem">${total}</span></button>
          ${GRUPOS.filter(g => achados[g.id].length).map(g =>
            `<button role="tab" class="${grupoAtivo === g.id ? 'ativa' : ''}" data-grupo="${g.id}">${g.rotulo} <span class="contagem">${achados[g.id].length}</span></button>`).join('')}
        </div>
        ${GRUPOS.filter(g => achados[g.id].length && (!grupoAtivo || grupoAtivo === g.id)).map(g => {
          const lista = achados[g.id];
          const mostrar = grupoAtivo ? lista : lista.slice(0, POR_GRUPO);
          return `
            <h2 class="secao"><i class="bi ${g.icone}"></i> ${g.rotulo} <span class="contagem">${lista.length}</span></h2>
            <ul class="lista">${mostrar.map(r => linha(g, r, termos)).join('')}</ul>
            ${!grupoAtivo && lista.length > POR_GRUPO ? `<div class="rodape-secao"><span></span><button type="button" class="btn btn-sm btn-link" data-grupo="${g.id}">Ver todos os ${lista.length}</button></div>` : ''}`;
        }).join('')}`;
    };

    const ligarTextual = () => {
      corpo.querySelectorAll('[data-grupo]').forEach(b => b.addEventListener('click', () => { grupoAtivo = b.dataset.grupo; desenhar(); }));
      corpo.querySelectorAll('.resultado').forEach(li => {
        const grupo = li.dataset.g;
        const reg = base[grupo].find(x => x.id === li.dataset.id);
        const corpoItem = li.querySelector('.item-corpo');
        const abrir = () => {
          if (grupo === 'notas') Notas.abrir(reg, recarregarDados);
          else if (grupo === 'pareceres') location.hash = '#pareceres';
          else if (['legislacoes', 'modelos', 'atos', 'edocs', 'gerados'].includes(grupo)) Biblioteca.abrir(grupo);
          else Drive.ver(reg.drive_file_id, reg.mime_type, reg.nome_arquivo).catch(Utils.erro);
        };
        corpoItem.addEventListener('click', abrir);
        corpoItem.addEventListener('keydown', e => { if (e.key === 'Enter') abrir(); });
        if (['pareceres', 'legislacoes', 'modelos'].includes(grupo)) {
          const extra = grupo === 'legislacoes' && reg.vigencia === 'historica'
            ? { texto: `Histórica (não vigente) — ${reg.tipo}${reg.numero ? ` nº ${reg.numero}` : ''}${reg.ano ? `/${reg.ano}` : ''}` }
            : undefined;
          Drive.ligarBotoes(li, reg, extra);
        }
      });
    };

    const ligarResposta = caixa => {
      caixa.querySelectorAll('[data-destino]').forEach(b => {
        b.addEventListener('click', () => irParaOrigemPergunta(b.dataset.destino, b.dataset.destinoId));
      });
    };

    const desenhar = async () => {
      const meuDesenho = ++desenhoAtual;
      const termos = dobrar(consulta).split(/\s+/).filter(Boolean);
      if (consulta.trim().length < 2) {
        corpo.innerHTML = Utils.vazio('Digite pelo menos 2 letras — ou toque numa pergunta.',
          `Procura em ${base.notas.length} notas, ${base.pareceres.length} pareceres, ${base.legislacoes.length} legislações, ${base.modelos.length} modelos, ${base.atos.length} atos, ${base.edocs.length} registros do E-Docs e ${base.gerados.length} documentos gerados. Perguntas como “o que vence em 2027?” ganham resposta direta.`);
        return;
      }
      const intencao = interpretar(consulta);
      if (!intencao) {
        corpo.innerHTML = htmlTextual(termos, false);
        ligarTextual();
        return;
      }
      corpo.innerHTML = `<div id="pergunta-caixa"><div class="carregando">Respondendo…</div></div>`
        + htmlTextual(termos, true);
      ligarTextual();
      const caixa = corpo.querySelector('#pergunta-caixa');
      try {
        const precisaExtras = ['processos', 'demandas', 'tarefas'].includes(intencao.tipo);
        const [prazos, extras] = await Promise.all([
          typeof Prazos !== 'undefined' ? Prazos.coletar() : Promise.resolve([]),
          precisaExtras ? carregarExtras() : Promise.resolve(null)
        ]);
        if (meuDesenho !== desenhoAtual || !caixa.isConnected) return;
        const resp = responder(intencao, prazos, extras, base);
        caixa.innerHTML = resp
          ? respostaHtml(resp, extras?.falhas || [])
          : '<p class="small text-secondary">Não consegui montar a resposta; a busca textual segue abaixo.</p>';
        ligarResposta(caixa);
      } catch (e) {
        console.error(e);
        if (meuDesenho !== desenhoAtual || !caixa.isConnected) return;
        caixa.innerHTML = '<p class="aviso-offline">Não foi possível montar a resposta agora. A busca textual segue abaixo.</p>';
      }
    };

    view.querySelectorAll('.pergunta-chip').forEach(b => {
      b.addEventListener('click', () => {
        consulta = b.dataset.pergunta;
        campo.value = consulta;
        grupoAtivo = '';
        desenhar();
      });
    });

    let espera;
    campo.addEventListener('input', () => {
      consulta = campo.value;
      clearTimeout(espera);
      espera = setTimeout(desenhar, 150);
    });
    desenhar();
    campo.focus();
  };

  // interpretar/responder expostos para teste (funções puras)
  return { render, interpretar, responder };
})();
