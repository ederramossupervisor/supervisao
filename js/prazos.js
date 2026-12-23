// Central de prazos única: linha do tempo com vencidos e próximos
// 7/30/90 dias, reunindo o que já existe nas outras telas — vencimento
// de atos (superados fora, mesma regra de renovacoes.js), renovações
// abertas, tarefas, visitas/agenda, demandas, marcos do calendário e
// fluxos de calendário/regimento, documentos aguardando E-Docs e
// notificações de não conformidade sem resposta. Nada é duplicado no
// banco: cada item aponta para a tela de origem. Demanda sigilosa
// entra só como contagem genérica — a consulta nem busca assunto,
// escola ou descrição dela, e a lista mostra um item agregado.
// Status que não geram urgência ficam fora: renovação aguardando
// início/concluída/cancelada/arquivada, tarefa concluída, visita
// cancelada ou passada, demanda respondida/concluída/arquivada,
// notificação em rascunho/respondida/resolvida/arquivada.
const Prazos = (() => {
  const TIPOS = {
    ato:         { rotulo: 'Atos',        icone: 'bi-award' },
    renovacao:   { rotulo: 'Renovações',  icone: 'bi-arrow-repeat' },
    tarefa:      { rotulo: 'Tarefas',     icone: 'bi-check2-square' },
    visita:      { rotulo: 'Visitas',     icone: 'bi-calendar-event' },
    demanda:     { rotulo: 'Demandas',    icone: 'bi-inbox' },
    calendario:  { rotulo: 'Calendário',  icone: 'bi-calendar3' },
    documento:   { rotulo: 'E-Docs',      icone: 'bi-file-earmark-arrow-up' },
    notificacao: { rotulo: 'Notificações', icone: 'bi-envelope-exclamation' }
  };
  const JANELAS = [7, 30, 90];

  let janela = 30;
  let filtroTipo = '';
  let filtroEscola = '';   // '' = todas, '__sem__' = sem escola/geral, senão id da escola
  let nomeEscolaFiltro = '';
  let itens = [];
  let falhas = [];

  const dias = iso => Math.round((Utils.paraData(iso) - Utils.paraData(Utils.hojeISO())) / 864e5);
  const dobrar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const relativo = iso => {
    const d = dias(iso);
    if (d < 0) return `vencido há ${-d} ${-d === 1 ? 'dia' : 'dias'}`;
    if (d === 0) return 'hoje';
    if (d === 1) return 'amanhã';
    return `em ${d} dias`;
  };

  // ---------- Coleta (cada fonte falha sozinha) ----------
  const fonte = async (nome, fn) => {
    try { return await fn(); }
    catch (e) { console.error(nome, e); falhas.push(nome); return []; }
  };

  const atos = () => fonte('atos', async () => {
    const { data, error } = await Db.client.from('atos_autorizativos').select('*');
    if (error) throw error;
    return data
      .filter(a => !Renovacoes.ehSuperado(a, data))
      .map(a => ({ a, venc: Renovacoes.vencimentoDe(a) }))
      .filter(x => x.venc)
      .map(({ a, venc }) => ({
        tipo: 'ato', data: Utils.paraISO(venc.data),
        titulo: `${Utils.escolaCurta(a.escola)} — ${a.modalidade && a.modalidade !== 'Instituição' ? a.modalidade : (a.natureza || 'Ato autorizativo')}`,
        detalhe: `${a.ato || 'Ato'}${venc.estimado ? ' · vencimento estimado' : ''}`,
        escolaNome: a.escola || null, escolaId: a.escola_id || null, destino: 'atos'
      }));
  });

  const renovacoes = () => fonte('renovações', async () => {
    const { data, error } = await Db.client.from('renovacoes').select('*');
    if (error) throw error;
    const itensRen = [];
    for (const r of data) {
      if (Renovacoes.encerrada(r) || r.status === 'aguardando_inicio') continue;
      const etapas = Array.isArray(r.etapas) ? r.etapas : [];
      const proxima = etapas
        .filter(e => e.status !== 'concluida' && e.status !== 'feita' && e.data)
        .sort((x, y) => x.data.localeCompare(y.data))[0];
      let dataItem = null, detalhe = Renovacoes.rotuloStatus(r.status);
      if (proxima) {
        dataItem = proxima.data;
        detalhe = `${proxima.titulo} · ${detalhe}`;
      } else if (r.janela_protocolo) {
        const [mesNome, ano] = String(r.janela_protocolo).split('/');
        if (ano) {
          dataItem = Utils.paraISO(new Date(+ano, mesNome === 'abril' ? 3 : 9, 1, 12));
          detalhe = `Janela de protocolo: ${r.janela_protocolo} · ${detalhe}`;
        }
      }
      if (!dataItem && r.vencimento_data) {
        dataItem = r.vencimento_data;
        detalhe = `Vencimento do ato · ${detalhe}`;
      }
      if (!dataItem) continue;
      itensRen.push({
        tipo: 'renovacao', data: dataItem, titulo: r.titulo, detalhe,
        escolaNome: r.escola || null, escolaId: r.escola_id || null, destino: 'renovacoes'
      });
    }
    return itensRen;
  });

  const tarefas = () => fonte('tarefas', async () => {
    const { data, error } = await Db.client.from('tarefas')
      .select('*, escolas(nome)').eq('status', 'pendente');
    if (error) throw error;
    const lista = typeof Tarefas !== 'undefined' && Tarefas.proximasDaSerie
      ? Tarefas.proximasDaSerie(data) : data;
    return lista.filter(t => t.prazo).map(t => ({
      tipo: 'tarefa', data: t.prazo, titulo: t.titulo,
      detalhe: t.prioridade === 'alta' ? 'Prioridade alta' : '',
      escolaNome: t.escolas?.nome || null, escolaId: t.escola_id || null, destino: 'tarefas'
    }));
  });

  const visitas = () => fonte('visitas', async () => {
    const hoje = Utils.hojeISO();
    const { data, error } = await Db.client.from('agendamentos')
      .select('*, escolas(nome)').eq('cancelado', false).gte('data', hoje);
    if (error) throw error;
    return data.filter(a => a.data >= hoje).map(a => ({
      tipo: 'visita', data: a.data,
      titulo: a.escolas?.nome ? Utils.escolaCurta(a.escolas.nome) : (a.finalidade || 'Compromisso'),
      detalhe: [a.hora_inicio ? `${Utils.fmtHora(a.hora_inicio)}${a.hora_fim ? ` às ${Utils.fmtHora(a.hora_fim)}` : ''}` : '',
        a.escolas?.nome ? a.finalidade : ''].filter(Boolean).join(' · '),
      escolaNome: a.escolas?.nome || null, escolaId: a.escola_id || null, destino: 'agenda'
    }));
  });

  const demandas = () => fonte('demandas', async () => {
    const abertas = ['recebida', 'em_analise', 'aguardando_escola', 'aguardando_sedu'];
    // Sigilosas: a consulta busca só o prazo — assunto, escola e
    // descrição nem saem do banco para esta tela.
    const [normais, sigilosas] = await Promise.all([
      Db.client.from('demandas_especificas')
        .select('id, assunto, escola, situacao, prazo_resposta')
        .in('situacao', abertas).neq('sigilo', 'sigiloso'),
      Db.client.from('demandas_especificas')
        .select('prazo_resposta')
        .in('situacao', abertas).eq('sigilo', 'sigiloso')
    ]);
    if (normais.error) throw normais.error;
    if (sigilosas.error) throw sigilosas.error;
    return [
      ...normais.data.filter(d => d.prazo_resposta).map(d => ({
        tipo: 'demanda', data: d.prazo_resposta, titulo: d.assunto || 'Demanda específica',
        detalhe: 'Prazo de resposta',
        escolaNome: d.escola || null, escolaId: null, destino: 'demandas', destinoId: d.id
      })),
      ...sigilosas.data.filter(d => d.prazo_resposta).map(d => ({
        tipo: 'demanda', data: d.prazo_resposta, titulo: '', detalhe: '',
        escolaNome: null, escolaId: null, destino: 'demandas', sigilosa: true
      }))
    ];
  });

  const calendario = () => fonte('calendário', async () => {
    const hoje = Utils.hojeISO();
    const [marcos, fluxos] = await Promise.all([
      Db.client.from('calendario_marcos').select('titulo, data_inicio, data_fim, modalidade, confirmado'),
      Db.client.from('aprovacoes_calendario_regimento')
        .select('id, tipo, escola, situacao, prazo, ano_letivo')
        .in('situacao', ['em_elaboracao', 'aguardando_escola', 'em_analise', 'em_diligencia'])
    ]);
    if (marcos.error) throw marcos.error;
    const itensCal = marcos.data
      .filter(m => (m.data_fim ?? m.data_inicio) >= hoje)
      .map(m => {
        const emCurso = m.data_inicio < hoje;
        const periodo = !m.data_fim || m.data_fim === m.data_inicio
          ? Utils.fmtData(m.data_inicio)
          : `${Utils.fmtData(m.data_inicio)} a ${Utils.fmtData(m.data_fim)}`;
        return {
          tipo: 'calendario', data: emCurso ? hoje : m.data_inicio, titulo: m.titulo,
          detalhe: `${emCurso ? 'Em curso · ' : ''}${periodo}${m.confirmado ? '' : ' · a confirmar'}`,
          escolaNome: null, escolaId: null, destino: 'calendario'
        };
      });
    if (!fluxos.error) {
      itensCal.push(...fluxos.data.filter(f => f.prazo).map(f => ({
        tipo: 'calendario', data: f.prazo,
        titulo: `${Utils.escolaCurta(f.escola)} — ${f.tipo === 'regimento' ? 'regimento' : 'calendário'}${f.ano_letivo ? ` ${f.ano_letivo}` : ''}`,
        detalhe: 'Fluxo de aprovação com prazo',
        escolaNome: f.escola || null, escolaId: null, destino: 'fluxo', destinoId: f.id
      })));
    }
    return itensCal;
  });

  const documentos = () => fonte('documentos', async () => {
    const { data, error } = await Db.client.from('documentos_gerados')
      .select('tipo, escola_nome, gerado_em').eq('status_edocs', 'aguardando');
    if (error) throw error;
    return data.filter(g => g.gerado_em).map(g => {
      const dataGerado = String(g.gerado_em).slice(0, 10);
      const espera = -dias(dataGerado);
      return {
        tipo: 'documento', data: dataGerado,
        titulo: `${g.tipo || 'Documento'}${g.escola_nome ? ` — ${Utils.escolaCurta(g.escola_nome)}` : ''}`,
        detalhe: espera > 0
          ? `Aguardando E-Docs há ${espera} ${espera === 1 ? 'dia' : 'dias'} (gerado em ${Utils.fmtData(dataGerado)})`
          : 'Aguardando E-Docs (gerado hoje)',
        escolaNome: g.escola_nome || null, escolaId: null, destino: 'gerados', aguardando: true
      };
    });
  });

  const notificacoes = () => fonte('notificações', async () => {
    const { data, error } = await Db.client.from('notificacoes_nao_conformidade')
      .select('id, escola, status, prazo')
      .in('status', ['enviada', 'vencida_sem_resposta']);
    if (error) throw error;
    return data.filter(n => n.prazo).map(n => ({
      tipo: 'notificacao', data: n.prazo,
      titulo: `Notificação — ${Utils.escolaCurta(n.escola)}`,
      detalhe: dias(n.prazo) < 0 ? 'Prazo vencido sem resposta registrada' : 'Aguardando resposta da direção',
      escolaNome: n.escola || null, escolaId: null, destino: 'notificacoes', destinoId: n.id
    }));
  });

  const coletar = async () => {
    falhas = [];
    const partes = await Promise.all(
      [atos, renovacoes, tarefas, visitas, demandas, calendario, documentos, notificacoes]
        .map(fn => fn()));
    itens = partes.flat().sort((x, y) => x.data.localeCompare(y.data));
    return itens;
  };

  // Resumo enxuto para o atalho na tela Hoje (vencidos/aguardando e
  // próximos 30 dias). Falha de fonte não derruba a Hoje.
  const resumo = async () => {
    const lista = await coletar();
    return {
      vencidos: lista.filter(i => dias(i.data) < 0).length,
      proximos30: lista.filter(i => { const d = dias(i.data); return d >= 0 && d <= 30; }).length
    };
  };

  // ---------- Filtros e contadores ----------
  const casaEscola = (item, nomeSelecionada) => {
    if (!filtroEscola) return true;
    if (filtroEscola === '__sem__') return !item.escolaNome && !item.escolaId;
    if (item.escolaId) return item.escolaId === filtroEscola;
    if (!item.escolaNome || !nomeSelecionada) return false;
    return dobrar(item.escolaNome) === dobrar(nomeSelecionada)
      || dobrar(Utils.escolaCurta(item.escolaNome)) === dobrar(Utils.escolaCurta(nomeSelecionada));
  };

  const naJanela = (item, jan) => dias(item.data) <= jan;   // vencidos sempre entram

  const filtrar = (jan, nomeSelecionada, { comTipo = true } = {}) => itens.filter(i =>
    naJanela(i, jan) && casaEscola(i, nomeSelecionada) && (!comTipo || !filtroTipo || i.tipo === filtroTipo));

  // Sigilosas viram um único item genérico com a contagem, datado
  // pelo prazo mais próximo entre as que passaram nos filtros.
  const agregarSigilosas = lista => {
    const sig = lista.filter(i => i.sigilosa);
    if (!sig.length) return lista;
    const resto = lista.filter(i => !i.sigilosa);
    const agregado = {
      tipo: 'demanda', data: sig[0].data, sigilosa: true, destino: 'demandas',
      titulo: `${sig.length} ${sig.length > 1 ? 'demandas sigilosas' : 'demanda sigilosa'} com prazo`,
      detalhe: 'Contagem genérica — detalhes só em Regulação → Demandas',
      escolaNome: null, escolaId: null
    };
    return [...resto, agregado].sort((x, y) => x.data.localeCompare(y.data));
  };

  const grupoDe = item => {
    const d = dias(item.data);
    if (d < 0) return 'vencidos';
    if (d === 0) return 'hoje';
    if (d <= 7) return 'semana';
    return 'depois';
  };
  const GRUPOS = [
    ['vencidos', 'Vencidos e aguardando'],
    ['hoje', 'Hoje'],
    ['semana', 'Esta semana'],
    ['depois', 'Depois']
  ];

  const itemHtml = item => {
    const d = dias(item.data);
    const classe = d < 0 ? ' prazo-vencido' : d === 0 ? ' prazo-hoje' : '';
    const selo = item.aguardando
      ? `<span class="chip chip-alerta">aguardando E-Docs</span>`
      : `<span class="chip${d < 0 ? ' chip-alerta' : d === 0 ? ' chip-destaque' : ''}">${relativo(item.data)}</span>`;
    return `
    <li>
      <button type="button" class="prazo-item${classe}" data-destino="${item.destino}"
        ${item.destinoId ? `data-destino-id="${Utils.esc(item.destinoId)}"` : ''}
        aria-label="${Utils.esc(item.titulo)} — ${relativo(item.data)}, ${Utils.fmtData(item.data)}. Abrir na origem.">
        <span class="data-bloco${d < 0 ? ' data-bloco-alerta' : ''}"><strong>${item.data.slice(8, 10)}</strong><span>${Utils.MESES_CURTOS[Number(item.data.slice(5, 7)) - 1]}</span></span>
        <span class="prazo-corpo">
          <span class="item-titulo">${Utils.esc(item.titulo)}</span>
          <span class="item-meta">
            <span class="chip chip-tipo"><i class="bi ${TIPOS[item.tipo].icone}"></i> ${TIPOS[item.tipo].rotulo}</span>
            ${item.escolaNome ? `<span>${Utils.esc(Utils.escolaCurta(item.escolaNome))}</span>` : ''}
            <span>${Utils.fmtData(item.data)}</span>
            ${selo}
            ${item.detalhe ? `<span>${Utils.esc(item.detalhe)}</span>` : ''}
          </span>
        </span>
        <i class="bi bi-chevron-right prazo-seta" aria-hidden="true"></i>
      </button>
    </li>`;
  };

  const irParaOrigem = (destino, id) => {
    if (destino === 'atos') Biblioteca.abrir('atos');
    else if (destino === 'renovacoes') Biblioteca.abrir('renovacoes');
    else if (destino === 'gerados') Biblioteca.abrir('gerados');
    else if (destino === 'demandas') Regulacao.abrirDemandas(id);
    else if (destino === 'notificacoes') Regulacao.abrirNotificacoes(id);
    else if (destino === 'fluxo') Regulacao.abrirCalendarioRegimento(id);
    else location.hash = `#${destino}`;   // tarefas, agenda, calendario
  };

  const render = async view => {
    await coletar();
    desenhar(view);
  };

  const desenhar = view => {
    const nomeSelecionada = nomeEscolaFiltro;

    const lista = agregarSigilosas(filtrar(janela, nomeSelecionada));
    const baseTipo = filtrar(janela, nomeSelecionada, { comTipo: false });
    const contTipo = {};
    baseTipo.forEach(i => { contTipo[i.tipo] = (contTipo[i.tipo] || 0) + 1; });

    const gruposHtml = GRUPOS.map(([id, rotulo]) => {
      const doGrupo = lista.filter(i => grupoDe(i) === id);
      if (!doGrupo.length) return '';
      return `<h2 class="secao">${rotulo} <span class="contagem">${doGrupo.length}</span></h2>
        <ul class="lista prazos-lista">${doGrupo.map(itemHtml).join('')}</ul>`;
    }).join('');

    view.innerHTML = `
      <div class="cabecalho"><h1>Central de prazos</h1><a class="btn btn-light" href="#resumo"><i class="bi bi-journal-check"></i> Resumo da semana</a></div>
      <p class="small text-secondary">Vencidos e próximos prazos de atos, renovações, tarefas, visitas, demandas, calendário, documentos aguardando E-Docs e notificações — toque num item para abrir a tela de origem. Demanda sigilosa aparece só como contagem.</p>
      ${falhas.length ? `<p class="aviso-offline">Não foi possível carregar: ${Utils.esc(falhas.join(', '))}. O restante está atualizado.</p>` : ''}
      <div class="prazos-janela" role="group" aria-label="Janela de prazos">
        ${JANELAS.map(j => `
          <button type="button" data-janela="${j}" class="${j === janela ? 'ativa' : ''}" aria-pressed="${j === janela}">
            ${j} dias <span class="prazos-cont">${filtrar(j, nomeSelecionada).length}</span>
          </button>`).join('')}
      </div>
      <p class="small text-secondary prazos-legenda">A janela conta os vencidos mais os próximos dias escolhidos.</p>
      <div class="prazos-filtros">
        <div>
          <label class="form-label" for="prazos-escola">Escola</label>
          <select id="prazos-escola" class="form-select">
            ${App.opcoesEscolas(filtroEscola === '__sem__' ? '' : filtroEscola, 'Todas as escolas')}
            <option value="__sem__" ${filtroEscola === '__sem__' ? 'selected' : ''}>Sem escola / geral</option>
          </select>
        </div>
      </div>
      <div class="prazos-tipos" role="group" aria-label="Filtrar por tipo">
        <button type="button" data-tipo="" class="prazo-chip${!filtroTipo ? ' ativa' : ''}" aria-pressed="${!filtroTipo}">Todos <span class="prazos-cont">${baseTipo.length}</span></button>
        ${Object.entries(TIPOS).map(([id, t]) => `
          <button type="button" data-tipo="${id}" class="prazo-chip${filtroTipo === id ? ' ativa' : ''}" aria-pressed="${filtroTipo === id}">
            <i class="bi ${t.icone}"></i> ${t.rotulo} <span class="prazos-cont">${contTipo[id] || 0}</span>
          </button>`).join('')}
      </div>
      ${lista.length ? gruposHtml : Utils.vazio('Nenhum prazo nesta janela.', 'Troque a janela ou limpe os filtros de escola e tipo.')}`;

    view.querySelectorAll('[data-janela]').forEach(b => {
      b.onclick = () => { janela = +b.dataset.janela; desenhar(view); };
    });
    view.querySelectorAll('[data-tipo]').forEach(b => {
      b.onclick = () => { filtroTipo = b.dataset.tipo; desenhar(view); };
    });
    view.querySelector('#prazos-escola').onchange = e => {
      filtroEscola = e.target.value;
      nomeEscolaFiltro = filtroEscola && filtroEscola !== '__sem__'
        ? (e.target.selectedOptions?.[0]?.textContent ?? '') : '';
      desenhar(view);
    };
    view.querySelectorAll('.prazo-item').forEach(b => {
      b.onclick = () => irParaOrigem(b.dataset.destino, b.dataset.destinoId);
    });
  };

  return { render, resumo, coletar };
})();
