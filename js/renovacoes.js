// Renovações de credenciamento/aprovação dos atos autorizativos.
// Base normativa: Resolução CEE-ES 3.777/2014, arts. 13–20 (renovação a
// cada 5 anos; mesma documentação do pedido inicial — regimento aprovado
// pela SRE, PPP novo para o interstício, PDI/PAI/plano de curso na
// educação profissional, comprovação do piso — acrescida do relatório
// sintético de autoavaliação e da declaração ARF/LAAC emitida pela SRE,
// CI/SEDU/SEPLA/GENPRO nº 31) e Resolução CEE-ES 9.110/2025 (protocolo na
// SRE em abril ou outubro; análise SRE→CEE abril–junho e outubro–dezembro;
// protocolo de abril vige do ano letivo subsequente, o de outubro do
// segundo semestre do ano subsequente; requerimento ao Secretário via
// E-Docs, autuado pelo diretor em escola estadual; pendência documental
// por 90 dias arquiva o processo na SRE).
const Renovacoes = (() => {
  let atos = [];
  let renovacoes = [];

  // Status do processo, editável pelo supervisor na lista e no detalhe.
  // Valores antigos preservados (aguardando_escola, protocolada,
  // concluida, arquivada) para não quebrar registros/filtros existentes.
  const STATUS = [
    ['aguardando_inicio', 'Aguardando início'],
    ['em_andamento', 'Em andamento'],
    ['aguardando_escola', 'Aguardando documentos da escola'],
    ['em_analise_sre', 'Em análise na SRE'],
    ['protocolada', 'Protocolado no E-Docs'],
    ['em_diligencia', 'Em diligência'],
    ['concluida', 'Concluído'],
    ['cancelada', 'Cancelado'],
    ['arquivada', 'Arquivado']
  ];
  const rotuloStatus = v => (STATUS.find(([x]) => x === v) || [null, v || 'Em andamento'])[1];
  const encerrada = r => ['concluida', 'cancelada', 'arquivada'].includes(r.status);
  const opcoesStatus = atual => STATUS.map(([v, r]) =>
    `<option value="${v}" ${atual === v ? 'selected' : ''}>${r}</option>`).join('');

  const MESES = { jan: 0, fev: 1, mar: 2, abr: 3, mai: 4, jun: 5, jul: 6, ago: 7, set: 8, out: 9, nov: 10, dez: 11 };

  // Data de vencimento: usa vencimento_data; sem ela, estima do texto
  // ("31/12/2027", "set/2030", "≈18–19/12/2025", "≈26/02/2031").
  const vencimentoDe = a => {
    if (a.vencimento_data) return { data: Utils.paraData(a.vencimento_data), estimado: false };
    const t = String(a.vencimento ?? '');
    let m = t.match(/(\d{1,2})(?:[–-]\d{1,2})?\/(\d{1,2})\/(\d{4})/);
    if (m) return { data: new Date(+m[3], +m[2] - 1, +m[1], 12), estimado: true };
    m = t.match(/(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\/(\d{4})/i);
    if (m) return { data: new Date(+m[2], MESES[m[1].toLowerCase()] + 1, 0, 12), estimado: true };
    return null;
  };

  const diasAte = data => Math.round((data - new Date(new Date().setHours(12, 0, 0, 0))) / 86400000);

  // Ato superado: registro histórico cujo vencimento já foi coberto por
  // ato posterior vigente da mesma escola e da mesma oferta. Sem isso,
  // a aprovação antiga da EJA do Fioravante (Res. 5.985/2021, até
  // 31/12/2021) alertava como vencida mesmo renovada pela Res.
  // 6.669/2023 até 31/12/2027. A comparação é por chaves de oferta,
  // não por texto solto: EJA presencial ≠ NEEJA, e curso técnico só é
  // coberto pelo mesmo curso (o EM regular não cobre o técnico).
  const dobrar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const chavesOferta = a => {
    const m = dobrar(a.modalidade);
    const nat = dobrar(a.natureza);
    if (!m || m === '—') return [];
    if (/tempo integral/.test(nat)) return ['tempo-integral'];
    const tecnico = m.match(/tecnico em (.+?)(?: integrado| subsequente| concomitante|$)/);
    if (tecnico) return [`tecnico:${tecnico[1].trim().replace(/\s+/g, '-')}`];
    if (/tecnico|profissional/.test(m)) return ['tecnico'];
    const chaves = [];
    const segmento = prefixo => {
      if (/1[ºo] segmento/.test(m)) chaves.push(`${prefixo}-ef1`);
      if (/2[ºo] segmento/.test(m)) chaves.push(`${prefixo}-ef2`);
      if (/ensino medio/.test(m)) chaves.push(`${prefixo}-em`);
      if (!chaves.length) chaves.push(prefixo);
    };
    if (/neeja/.test(m)) { segmento('neeja'); return chaves; }
    if (/\beja\b/.test(m)) { segmento('eja'); return chaves; }
    if (/instituicao/.test(m) || /credenciamento/.test(nat)) chaves.push('instituicao');
    if (/anos iniciais|1[ºo][–-]5[ºo]/.test(m)) chaves.push('ef-iniciais');
    if (/anos finais|6[ºo][–-]9[ºo]/.test(m)) chaves.push('ef-finais');
    if (/ensino medio/.test(m)) chaves.push('em');
    return chaves;
  };

  const mesmaEscola = (a, b) =>
    (a.escola_id && b.escola_id && a.escola_id === b.escola_id) ||
    (dobrar(a.escola) && dobrar(a.escola) === dobrar(b.escola));

  // Devolve o ato posterior vigente que cobre todas as ofertas de `a`,
  // ou null. Exige natureza de credenciamento/aprovação dos dois lados,
  // vencimento do posterior ainda vigente e maior que o do antigo.
  const superadoPor = (a, todos) => {
    if (!/credenciamento|aprova/.test(dobrar(a.natureza))) return null;
    const vencA = vencimentoDe(a);
    const chavesA = chavesOferta(a);
    if (!vencA || !chavesA.length) return null;
    const candidatos = (todos ?? []).filter(b => {
      if (b === a || (a.id && b.id === a.id)) return false;
      if (!mesmaEscola(a, b)) return false;
      if (!/credenciamento|aprova/.test(dobrar(b.natureza))) return false;
      if (a.ano && b.ano && b.ano < a.ano) return false;
      const vencB = vencimentoDe(b);
      if (!vencB || vencB.data <= vencA.data || diasAte(vencB.data) < 0) return false;
      const chavesB = chavesOferta(b);
      return chavesA.every(c => chavesB.includes(c));
    });
    if (!candidatos.length) return null;
    return candidatos.sort((x, y) => (y.ano ?? 0) - (x.ano ?? 0) || vencimentoDe(y).data - vencimentoDe(x).data)[0];
  };

  const ehSuperado = (a, todos) => !!superadoPor(a, todos);

  // Janela de protocolo (abril/outubro, Res. 9.110/2025) cuja vigência
  // resultante melhor cobre o vencimento: abril/Y vige de jan/Y+1;
  // outubro/Y vige de jul/Y+1. Escolhe a janela mais tardia com protocolo
  // antes do vencimento e vigência começando até 6 meses após ele;
  // ato já vencido vai para a próxima janela.
  const janelaIdeal = venc => {
    const hoje = new Date();
    const candidatas = [];
    for (let y = hoje.getFullYear() - 1; y <= Math.max(venc.getFullYear(), hoje.getFullYear()) + 1; y++) {
      candidatas.push({ rotulo: `abril/${y}`, protocolo: new Date(y, 3, 1, 12), vigencia: new Date(y + 1, 0, 1, 12) });
      candidatas.push({ rotulo: `outubro/${y}`, protocolo: new Date(y, 9, 1, 12), vigencia: new Date(y + 1, 6, 1, 12) });
    }
    if (venc <= hoje) return candidatas.find(c => c.protocolo > hoje) ?? candidatas[candidatas.length - 1];
    const boas = candidatas.filter(c => c.protocolo < venc && c.vigencia <= new Date(venc.getFullYear(), venc.getMonth() + 6, venc.getDate(), 12));
    if (boas.length) return boas.sort((a, b) => Math.abs(a.vigencia - venc) - Math.abs(b.vigencia - venc))[0];
    return candidatas.find(c => c.protocolo > hoje) ?? candidatas[candidatas.length - 1];
  };

  const ehProfissional = a => /t[ée]cnico|profissional/i.test(`${a.modalidade ?? ''} ${a.natureza ?? ''}`);

  // Checklist do fluxo, com responsável e base normativa de cada etapa.
  const etapasPadrao = a => {
    const prof = ehProfissional(a);
    return [
      { chave: 'janela', titulo: 'Identificar ato, vencimento e janela de protocolo (abril/outubro)', responsavel: 'Supervisor', base: 'Res. CEE 9.110/2025 — calendário de protocolo', status: 'pendente', data: null, observacao: '' },
      { chave: 'comunicar', titulo: 'Comunicar a escola e solicitar os documentos da renovação', responsavel: 'Supervisor → direção', base: 'Res. CEE 3.777/2014, arts. 17 e 20', status: 'pendente', data: null, observacao: '' },
      { chave: 'regimento', titulo: 'Regimento escolar atualizado, aprovado pela SRE', responsavel: 'Escola + SRE', base: 'Res. CEE 3.777/2014, art. 17', status: 'pendente', data: null, observacao: '' },
      prof
        ? { chave: 'pdi', titulo: 'PDI, PAI e plano de curso atualizados (evolução do curso)', responsavel: 'Escola', base: 'Res. CEE 3.777/2014, arts. 17 e 47, II', status: 'pendente', data: null, observacao: '' }
        : { chave: 'ppp', titulo: 'PPP novo para o interstício, demonstrando a evolução institucional', responsavel: 'Escola', base: 'Res. CEE 3.777/2014, arts. 17, 20 e 47, I', status: 'pendente', data: null, observacao: '' },
      { chave: 'autoavaliacao', titulo: 'Relatório sintético de autoavaliação institucional, com medidas de melhoria contínua', responsavel: 'Escola', base: 'Res. CEE 3.777/2014, art. 20 (redação da Res. 6.111/2021)', status: 'pendente', data: null, observacao: '' },
      { chave: 'piso', titulo: 'Comprovação do cumprimento do piso nacional do magistério (PSPN)', responsavel: 'Escola/SEDU', base: 'Res. CEE 3.777/2014, art. 17', status: 'pendente', data: null, observacao: '' },
      { chave: 'arf', titulo: 'Declaração ARF/LAAC emitida pela SRE (atas de resultados finais e concluintes)', responsavel: 'SRE', base: 'CI/SEDU/SEPLA/GENPRO nº 31', status: 'pendente', data: null, observacao: '' },
      { chave: 'analise', titulo: 'Análise/conferência na SRE e verificação in loco, quando aplicável, com relatório', responsavel: 'SRE (supervisor)', base: 'Res. CEE 3.777/2014; Res. 9.110/2025', status: 'pendente', data: null, observacao: '' },
      { chave: 'protocolo', titulo: 'Requerimento ao Secretário de Estado da Educação e autuação pelo diretor via E-Docs (registrar o código)', responsavel: 'Direção da escola', base: 'Res. CEE 9.110/2025 — protocolo em abril ou outubro', status: 'pendente', data: null, observacao: '' },
      { chave: 'tramitacao', titulo: 'Acompanhar tramitação SRE → CEE e responder diligências (pendência por 90 dias arquiva na SRE)', responsavel: 'Supervisor', base: 'Res. CEE 9.110/2025 — análise abril–junho e outubro–dezembro', status: 'pendente', data: null, observacao: '' },
      { chave: 'resolucao', titulo: 'Resolução do CEE, homologação e publicação no Diário Oficial', responsavel: 'CEE/SEDU', base: 'Res. CEE 3.777/2014, arts. 18–20', status: 'pendente', data: null, observacao: '' },
      { chave: 'atualizar', titulo: 'Atualizar o ato no sistema com a nova vigência e encerrar o fluxo', responsavel: 'Supervisor', base: 'Controle interno', status: 'pendente', data: null, observacao: '' }
    ];
  };

  const tituloRenovacao = a => `${/credenciamento/i.test(a.natureza ?? '') ? 'Renovação de credenciamento' : 'Renovação de aprovação'} — ${Utils.escolaCurta(a.escola)}${a.modalidade && a.modalidade !== 'Instituição' ? ` (${a.modalidade})` : ''}`;

  const criarRenovacao = async a => {
    const venc = vencimentoDe(a);
    const janela = venc ? janelaIdeal(venc.data) : null;
    const { data, error } = await Db.client.from('renovacoes').insert({
      ato_id: a.id,
      escola: a.escola,
      titulo: tituloRenovacao(a),
      tipo: /credenciamento/i.test(a.natureza ?? '') ? 'credenciamento' : 'aprovacao',
      vencimento_data: venc ? Utils.paraISO(venc.data) : null,
      janela_protocolo: janela?.rotulo ?? null,
      etapas: etapasPadrao(a)
    }).select().single();
    if (error) throw error;
    return data;
  };

  // Tarefas-marco a partir da janela de protocolo, sem duplicar:
  // cada tarefa carrega a marca [renovacao:<id>:<marco>] na descrição.
  const gerarTarefas = async r => {
    if (!r.janela_protocolo) { Utils.toast('Defina a janela de protocolo antes.', 'erro'); return; }
    const [mesNome, ano] = r.janela_protocolo.split('/');
    const protocolo = new Date(+ano, mesNome === 'abril' ? 3 : 9, 1, 12);
    const menos = (d, meses) => { const x = new Date(d); x.setMonth(x.getMonth() - meses); return Utils.paraISO(x); };
    const marcos = [
      { chave: 'abrir', prazo: menos(protocolo, 6), titulo: `Abrir renovação: ${r.titulo} — comunicar a escola e solicitar documentos`, prioridade: 'alta' },
      { chave: 'documentos', prazo: menos(protocolo, 2), titulo: `Renovação ${Utils.escolaCurta(r.escola)}: conferir documentos (regimento, PPP/plano de curso, autoavaliação, ARF/LAAC)`, prioridade: 'alta' },
      { chave: 'protocolar', prazo: Utils.paraISO(protocolo), titulo: `Protocolar na SRE (janela de ${r.janela_protocolo}): ${r.titulo} — requerimento via E-Docs pelo diretor`, prioridade: 'alta' },
      { chave: 'acompanhar', prazo: menos(protocolo, -2), titulo: `Acompanhar tramitação SRE→CEE: ${r.titulo} (diligências; 90 dias de pendência arquiva)`, prioridade: 'normal' }
    ];
    const { data: existentes, error: e1 } = await Db.client.from('tarefas')
      .select('descricao').ilike('descricao', `%[renovacao:${r.id}:%`);
    if (e1) throw e1;
    const jaTem = new Set((existentes ?? []).map(t => (t.descricao.match(/\[renovacao:[^:]+:([^\]]+)\]/) ?? [])[1]));
    const novas = marcos.filter(m => !jaTem.has(m.chave)).map(m => ({
      titulo: m.titulo,
      descricao: `Fluxo de renovação no supervisao (Biblioteca → Renovações). Vencimento do ato: ${r.vencimento_data ? Utils.fmtData(r.vencimento_data) : 'a confirmar'}. Janela de protocolo: ${r.janela_protocolo} (Res. CEE 9.110/2025). [renovacao:${r.id}:${m.chave}]`,
      prazo: m.prazo,
      prioridade: m.prioridade,
      status: 'pendente'
    }));
    if (!novas.length) { Utils.toast('As tarefas-marco desta renovação já existem.'); return; }
    const { error } = await Db.client.from('tarefas').insert(novas);
    if (error) throw error;
    Utils.toast(`${novas.length} tarefa${novas.length > 1 ? 's' : ''}-marco criada${novas.length > 1 ? 's' : ''}.`);
  };

  const carregar = async () => {
    const [ra, rr] = await Promise.all([
      Db.client.from('atos_autorizativos').select('*'),
      Db.client.from('renovacoes').select('*').order('vencimento_data', { ascending: true, nullsFirst: false })
    ]);
    if (ra.error) throw ra.error;
    if (rr.error) throw rr.error;
    atos = ra.data; renovacoes = rr.data;
  };

  // Atos renováveis sem fluxo aberto, ordenados pelo vencimento.
  const sugestoes = () => {
    const comFluxo = new Set(renovacoes.filter(r => !encerrada(r)).map(r => r.ato_id));
    return atos
      .filter(a => /credenciamento|aprova/i.test(a.natureza ?? '') && vencimentoDe(a) && !comFluxo.has(a.id) && !ehSuperado(a, atos))
      .map(a => ({ ato: a, venc: vencimentoDe(a) }))
      .sort((x, y) => x.venc.data - y.venc.data);
  };

  const seloPrazo = r => {
    if (!r.vencimento_data) return '';
    const dias = diasAte(Utils.paraData(r.vencimento_data));
    if (dias < 0) return `<span class="chip chip-alerta">Vencido há ${-dias} dias</span>`;
    if (dias <= 365) return `<span class="chip chip-alerta">Vence em ${dias} dias</span>`;
    return `<span class="chip">Vence em ${Math.floor(dias / 30)} meses</span>`;
  };

  const progresso = r => {
    const total = r.etapas.length || 1;
    const feitas = r.etapas.filter(e => e.status === 'concluida').length;
    return { feitas, total };
  };

  const salvar = async r => {
    const { error } = await Db.client.from('renovacoes')
      .update({ etapas: r.etapas, status: r.status, codigo_edocs: r.codigo_edocs, janela_protocolo: r.janela_protocolo, observacao: r.observacao, updated_at: new Date().toISOString() })
      .eq('id', r.id);
    if (error) throw error;
  };

  const salvarStatus = async (r, novo) => {
    const anterior = r.status;
    const { error } = await Db.client.from('renovacoes')
      .update({ status: novo, updated_at: new Date().toISOString() }).eq('id', r.id);
    if (error) { r.status = anterior; throw error; }
    r.status = novo;
    Utils.toast(`Status atualizado: ${rotuloStatus(novo)}.`);
  };

  const detalhe = (r, recarregar) => {
    const ato = atos.find(a => a.id === r.ato_id);
    Modal.abrir({
      titulo: r.titulo,
      corpo: `
        <p class="small text-secondary mb-2">
          ${ato ? `Ato atual: ${Utils.esc(ato.ato)}${ato.link_oficial ? ` · <a href="${Utils.esc(ato.link_oficial)}" target="_blank" rel="noopener">link oficial</a>` : ''}<br>` : ''}
          Vencimento: ${r.vencimento_data ? Utils.fmtData(r.vencimento_data) : 'a confirmar'} ·
          Janela de protocolo: <strong>${Utils.esc(r.janela_protocolo ?? 'a definir')}</strong> (abril/outubro — Res. CEE 9.110/2025)
        </p>
        <div class="row g-2 mb-3">
          <div class="col-12 col-sm-6">
            <label class="form-label" for="fr-edocs">Código do processo no E-Docs</label>
            <input id="fr-edocs" class="form-control" value="${Utils.esc(r.codigo_edocs)}" placeholder="Ex.: 2027-XXXXXX">
          </div>
          <div class="col-12 col-sm-6">
            <label class="form-label" for="fr-status">Situação do fluxo</label>
            <select id="fr-status" class="form-select" style="min-height:44px;font-size:16px">
              ${opcoesStatus(r.status)}
            </select>
            <div class="form-text">Salva na hora ao mudar.</div>
          </div>
        </div>
        <div id="fr-etapas">
          ${r.etapas.map((e, i) => `
            <div class="border rounded p-2 mb-2" data-etapa="${i}">
              <div class="d-flex justify-content-between align-items-start gap-2">
                <div>
                  <div class="${e.status === 'concluida' ? 'text-decoration-line-through' : ''}">${i + 1}. ${Utils.esc(e.titulo)}</div>
                  <div class="small text-secondary">${Utils.esc(e.responsavel)} · ${Utils.esc(e.base)}</div>
                </div>
                <select class="form-select form-select-sm" style="width:auto" data-campo="status" aria-label="Status da etapa">
                  ${[['pendente', 'Pendente'], ['em_andamento', 'Em andamento'], ['concluida', 'Concluída']].map(([v, rotulo]) => `<option value="${v}" ${e.status === v ? 'selected' : ''}>${rotulo}</option>`).join('')}
                </select>
              </div>
              <div class="row g-2 mt-1">
                <div class="col-5 col-sm-3"><input type="date" class="form-control form-control-sm" data-campo="data" value="${Utils.esc(e.data)}" aria-label="Data"></div>
                <div class="col-7 col-sm-9"><input class="form-control form-control-sm" data-campo="observacao" value="${Utils.esc(e.observacao)}" placeholder="Observação" aria-label="Observação"></div>
              </div>
            </div>`).join('')}
        </div>
        <button type="button" class="btn btn-outline-primary btn-sm" id="fr-tarefas"><i class="bi bi-list-task"></i> Gerar tarefas-marco</button>`,
      aoSalvar: async root => {
        r.codigo_edocs = root.querySelector('#fr-edocs').value.trim() || null;
        r.status = root.querySelector('#fr-status').value;
        root.querySelectorAll('[data-etapa]').forEach(bloco => {
          const e = r.etapas[+bloco.dataset.etapa];
          e.status = bloco.querySelector('[data-campo="status"]').value;
          e.data = bloco.querySelector('[data-campo="data"]').value || null;
          e.observacao = bloco.querySelector('[data-campo="observacao"]').value.trim();
        });
        await salvar(r);
        Utils.toast('Renovação atualizada.');
        recarregar();
      },
      aoExcluir: async () => {
        const { error } = await Db.client.from('renovacoes').delete().eq('id', r.id);
        if (error) throw error;
        Utils.toast('Fluxo de renovação excluído.');
        recarregar();
      }
    });
    document.querySelector('#fr-status')?.addEventListener('change', async e => {
      const sel = e.target; sel.disabled = true;
      try { await salvarStatus(r, sel.value); recarregar(); }
      catch (err) { sel.value = r.status; Utils.erro(err); }
      finally { sel.disabled = false; }
    });
    document.querySelector('#fr-tarefas')?.addEventListener('click', async () => {
      try { await gerarTarefas(r); } catch (e) { Utils.erro(e); }
    });
  };

  const render = async box => {
    await carregar();
    const abertas = renovacoes.filter(r => !encerrada(r));
    const encerradas = renovacoes.filter(r => encerrada(r));
    const sug = sugestoes();
    const itemRenovacao = r => {
      const p = progresso(r);
      return `
      <li class="item" data-id="${r.id}">
        <div class="item-corpo" data-acao="abrir" role="button" tabindex="0">
          <div class="item-titulo">${Utils.esc(r.titulo)}</div>
          <div class="item-meta">
            <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(r.escola))}</span>
            <span class="chip">${Utils.esc(rotuloStatus(r.status))}</span>
            ${seloPrazo(r)}
            ${r.janela_protocolo ? `<span>Protocolo: ${Utils.esc(r.janela_protocolo)}</span>` : ''}
            <span>${p.feitas}/${p.total} etapas</span>
            ${r.codigo_edocs ? `<span>E-Docs ${Utils.esc(r.codigo_edocs)}</span>` : ''}
          </div>
        </div>
        <div class="acoes" style="align-self:center">
          <label class="visually-hidden" for="status-${r.id}">Status da renovação</label>
          <select id="status-${r.id}" class="form-select" data-status-renovacao="${r.id}"
            style="min-height:44px;font-size:16px;max-width:230px" aria-label="Mudar status da renovação">
            ${opcoesStatus(r.status)}
          </select>
        </div>
      </li>`;
    };
    box.innerHTML = `
      <p class="small text-secondary">Fluxo de renovação de credenciamento e aprovação (Res. CEE 3.777/2014, arts. 13–20; protocolo em abril/outubro, Res. CEE 9.110/2025). Toque numa renovação para ver o checklist de etapas.</p>
      ${abertas.length ? `<h2 class="h6 mt-3">Renovações abertas</h2><p class="small text-secondary">Para mudar a situação de um processo, use o seletor de status no cartão dele — salva na hora.</p><ul class="lista">${abertas.map(itemRenovacao).join('')}</ul>` : '<p class="small text-secondary">Nenhuma renovação aberta.</p>'}
      ${sug.length ? `
        <h2 class="h6 mt-4">Próximos vencimentos sem fluxo aberto</h2>
        <ul class="lista">${sug.map(({ ato: a, venc }) => {
          const dias = diasAte(venc.data);
          const janela = janelaIdeal(venc.data);
          return `
          <li class="item">
            <div class="item-corpo">
              <div class="item-titulo">${Utils.esc(tituloRenovacao(a))}</div>
              <div class="item-meta">
                <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(a.escola))}</span>
                <span class="${dias < 0 ? 'texto-alerta' : ''}">${dias < 0 ? `Vencido há ${-dias} dias` : `Vence em ${dias} dias`} (${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ', estimado' : ''})</span>
                <span>Janela ideal: ${janela.rotulo}</span>
              </div>
            </div>
            <div class="acoes"><button class="btn btn-sm btn-primary" data-iniciar="${a.id}">Iniciar fluxo</button></div>
          </li>`;
        }).join('')}</ul>` : ''}
      ${encerradas.length ? `<h2 class="h6 mt-4">Encerradas</h2><ul class="lista">${encerradas.map(itemRenovacao).join('')}</ul>` : ''}`;

    const recarregar = () => render(box);
    box.querySelectorAll('[data-status-renovacao]').forEach(sel => {
      sel.addEventListener('click', e => e.stopPropagation());
      sel.addEventListener('change', async () => {
        const r = renovacoes.find(x => x.id === sel.dataset.statusRenovacao);
        sel.disabled = true;
        try { await salvarStatus(r, sel.value); recarregar(); }
        catch (e) { sel.value = r.status; Utils.erro(e); sel.disabled = false; }
      });
    });
    box.querySelectorAll('[data-acao="abrir"]').forEach(el => {
      const r = renovacoes.find(x => x.id === el.closest('.item').dataset.id);
      el.addEventListener('click', () => detalhe(r, recarregar));
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) detalhe(r, recarregar); });
    });
    box.querySelectorAll('[data-iniciar]').forEach(btn => {
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          const a = atos.find(x => x.id === btn.dataset.iniciar);
          await criarRenovacao(a);
          Utils.toast('Fluxo de renovação criado.');
          recarregar();
        } catch (e) { Utils.erro(e); btn.disabled = false; }
      };
    });
  };

  return { render, vencimentoDe, diasAte, janelaIdeal, tituloRenovacao, etapasPadrao, chavesOferta, superadoPor, ehSuperado, STATUS, rotuloStatus, encerrada };
})();
