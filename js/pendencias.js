// Painel de pendências da tela inicial: reúne, com contadores e itens
// clicáveis, o que pede atenção — atos vencendo, renovações, documentos
// gerados aguardando E-Docs, CadEJA, tarefas vencidas/de hoje e visitas
// da semana. Cada bloco falha sozinho sem derrubar a tela Hoje.
const Pendencias = (() => {
  const MAX_ITENS = 4;

  const dias = iso => Renovacoes.diasAte(Utils.paraData(iso));

  // Cada fonte devolve { html, total, urgente }: a tela Hoje usa o total
  // no contador/resumo e o urgente (ato vencido ou tarefa atrasada) para
  // o selo e para nascer com o bloco aberto.
  const bloco = (icone, titulo, total, itens, acao, urgente = false) => {
    if (!total) return { html: '', total: 0, urgente: false };
    return { total, urgente, html: `
      <div class="pend-bloco">
        <button type="button" class="pend-cab" data-pend="${acao}">
          <span><i class="bi ${icone}"></i> ${titulo}</span>
          <span class="chip chip-alerta">${total}</span>
        </button>
        ${itens.slice(0, MAX_ITENS).map(i => `<div class="pend-item">${i}</div>`).join('')}
        ${total > MAX_ITENS ? `<div class="pend-item pend-mais">e mais ${total - MAX_ITENS}…</div>` : ''}
      </div>` };
  };

  const atos = async () => {
    const { data, error } = await Db.client.from('atos_autorizativos').select('*');
    if (error) throw error;
    const itens = data
      .filter(a => !Renovacoes.ehSuperado(a, data))
      .map(a => ({ a, venc: Renovacoes.vencimentoDe(a) }))
      .filter(x => x.venc)
      .map(x => ({ ...x, d: Renovacoes.diasAte(x.venc.data) }))
      .filter(x => x.d <= 365)
      .sort((x, y) => x.d - y.d);
    return bloco('bi-award', 'Atos vencidos ou vencendo em 12 meses', itens.length,
      itens.map(({ a, venc, d }) =>
        `<strong>${Utils.esc(Utils.escolaCurta(a.escola))}</strong> — ${Utils.esc(a.modalidade ?? a.ato)}: ${d < 0 ? `<span class="texto-alerta">vencido há ${-d} dias</span>` : `vence em ${d} dias`} (${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ', estimado' : ''})`),
      'atos', itens.some(x => x.d < 0));
  };

  const renovacoes = async () => {
    const { data, error } = await Db.client.from('renovacoes').select('*').neq('status', 'concluida');
    if (error) throw error;
    const linhas = [];
    for (const r of data) {
      const etapas = Array.isArray(r.etapas) ? r.etapas : [];
      const pendentes = etapas.filter(e => e.status !== 'concluida' && e.status !== 'feita');
      const comData = pendentes.filter(e => e.data).map(e => ({ e, d: dias(e.data) })).sort((x, y) => x.d - y.d);
      const proxima = comData[0];
      if (proxima && proxima.d <= 60) {
        linhas.push({ d: proxima.d, html: `<strong>${Utils.esc(Utils.escolaCurta(r.escola))}</strong> — ${Utils.esc(proxima.e.titulo)}: ${proxima.d < 0 ? `<span class="texto-alerta">venceu há ${-proxima.d} dias</span>` : `em ${proxima.d} dias`} (${Utils.fmtData(proxima.e.data)})` });
      } else if (pendentes.length) {
        linhas.push({ d: 9999, html: `<strong>${Utils.esc(Utils.escolaCurta(r.escola))}</strong> — ${Utils.esc(r.titulo)}: ${pendentes.length} de ${etapas.length} etapas pendentes${r.janela_protocolo ? ` · protocolo em ${Utils.esc(r.janela_protocolo)}` : ''}` });
      }
    }
    linhas.sort((x, y) => x.d - y.d);
    return bloco('bi-arrow-repeat', 'Renovações em andamento', linhas.length, linhas.map(l => l.html), 'renovacoes');
  };

  const gerados = async () => {
    const { data, error } = await Db.client.from('documentos_gerados')
      .select('tipo, escola_nome, gerado_em').eq('status_edocs', 'aguardando')
      .order('gerado_em', { ascending: false });
    if (error) throw error;
    return bloco('bi-file-earmark-arrow-up', 'Documentos gerados aguardando E-Docs', data.length,
      data.map(g => `${Utils.esc(g.tipo)} — ${Utils.esc(Utils.escolaCurta(g.escola_nome))} · gerado em ${Utils.fmtData(String(g.gerado_em).slice(0, 10))}`),
      'gerados');
  };

  const cadeja = async () => {
    const { data, error } = await Db.client.from('cadeja_encaminhamentos')
      .select('status, municipio, escola_nome, enviado_em').in('status', ['pendente', 'enviado']);
    if (error) throw error;
    const pendentes = data.filter(c => c.status === 'pendente');
    const semResposta = data.filter(c => c.status === 'enviado');
    const itens = [];
    if (pendentes.length) itens.push(`${pendentes.length} demanda${pendentes.length > 1 ? 's' : ''} aguardando envio à escola`);
    if (semResposta.length) itens.push(`${semResposta.length} encaminhamento${semResposta.length > 1 ? 's' : ''} aguardando resposta da escola`);
    return bloco('bi-mortarboard', 'CadEJA', data.length, itens, 'cadeja');
  };

  const tarefas = async () => {
    const hoje = Utils.hojeISO();
    const { data, error } = await Db.client.from('tarefas')
      .select('titulo, prazo, escolas(nome)').eq('status', 'pendente').not('prazo', 'is', null)
      .lte('prazo', hoje).order('prazo');
    if (error) throw error;
    const vencidas = data.filter(t => t.prazo < hoje);
    const deHoje = data.filter(t => t.prazo === hoje);
    const itens = [
      ...vencidas.slice(0, 3).map(t => `<span class="texto-alerta">Vencida em ${Utils.fmtData(t.prazo)}</span> — ${Utils.esc(t.titulo)}`),
      ...deHoje.slice(0, 2).map(t => `Hoje — ${Utils.esc(t.titulo)}`)
    ];
    return bloco('bi-check2-square', `Tarefas vencidas ou de hoje`, data.length, itens, 'tarefas', vencidas.length > 0);
  };

  const visitas = async () => {
    const hoje = Utils.hojeISO();
    const fim = Utils.paraISO(new Date(Date.now() + 7 * 864e5));
    const { data, error } = await Db.client.from('agendamentos')
      .select('data, hora_inicio, finalidade, escolas(nome)')
      .eq('cancelado', false).gte('data', hoje).lte('data', fim)
      .order('data').order('hora_inicio');
    if (error) throw error;
    return bloco('bi-calendar-event', 'Visitas nos próximos 7 dias', data.length,
      data.map(a => `${Utils.dataRelativa(a.data)}${a.hora_inicio ? `, ${Utils.fmtHora(a.hora_inicio)}` : ''} — <strong>${Utils.esc(Utils.escolaCurta(a.escolas?.nome))}</strong>${a.finalidade ? ` · ${Utils.esc(a.finalidade)}` : ''}`),
      'agenda');
  };

  const ACOES = {
    atos: () => Biblioteca.abrir('atos'),
    renovacoes: () => Biblioteca.abrir('renovacoes'),
    gerados: () => Biblioteca.abrir('gerados'),
    cadeja: () => { location.hash = '#cadeja'; },
    tarefas: () => { location.hash = '#tarefas'; },
    agenda: () => { location.hash = '#agenda'; }
  };

  // Conteúdo do painel + total + urgência, para o bloco da tela Hoje.
  const dados = async () => {
    const vazio = { html: '', total: 0, urgente: false };
    const partes = await Promise.all([atos, renovacoes, gerados, cadeja, tarefas, visitas]
      .map(fn => fn().catch(e => { console.error(e); return vazio; })));
    const blocos = partes.filter(x => x.html);
    const total = partes.reduce((soma, x) => soma + x.total, 0);
    const urgente = partes.some(x => x.urgente);
    if (!blocos.length) {
      return { total: 0, urgente: false,
        html: `<p class="pend-ok"><i class="bi bi-check-circle"></i> Nada pendente por aqui: sem atos vencendo, documentos aguardando, demandas CadEJA ou tarefas vencidas.</p>` };
    }
    return { total, urgente, html: blocos.map(x => x.html).join('') };
  };

  const ligar = raiz => {
    raiz.querySelectorAll('[data-pend]').forEach(b => {
      b.addEventListener('click', () => ACOES[b.dataset.pend]?.());
    });
  };

  return { dados, ligar };
})();
