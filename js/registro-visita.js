// Registro de visita guiado (Etapa 3 das melhorias, aprovada pelo
// Eder em 23/12/2026): fluxo curto pós-visita, para preencher ao
// sair da escola — o que viu, o que cobrou/combinou, prazo combinado
// e marcação opcional de não conformidade, com foto.
//
// Sem tabela nova: o registro é a nota já vinculada à visita
// (notas.agendamento_id/escola_id, a mesma do botão de nota da
// Agenda), com o conteúdo em seções fixas que este módulo monta e
// relê ao reabrir — salvar de novo edita a mesma nota, sem duplicar.
// Foto reaproveita o bucket/componente das notas (FotoNota).
// Cobrança e/ou prazo combinado geram (ou atualizam) UMA tarefa
// vinculada à nota (tarefas.nota_id/agendamento_id); sem cobrança e
// sem prazo, nenhuma tarefa é criada. Não conformidade marcada tem
// atalho para o gerador da Regulação (rascunho editável, texto
// revisável; o app nunca envia nada automaticamente).
// Sem internet, a nota fica na fila do aparelho (FilaNotas), como as
// demais notas; a tarefa nasce ao salvar de novo já com conexão.
const RegistroVisita = (() => {
  const CABECALHOS = {
    viu: 'O que vi:',
    cobrei: 'O que cobrei / combinamos:',
    ncDesc: 'Descrição da não conformidade:',
    resto: 'Outras anotações:'
  };

  // ---------- Conteúdo da nota: montar e reler as seções ----------
  const montarConteudo = ({ viu = '', cobrei = '', prazo = '', nc = false, ncDesc = '', resto = '' } = {}) => {
    const partes = [
      `${CABECALHOS.viu}\n${viu.trim() || '—'}`,
      `${CABECALHOS.cobrei}\n${cobrei.trim() || '—'}`,
      `Prazo combinado: ${prazo ? Utils.fmtData(prazo) : '—'}`,
      `Não conformidade: ${nc ? 'marcada' : 'não marcada'}`
    ];
    if (nc && ncDesc.trim()) partes.push(`${CABECALHOS.ncDesc}\n${ncDesc.trim()}`);
    if (resto.trim()) partes.push(`${CABECALHOS.resto}\n${resto.trim()}`);
    return partes.join('\n\n');
  };

  // Relê um conteúdo montado acima. Nota livre (escrita pelo botão de
  // nota comum) não é descartada: entra inteira em "o que vi".
  const analisarConteudo = conteudo => {
    const vazio = { viu: '', cobrei: '', prazo: '', nc: false, ncDesc: '', resto: '' };
    const texto = String(conteudo ?? '').trim();
    if (!texto) return vazio;
    if (!texto.startsWith(CABECALHOS.viu)) return { ...vazio, viu: texto };
    const secoes = { viu: [], cobrei: [], ncDesc: [], resto: [] };
    let atual = null;
    for (const linha of texto.split('\n')) {
      const cab = Object.entries(CABECALHOS).find(([, h]) => linha.trim() === h);
      if (cab) { atual = cab[0]; continue; }
      const mPrazo = linha.match(/^Prazo combinado:\s*(\d{2})\/(\d{2})\/(\d{4})\s*$/);
      if (mPrazo) { vazio.prazo = `${mPrazo[3]}-${mPrazo[2]}-${mPrazo[1]}`; atual = null; continue; }
      if (/^Prazo combinado:/.test(linha)) { atual = null; continue; }
      const mNc = linha.match(/^Não conformidade:\s*(marcada|não marcada)\s*$/);
      if (mNc) { vazio.nc = mNc[1] === 'marcada'; atual = null; continue; }
      if (atual) secoes[atual].push(linha);
    }
    for (const chave of Object.keys(secoes)) {
      const valor = secoes[chave].join('\n').trim();
      vazio[chave] = valor === '—' ? '' : valor;
    }
    return vazio;
  };

  const tituloTarefa = (escolaNome, visita) =>
    `Cobrança da visita — ${Utils.escolaCurta(escolaNome) || visita?.finalidade || 'escola'}${visita?.data ? ` (${Utils.fmtData(visita.data).slice(0, 5)})` : ''}`;

  // ---------- Consultas ----------
  const visitasDaEscola = async (escolaId, visitaOrigem) => {
    if (!escolaId) return visitaOrigem ? [visitaOrigem] : [];
    const { data, error } = await Db.client.from('agendamentos').select('*, escolas(nome)')
      .eq('escola_id', escolaId).eq('cancelado', false).lte('data', Utils.hojeISO())
      .order('data', { ascending: false }).order('hora_inicio', { ascending: false }).limit(12);
    if (error) throw error;
    const lista = data || [];
    if (visitaOrigem && !lista.some(v => v.id === visitaOrigem.id)) lista.unshift(visitaOrigem);
    return lista;
  };

  const notaDaVisita = async agendamentoId => {
    if (!agendamentoId) return null;
    const { data, error } = await Db.client.from('notas').select('*')
      .eq('agendamento_id', agendamentoId).order('created_at').limit(1);
    if (error) throw error;
    return data?.[0] ?? null;
  };

  // ---------- Formulário guiado ----------
  // abrir({ agendamento, agendamentoId, escola, aoMudar })
  const abrir = async ({ agendamento = null, agendamentoId = null, escola = null, aoMudar = () => {} } = {}) => {
    let visitaOrigem = agendamento;
    if (!visitaOrigem && agendamentoId) {
      const { data, error } = await Db.client.from('agendamentos').select('*, escolas(nome)')
        .eq('id', agendamentoId).maybeSingle();
      if (error) throw error;
      visitaOrigem = data;
    }
    let escolaId = visitaOrigem?.escola_id ?? escola?.id ?? '';
    let visitas = await visitasDaEscola(escolaId, visitaOrigem);
    let visita = visitaOrigem ?? visitas[0] ?? null;
    let nota = await notaDaVisita(visita?.id);
    let idNota = nota?.id ?? crypto.randomUUID();
    let foto = null;
    let salvo = false;

    const nomeEscolaAtual = () =>
      App.nomeEscola(escolaId) || visita?.escolas?.nome || escola?.nome || '';

    const opcoesVisitas = () =>
      '<option value="">Sem visita vinculada (registro avulso)</option>' +
      visitas.map(v => `<option value="${v.id}" ${visita?.id === v.id ? 'selected' : ''}>${Utils.fmtData(v.data)}${v.finalidade ? ` — ${Utils.esc(v.finalidade)}` : ''}</option>`).join('');

    const el = Modal.abrir({
      titulo: 'Registrar visita',
      rotuloSalvar: 'Salvar registro',
      corpo: `
        <form id="f-registro" novalidate>
          <p class="small text-secondary">Fluxo curto para preencher ao sair da escola. Fica salvo como a nota desta visita — reabrir edita o mesmo registro, sem duplicar.</p>
          <label class="form-label" for="rv-escola">Escola</label>
          <select id="rv-escola" name="escola_id" class="form-select mb-3">${App.opcoesEscolas(escolaId, 'Sem escola')}</select>
          <label class="form-label" for="rv-visita">Visita</label>
          <select id="rv-visita" name="agendamento_id" class="form-select mb-3">${opcoesVisitas()}</select>
          <label class="form-label" for="rv-viu">O que vi</label>
          <textarea id="rv-viu" name="viu" class="form-control mb-3" rows="3" placeholder="O que você encontrou na escola"></textarea>
          <label class="form-label" for="rv-cobrei">O que cobrei / combinamos</label>
          <textarea id="rv-cobrei" name="cobrei" class="form-control mb-3" rows="3" placeholder="Cobranças e combinados com a direção"></textarea>
          <label class="form-label" for="rv-prazo">Prazo combinado <span class="text-muted">(opcional)</span></label>
          <input id="rv-prazo" name="prazo" type="date" class="form-control">
          <p class="form-text mb-3">Com cobrança e/ou prazo, o registro cria (ou atualiza) uma tarefa de acompanhamento com esse prazo.</p>
          <div class="form-check">
            <input id="rv-nc" name="nc" type="checkbox" class="form-check-input">
            <label class="form-check-label" for="rv-nc">Marcar não conformidade</label>
          </div>
          <div id="rv-nc-painel" class="painel-tarefa mt-2" hidden>
            <label class="form-label" for="rv-nc-desc">Descrição da não conformidade</label>
            <textarea id="rv-nc-desc" name="nc_desc" class="form-control mb-3" rows="3" placeholder="O que foi constatado, onde e quando"></textarea>
            <button type="button" class="btn btn-outline-primary w-100" id="rv-notificar">
              <i class="bi bi-file-earmark-text"></i> Salvar e gerar notificação de não conformidade
            </button>
            <p class="form-text mt-2 mb-0">Abre o gerador da Regulação já preenchido, como rascunho editável para você revisar. Nada é enviado automaticamente.</p>
          </div>
          <div id="rv-fotos" class="mt-3"></div>
        </form>`,
      aoSalvar: async () => {
        const r = await salvar();
        if (!r) return false;
        Utils.toast(r.mensagem);
        aoMudar();
      }
    });

    const form = el.querySelector('#f-registro');
    const campo = id => el.querySelector(id);
    const painelNc = el.querySelector('#rv-nc-painel');

    const ler = () => ({
      escola_id: campo('#rv-escola').value || null,
      agendamento_id: campo('#rv-visita').value || null,
      viu: campo('#rv-viu').value.trim(),
      cobrei: campo('#rv-cobrei').value.trim(),
      prazo: campo('#rv-prazo').value || '',
      nc: campo('#rv-nc').checked,
      ncDesc: campo('#rv-nc-desc').value.trim()
    });

    // Retrato do que foi carregado, para avisar antes de trocar de
    // escola/visita e descartar o que já foi digitado.
    let retrato = '';
    const aplicar = (notaAtual) => {
      const campos = analisarConteudo(notaAtual?.conteudo);
      campo('#rv-viu').value = campos.viu;
      campo('#rv-cobrei').value = campos.cobrei;
      campo('#rv-prazo').value = campos.prazo;
      campo('#rv-nc').checked = campos.nc;
      campo('#rv-nc-desc').value = campos.ncDesc;
      form.dataset.resto = campos.resto;
      painelNc.hidden = !campos.nc;
      foto = FotoNota.montar(el.querySelector('#rv-fotos'), notaAtual?.fotos ?? [], {});
      retrato = JSON.stringify(ler());
    };
    aplicar(nota);

    const sujo = () => JSON.stringify(ler()) !== retrato || foto.pendente();
    const confirmarTroca = () =>
      !sujo() || confirm('Trocar agora descarta o que você já preencheu neste registro. Continuar?');

    campo('#rv-nc').addEventListener('change', () => { painelNc.hidden = !campo('#rv-nc').checked; });

    campo('#rv-escola').addEventListener('change', async e => {
      const novoId = e.target.value;
      if (!confirmarTroca()) { e.target.value = escolaId; return; }
      escolaId = novoId;
      try {
        visitas = await visitasDaEscola(escolaId, visitaOrigem?.escola_id === escolaId ? visitaOrigem : null);
        visita = visitas[0] ?? null;
        campo('#rv-visita').innerHTML = opcoesVisitas();
        nota = await notaDaVisita(visita?.id);
        idNota = nota?.id ?? crypto.randomUUID();
        salvo = false;
        aplicar(nota);
      } catch (err) { Utils.erro(err); }
    });

    campo('#rv-visita').addEventListener('change', async e => {
      const novoId = e.target.value;
      if (!confirmarTroca()) { e.target.value = visita?.id ?? ''; return; }
      visita = visitas.find(v => v.id === novoId) ?? null;
      try {
        nota = await notaDaVisita(visita?.id);
        idNota = nota?.id ?? crypto.randomUUID();
        salvo = false;
        aplicar(nota);
      } catch (err) { Utils.erro(err); }
    });

    // Salva nota (+ tarefa) e devolve o resumo; null = validação barrou.
    const salvar = async () => {
      const d = ler();
      if (!d.viu && !d.cobrei && !(d.nc && d.ncDesc) && !foto.total()) {
        campo('#rv-viu').focus();
        Utils.toast('Conte ao menos o que você viu ou o que cobrou.', 'erro');
        return null;
      }
      const escolaNome = nomeEscolaAtual();
      const dataVisita = visita?.data ?? Utils.hojeISO();
      const dadosNota = {
        id: idNota,
        titulo: nota?.titulo || `Visita - ${Utils.escolaCurta(escolaNome) || visita?.finalidade || 'registro'} - ${Utils.fmtData(dataVisita).slice(0, 5)}`,
        escola_id: d.escola_id,
        conteudo: montarConteudo({ ...d, resto: form.dataset.resto || '' }),
        fixada: nota?.fixada ?? false,
        agendamento_id: d.agendamento_id
      };
      const precisaTarefa = Boolean(d.cobrei || d.prazo);
      try {
        if (!navigator.onLine) throw new Error('offline');
        if (foto.pendente()) Utils.toast('Enviando foto…');
        const fotos = await foto.enviar();
        await FilaNotas.gravar({ ...dadosNota, fotos }, !nota);
        let tarefa = null;
        if (precisaTarefa) {
          const dadosTarefa = {
            titulo: tituloTarefa(escolaNome, visita),
            descricao: [
              d.cobrei || 'Acompanhar o prazo combinado na visita.',
              d.nc ? `Não conformidade marcada${d.ncDesc ? `: ${d.ncDesc}` : ''}.` : '',
              `Origem: registro da visita de ${Utils.fmtData(dataVisita)}${visita?.finalidade ? ` (${visita.finalidade})` : ''}.`
            ].filter(Boolean).join('\n\n'),
            escola_id: d.escola_id,
            prazo: d.prazo || null,
            agendamento_id: d.agendamento_id
          };
          const { data: existentes, error: eBusca } = await Db.client.from('tarefas')
            .select('id').eq('nota_id', idNota).order('created_at').limit(1);
          if (eBusca) throw eBusca;
          if (existentes?.length) {
            const { error } = await Db.client.from('tarefas').update(dadosTarefa).eq('id', existentes[0].id);
            if (error) throw error;
            tarefa = 'atualizada';
          } else {
            const { error } = await Db.client.from('tarefas')
              .insert({ ...dadosTarefa, prioridade: 'normal', nota_id: idNota });
            if (error) throw error;
            tarefa = 'criada';
          }
        }
        foto.confirmar();
        salvo = true;
        nota = { ...nota, ...dadosNota, fotos };
        retrato = JSON.stringify(ler());
        return {
          dados: d, escolaNome, dataVisita, offline: false,
          mensagem: `Registro da visita salvo${tarefa ? `; tarefa de cobrança ${tarefa}${d.prazo ? ` com prazo ${Utils.fmtData(d.prazo)}` : ''}` : ''}.`
        };
      } catch (e) {
        if (!FilaNotas.eRede(e)) throw e;
        await FilaNotas.guardar({
          id: idNota, novo: !nota, dados: dadosNota,
          audios: { mantidos: nota?.audios ?? [], removidos: [], novos: [] },
          fotos: foto.exportar()
        });
        salvo = true;
        nota = { ...nota, ...dadosNota };
        retrato = JSON.stringify(ler());
        return {
          dados: d, escolaNome, dataVisita, offline: true,
          mensagem: precisaTarefa
            ? 'Sem conexão: registro guardado neste aparelho. A tarefa de cobrança nasce ao salvar de novo com internet.'
            : 'Sem conexão: registro guardado neste aparelho e enviado quando a internet voltar.'
        };
      }
    };

    el.querySelector('#rv-notificar').addEventListener('click', async e => {
      const btn = e.currentTarget;
      const d = ler();
      if (!d.escola_id) { campo('#rv-escola').focus(); Utils.toast('Selecione a escola para gerar a notificação.', 'erro'); return; }
      if (!d.ncDesc && !d.viu) { campo('#rv-nc-desc').focus(); Utils.toast('Descreva a não conformidade constatada.', 'erro'); return; }
      btn.disabled = true;
      try {
        const r = await salvar();
        if (!r) return;
        Utils.toast(r.mensagem);
        aoMudar();
        Modal.fechar();
        // Mesmo caminho das divergências da Regulação: preset +
        // aba Notificações já com o formulário editável aberto.
        NotificacoesDemandas.prepararNova({
          escola_id: r.dados.escola_id,
          escola: r.escolaNome,
          origem_tipo: 'manual',
          origem_id: idNota,
          origem_descricao: `Registro de visita guiado de ${Utils.fmtData(r.dataVisita)}${visita?.finalidade ? ` (${visita.finalidade})` : ''} — nota vinculada à visita`,
          nao_conformidade: r.dados.ncDesc || r.dados.viu,
          fundamento: NotificacoesDemandas.BASE_NOTIF,
          providencias: r.dados.cobrei || '',
          prazo: r.dados.prazo || null
        });
        const jaNaRegulacao = location.hash === '#regulacao';
        Regulacao.abrirNotificacoes();
        if (jaNaRegulacao) App.recarregar();
      } catch (err) { Utils.erro(err); } finally { btn.disabled = false; }
    });

    // Evita perder foto ainda não salva ao tocar fora da janela
    const aoFechar = e => {
      if (!salvo && foto.pendente() && !confirm('Descartar a foto que ainda não foi salva?')) e.preventDefault();
    };
    el.addEventListener('hide.bs.modal', aoFechar);
    el.addEventListener('hidden.bs.modal', () => el.removeEventListener('hide.bs.modal', aoFechar), { once: true });

    setTimeout(() => campo('#rv-viu').focus(), 300);
  };

  // Liga o botão "Registrar visita" dos itens da Agenda/Hoje
  const ligarBotoes = (container, itens, aoMudar = () => {}) => {
    container.querySelectorAll('.item-agenda').forEach(li => {
      const a = itens.find(x => x.id === li.dataset.id);
      const btn = li.querySelector('[data-acao="registro"]');
      if (!a || !btn) return;
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        btn.disabled = true;
        try {
          await abrir({ agendamento: { ...a, escolas: a.escolas ?? { nome: Agenda.titulo(a) } }, aoMudar });
        } catch (err) { Utils.erro(err); } finally { btn.disabled = false; }
      });
    });
  };

  return { abrir, ligarBotoes, montarConteudo, analisarConteudo };
})();
