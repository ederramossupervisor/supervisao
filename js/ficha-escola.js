// Ficha da escola em PDF (Etapa 2): resumo de uma página gerado no
// cliente a partir dos mesmos dados da página Escolas (atos com a
// regra de ato superado de renovacoes.js, renovações, visitas,
// tarefas, documentos aguardando E-Docs) mais processos abertos de
// protocolo, auditorias, notificações e demandas NÃO sigilosas.
// Demanda sigilosa nunca é buscada para a ficha: a consulta filtra
// sigilo <> 'sigiloso' e só traz campos de resumo, então nada dela
// (escola, assunto, descrição) pode vazar para o documento.
// Sem biblioteca nova: a ficha abre em prévia na tela e o botão
// "Imprimir / salvar PDF" usa a impressão do navegador (@media print
// em css/style.css mostra só a ficha, em A4), que no celular salva
// como PDF/compartilha e no computador imprime.
const FichaEscola = (() => {
  const dobrar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const mesmoNome = (a, b) => {
    const x = dobrar(Utils.escolaCurta(a)), y = dobrar(Utils.escolaCurta(b));
    return x && y && (x === y || x.includes(y) || y.includes(x));
  };
  const esc = Utils.esc;

  const STATUS_PROTOCOLO = {
    em_andamento: 'Em andamento', aguardando_escola: 'Aguardando a escola',
    protocolado: 'Protocolado', concluido: 'Concluído', arquivado: 'Arquivado'
  };

  // Fontes extras da ficha; cada uma falha sozinha (tabela ausente ou
  // sem permissão não derruba a ficha, só omite aquela parte).
  const carregarExtras = async escola => {
    const fonte = async fn => { try { return await fn(); } catch (e) { console.error('ficha', e); return []; } };
    const daEscola = lista => (lista || []).filter(x =>
      (x.escola_id && escola.id && x.escola_id === escola.id) || mesmoNome(x.escola, escola.nome));
    const [protocolos, auditorias, notificacoes, demandas] = await Promise.all([
      fonte(async () => {
        const { data, error } = await Db.client.from('protocolo_acompanhamentos')
          .select('id, escola_id, escola, titulo, status, vencimento_data, janela_protocolo, codigo_edocs, itens');
        if (error) throw error;
        return daEscola(data).filter(p => !['concluido', 'arquivado'].includes(p.status));
      }),
      fonte(async () => {
        const { data, error } = await Db.client.from('auditorias_atos')
          .select('id, escola_id, escola, titulo, status, data_auditoria, itens');
        if (error) throw error;
        return daEscola(data).filter(a => !['concluida', 'concluido', 'arquivada', 'arquivado'].includes(a.status));
      }),
      fonte(async () => {
        const { data, error } = await Db.client.from('notificacoes_nao_conformidade')
          .select('id, escola, titulo, status, prazo');
        if (error) throw error;
        return daEscola(data).filter(n => !['resolvida', 'arquivada'].includes(n.status));
      }),
      fonte(async () => {
        // Sigilosas fora já na consulta: nem assunto nem escola delas
        // saem do banco para a ficha.
        const { data, error } = await Db.client.from('demandas_especificas')
          .select('id, assunto, escola, situacao, prazo_resposta')
          .neq('sigilo', 'sigiloso')
          .in('situacao', ['recebida', 'em_analise', 'aguardando_escola', 'aguardando_sedu']);
        if (error) throw error;
        return daEscola(data);
      })
    ]);
    return { protocolos, auditorias, notificacoes, demandas };
  };

  const progressoItens = itens => {
    const lista = Array.isArray(itens) ? itens : [];
    const feitas = lista.filter(i => i.feito || i.status === 'concluida' || i.status === 'feita' || i.situacao === 'conferido').length;
    return lista.length ? `${feitas} de ${lista.length} itens` : '';
  };

  const linha = (titulo, meta, alerta = false) =>
    `<li${alerta ? ' class="ficha-alerta"' : ''}><strong>${esc(titulo)}</strong>${meta ? ` <span>${esc(meta)}</span>` : ''}</li>`;

  const secao = (titulo, itens, vazio) => `
    <section class="ficha-secao">
      <h2>${esc(titulo)}</h2>
      ${itens.length ? `<ul>${itens.join('')}</ul>` : `<p class="ficha-vazio">${esc(vazio)}</p>`}
    </section>`;

  // Monta o HTML da ficha (puro, testável): escola + dados já
  // carregados pela página Escolas + extras. Uma página A4: listas
  // com teto e "+N" quando excedem.
  const montarHtml = (escola, d, extras = {}, agora = new Date()) => {
    const hoje = Utils.paraISO(agora);
    const atos = d.atos || [];
    const vigentes = atos.filter(a => !Renovacoes.ehSuperado(a, atos));
    const superados = atos.length - vigentes.length;
    const atosOrdenados = vigentes
      .map(a => ({ a, venc: Renovacoes.vencimentoDe(a) }))
      .sort((x, y) => (x.venc ? x.venc.data : new Date(864e13)) - (y.venc ? y.venc.data : new Date(864e13)));

    const municipio = escola.municipio || atos.find(a => a.municipio)?.municipio || '';
    const ofertas = [...new Set(vigentes.map(a => a.modalidade).filter(m => m && m !== 'Instituição'))];
    const basicos = [
      municipio ? `Município: ${municipio}` : '',
      escola.tempo_integral ? 'Tempo integral' : '',
      escola.prioritaria ? 'Escola prioritária' : '',
      ofertas.length ? `Ofertas com ato vigente: ${ofertas.join(' · ')}` : ''
    ].filter(Boolean);

    const itensAtos = atosOrdenados.slice(0, 8).map(({ a, venc }) => {
      const dias = venc ? Renovacoes.diasAte(venc.data) : null;
      const situacao = !venc ? 'sem vencimento registrado'
        : dias < 0 ? `VENCIDO há ${-dias} dias (${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ', estimado' : ''})`
        : `vigente até ${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ' (estimado)' : ''} · ${dias} dias`;
      return linha(`${a.modalidade ?? a.natureza ?? 'Ato'} — ${a.ato}`, situacao, dias !== null && dias <= 365);
    });
    if (atosOrdenados.length > 8) itensAtos.push(linha(`+ ${atosOrdenados.length - 8} ato(s) vigente(s)`, 'detalhe na página da escola'));
    if (superados) itensAtos.push(linha(`${superados} ato(s) superado(s)`, 'histórico, já renovado(s) por ato posterior — fora dos alertas'));

    const processos = [];
    (d.renovacoes || []).filter(r => !Renovacoes.encerrada(r)).forEach(r => {
      const etapas = Array.isArray(r.etapas) ? r.etapas : [];
      const feitas = etapas.filter(e => e.status === 'concluida' || e.status === 'feita').length;
      processos.push(linha(`Renovação — ${r.titulo}`,
        [Renovacoes.rotuloStatus(r.status), etapas.length ? `${feitas} de ${etapas.length} etapas` : '',
         r.janela_protocolo ? `protocolo: ${r.janela_protocolo}` : '',
         r.codigo_edocs ? `E-Docs ${r.codigo_edocs}` : ''].filter(Boolean).join(' · ')));
    });
    (extras.protocolos || []).forEach(p => processos.push(linha(`Protocolo — ${p.titulo}`,
      [STATUS_PROTOCOLO[p.status] || p.status, progressoItens(p.itens),
       p.janela_protocolo ? `protocolo: ${p.janela_protocolo}` : '',
       p.vencimento_data ? `vencimento ${Utils.fmtData(p.vencimento_data)}` : '',
       p.codigo_edocs ? `E-Docs ${p.codigo_edocs}` : ''].filter(Boolean).join(' · '))));
    (extras.auditorias || []).forEach(a => processos.push(linha(`Auditoria — ${a.titulo}`,
      [a.status === 'em_andamento' ? 'Em andamento' : a.status, progressoItens(a.itens),
       a.data_auditoria ? Utils.fmtData(a.data_auditoria) : ''].filter(Boolean).join(' · '))));
    (extras.notificacoes || []).forEach(n => {
      const st = typeof NotificacoesDemandas !== 'undefined'
        ? NotificacoesDemandas.statusEfetivo(n, hoje) : n.status;
      const rotulo = typeof NotificacoesDemandas !== 'undefined'
        ? (NotificacoesDemandas.STATUS_NOTIF[st] || st) : st;
      processos.push(linha(`Notificação — ${n.titulo}`,
        [rotulo, n.prazo ? `prazo ${Utils.fmtData(n.prazo)}` : ''].filter(Boolean).join(' · '),
        st === 'vencida_sem_resposta'));
    });
    (extras.demandas || []).forEach(dm => {
      const rotulo = typeof NotificacoesDemandas !== 'undefined'
        ? (NotificacoesDemandas.SITUACOES_DEMANDA[dm.situacao] || dm.situacao) : dm.situacao;
      processos.push(linha(`Demanda — ${dm.assunto || 'Demanda específica'}`,
        [rotulo, dm.prazo_resposta ? `resposta até ${Utils.fmtData(dm.prazo_resposta)}` : ''].filter(Boolean).join(' · '),
        !!dm.prazo_resposta && dm.prazo_resposta < hoje));
    });

    const visitas = d.visitas || [];
    const passadas = visitas.filter(v => v.data < hoje).slice(0, 4);
    const proximas = visitas.filter(v => v.data >= hoje).sort((x, y) => x.data.localeCompare(y.data)).slice(0, 2);
    const itensVisitas = [
      ...proximas.map(v => linha(`Próxima visita: ${Utils.fmtData(v.data)}${v.hora_inicio ? ` às ${Utils.fmtHora(v.hora_inicio)}` : ''}`, v.finalidade || '')),
      ...passadas.map(v => linha(Utils.fmtData(v.data), v.finalidade || 'Visita'))
    ];

    const pendencias = [];
    atosOrdenados.filter(({ venc }) => venc && Renovacoes.diasAte(venc.data) <= 365).forEach(({ a, venc }) => {
      const dias = Renovacoes.diasAte(venc.data);
      pendencias.push({ ordem: dias, html: linha(
        `${a.modalidade ?? a.ato}: ${dias < 0 ? `vencido há ${-dias} dias` : `vence em ${dias} dias`}`,
        `protocolar renovação em ${Renovacoes.janelaIdeal(venc.data).rotulo}`, true) });
    });
    (d.tarefas || []).filter(t => t.status === 'pendente')
      .sort((x, y) => String(x.prazo ?? '9999').localeCompare(String(y.prazo ?? '9999')))
      .slice(0, 5).forEach(t => pendencias.push({
        ordem: t.prazo ? Math.round((Utils.paraData(t.prazo) - Utils.paraData(hoje)) / 864e5) : 9999,
        html: linha(`Tarefa — ${t.titulo}`, t.prazo ? `prazo ${Utils.fmtData(t.prazo)}` : 'sem prazo', !!t.prazo && t.prazo < hoje)
      }));
    (d.gerados || []).filter(g => g.status_edocs === 'aguardando').slice(0, 3).forEach(g =>
      pendencias.push({ ordem: -1, html: linha(`Documento aguardando E-Docs — ${g.tipo}`,
        g.gerado_em ? `gerado em ${Utils.fmtData(String(g.gerado_em).slice(0, 10))}` : '', true) }));
    pendencias.sort((x, y) => x.ordem - y.ordem);

    const geradaEm = `${Utils.fmtData(hoje)} às ${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
    return `
    <article class="ficha" id="ficha-escola">
      <header class="ficha-cabecalho">
        <p class="ficha-selo">Supervisão escolar · SRE Afonso Cláudio</p>
        <h1>${esc(escola.nome)}</h1>
        ${basicos.length ? `<p class="ficha-basicos">${basicos.map(esc).join(' &nbsp;·&nbsp; ')}</p>` : ''}
      </header>
      ${secao('Atos vigentes e vencimentos', itensAtos, 'Nenhum ato autorizativo registrado para esta escola.')}
      ${secao('Processos abertos', processos.slice(0, 8).concat(
        processos.length > 8 ? [linha(`+ ${processos.length - 8} processo(s) aberto(s)`, 'detalhe nas telas de origem')] : []),
        'Nenhum processo aberto (renovação, protocolo, auditoria, notificação ou demanda).')}
      ${secao('Visitas', itensVisitas, 'Nenhuma visita registrada.')}
      ${secao('Pendências principais', pendencias.slice(0, 6).map(p => p.html),
        'Sem pendências principais no momento.')}
      <footer class="ficha-rodape">Ficha gerada em ${geradaEm} a partir do supervisao. Confira os atos e prazos nas telas de origem antes de protocolar.</footer>
    </article>`;
  };

  const fechar = () => document.getElementById('ficha-overlay')?.remove();

  // Prévia em tela cheia com a ficha e as ações; imprimir mostra só
  // a ficha (CSS @media print), então "salvar como PDF" do navegador
  // gera o documento de uma página.
  const abrir = async (escola, dados) => {
    fechar();
    const overlay = document.createElement('div');
    overlay.id = 'ficha-overlay';
    overlay.className = 'ficha-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `Ficha da escola ${escola.nome}`);
    overlay.innerHTML = `
      <div class="ficha-barra">
        <button type="button" class="btn btn-light" id="ficha-fechar"><i class="bi bi-arrow-left"></i> Voltar</button>
        <button type="button" class="btn btn-primary" id="ficha-imprimir"><i class="bi bi-file-earmark-pdf"></i> Imprimir / salvar PDF</button>
      </div>
      <div class="ficha-corpo"><div class="carregando">Montando a ficha…</div></div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('ficha-aberta');
    const sair = () => { fechar(); document.body.classList.remove('ficha-aberta'); };
    overlay.querySelector('#ficha-fechar').onclick = sair;
    overlay.querySelector('#ficha-imprimir').onclick = () => window.print();
    overlay.querySelector('#ficha-fechar').focus();
    try {
      const extras = await carregarExtras(escola);
      if (!document.body.contains(overlay)) return;
      overlay.querySelector('.ficha-corpo').innerHTML = montarHtml(escola, dados, extras);
    } catch (e) {
      console.error(e);
      if (document.body.contains(overlay)) {
        overlay.querySelector('.ficha-corpo').innerHTML =
          '<p class="ficha-vazio">Não foi possível montar a ficha agora. Volte e tente de novo.</p>';
      }
    }
  };

  return { abrir, montarHtml, carregarExtras };
})();
