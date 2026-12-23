// Notificação de não conformidade + demandas específicas (Etapa 3
// das melhorias GENPRO, aprovada pelo Eder em 22/12/2026).
//
// Base normativa: compilado GENPRO da Portaria SEDU 090-R/2022
// (versão 01.2026), art. 23, §2º (constatada a não conformidade, o
// supervisor notifica a direção da escola por escrito, indicando
// providências e prazo) e art. 28 (demandas específicas: denúncia,
// Fale Conosco, Ministério Público/Justiça/PGE, cidadão por
// E-Docs/e-mail/presencial e Unidade Central SEDU).
//
// Tabelas (migração 20261222_notificacoes_demandas.sql):
// - notificacoes_nao_conformidade: ofício gerado a partir de alerta
//   existente (ato vencido, divergência de auditoria, visita à
//   secretaria, pasta documental faltante) ou manual, com vínculo à
//   origem (origem_tipo/origem_id/origem_descricao) e ao histórico
//   Gerados (documento_gerado_id -> documentos_gerados, tipo
//   'notificacao_nao_conformidade', status_edocs 'ignorado').
//   O app NUNCA envia: gera o texto para revisar/copiar/compartilhar;
//   quem envia é o supervisor, pelos canais dele, e registra aqui.
// - demandas_especificas: fila do art. 28. Demanda sigilosa tem
//   leitura restrita no banco (só admin ou quem criou) e nunca entra
//   em compartilhamento; na Gestão à Vista/exportação aparece só
//   como contagem genérica (ver js/gestao-vista.js).
//
// As telas vivem como abas da área Regulação (js/regulacao.js
// delega para desenhar()); as funções puras (gerarTextoNotificacao,
// statusEfetivo, origensDisponiveis, resumoCompartilhavelDemanda)
// ficam expostas para reaproveitamento e teste.
const NotificacoesDemandas = (() => {
  const BASE_NOTIF = 'Portaria SEDU 090-R/2022, art. 23, §2º';
  const BASE_DEMANDA = 'Portaria SEDU 090-R/2022, art. 28';

  const ORIGENS_NOTIF = {
    manual: 'Manual',
    ato_vencido: 'Ato vencido',
    auditoria: 'Divergência de auditoria de atos',
    visita_secretaria: 'Divergência da visita à secretaria',
    pasta_documental: 'Pasta documental faltante',
    demanda: 'Demanda específica'
  };
  const STATUS_NOTIF = {
    rascunho: 'Rascunho',
    enviada: 'Enviada (aguardando resposta)',
    resposta_recebida: 'Resposta recebida',
    resolvida: 'Resolvida',
    vencida_sem_resposta: 'Vencida sem resposta',
    arquivada: 'Arquivada'
  };
  const ORIGENS_DEMANDA = {
    denuncia: 'Denúncia',
    fale_conosco: 'Fale Conosco',
    ministerio_publico_justica_pge: 'Ministério Público / Justiça / PGE',
    cidadao_edocs: 'Cidadão (E-Docs)',
    cidadao_email: 'Cidadão (e-mail)',
    cidadao_presencial: 'Cidadão (presencial)',
    unidade_central_sedu: 'Unidade Central SEDU',
    outra: 'Outra origem'
  };
  const SITUACOES_DEMANDA = {
    recebida: 'Recebida',
    em_analise: 'Em análise',
    aguardando_escola: 'Aguardando a escola',
    aguardando_sedu: 'Aguardando a SEDU/GENPRO',
    respondida: 'Respondida',
    concluida: 'Concluída',
    arquivada: 'Arquivada'
  };
  const DEMANDA_ABERTA = s => !['respondida', 'concluida', 'arquivada'].includes(s);

  // ---------- Funções puras ----------
  const diasPara = (iso, hoje = Utils.hojeISO()) =>
    iso ? Math.round((Utils.paraData(iso) - Utils.paraData(hoje)) / 864e5) : null;

  // Enviada com prazo passado = vencida sem resposta (derivado, sem
  // precisar de robô mudando o status no banco).
  const statusEfetivo = (n, hoje = Utils.hojeISO()) =>
    n.status === 'enviada' && n.prazo && n.prazo < hoje ? 'vencida_sem_resposta' : n.status;

  const gerarTextoNotificacao = (n, hoje = new Date()) => {
    const linhas = [
      'NOTIFICAÇÃO DE NÃO CONFORMIDADE',
      '',
      `À direção da ${n.escola}`,
      '',
      'Prezado(a) diretor(a),',
      '',
      `No exercício da supervisão escolar, e com fundamento no ${BASE_NOTIF} ` +
        '(compilado GENPRO da Portaria SEDU 090-R/2022), notifico essa direção da ' +
        'não conformidade abaixo constatada, para as providências indicadas no prazo assinalado.',
      ''
    ];
    if (n.origem_descricao) linhas.push(`Origem da constatação: ${n.origem_descricao}`, '');
    linhas.push('NÃO CONFORMIDADE CONSTATADA', n.nao_conformidade || '(descrever a não conformidade)', '');
    if (n.fundamento) linhas.push('FUNDAMENTO', n.fundamento, '');
    linhas.push('PROVIDÊNCIAS EXIGIDAS', n.providencias || '(indicar as providências exigidas)', '');
    linhas.push('PRAZO',
      n.prazo
        ? `Até ${Utils.fmtData(n.prazo)} para o cumprimento das providências acima e a apresentação de resposta a esta supervisão.`
        : '(assinalar o prazo para cumprimento e resposta)', '');
    linhas.push(
      'Solicito que a resposta seja apresentada por escrito, indicando as providências adotadas ' +
        'e, se for o caso, os documentos comprobatórios.',
      '',
      `Afonso Cláudio, ${Utils.dataLonga(hoje)}.`,
      '',
      'Supervisor escolar: ______________________________________',
      '',
      'Ciência da direção da escola: ______________________________________   Data: ____/____/________'
    );
    return linhas.join('\n') + '\n';
  };

  // Compartilhar demanda: sigilosa NUNCA; normal só com o resumo
  // (sem a descrição, que pode conter dados de terceiros).
  const resumoCompartilhavelDemanda = d => {
    if (!d || d.sigilo === 'sigiloso') return null;
    return [
      `Demanda específica — ${ORIGENS_DEMANDA[d.origem] || d.origem}`,
      d.escola ? `Escola: ${d.escola}` : '',
      `Assunto: ${d.assunto}`,
      `Recebida em ${Utils.fmtData(d.data_recebimento)}${d.prazo_resposta ? ` · prazo de resposta: ${Utils.fmtData(d.prazo_resposta)}` : ''}`,
      `Situação: ${SITUACOES_DEMANDA[d.situacao] || d.situacao}`,
      d.providencias ? `Providências: ${d.providencias}` : '',
      `Fundamento: ${BASE_DEMANDA}`
    ].filter(Boolean).join('\n');
  };

  // Alertas/divergências existentes que podem virar notificação,
  // sem duplicar registro: cada preset só pré-preenche o formulário
  // e guarda o vínculo com a origem.
  const origensDisponiveis = ({ atos = [], auditorias = [], visitas = [], pastas = [] } = {}, hoje = Utils.hojeISO()) => {
    const lista = [];
    for (const a of atos) {
      if (typeof Renovacoes === 'undefined') break;
      if (Renovacoes.ehSuperado(a, atos)) continue;
      const venc = Renovacoes.vencimentoDe(a);
      if (!venc) continue;
      const vencISO = Utils.paraISO(venc.data);
      if (vencISO >= hoje) continue;
      lista.push({
        chave: `ato:${a.id}`, grupo: 'Atos vencidos',
        rotulo: `${Utils.escolaCurta(a.escola)} — ${a.ato}${a.modalidade ? ` (${a.modalidade})` : ''}, vencido em ${Utils.fmtData(vencISO)}`,
        escola_id: a.escola_id || '', escola: a.escola,
        origem_tipo: 'ato_vencido', origem_id: a.id,
        origem_descricao: `Ato autorizativo vencido em ${Utils.fmtData(vencISO)}${venc.estimado ? ' (vencimento estimado)' : ''} — Biblioteca → Atos das escolas`,
        nao_conformidade: `Ato autorizativo vencido: ${a.ato}${a.modalidade ? ` — ${a.modalidade}` : ''}, com vigência encerrada em ${Utils.fmtData(vencISO)}${venc.estimado ? ' (data estimada)' : ''}, sem ato posterior vigente localizado.`,
        fundamento: BASE_NOTIF,
        providencias: 'Apresentar as providências adotadas para a regularização/renovação do ato e os documentos já reunidos, ou justificar o estágio em que o processo se encontra.',
        prazo: null
      });
    }
    for (const aud of auditorias) {
      for (const item of aud.itens || []) {
        if (item.situacao !== 'divergente') continue;
        lista.push({
          chave: `auditoria:${aud.id}:${item.chave}`, grupo: 'Divergências de auditoria de atos',
          rotulo: `${Utils.escolaCurta(aud.escola)} — ${item.titulo}`,
          escola_id: aud.escola_id || '', escola: aud.escola,
          origem_tipo: 'auditoria', origem_id: aud.id,
          origem_descricao: `Auditoria de atos de ${Utils.fmtData(aud.data_auditoria)} — item “${item.titulo}”`,
          nao_conformidade: `${item.titulo}.${item.divergencia ? ` Divergência encontrada: ${item.divergencia}` : ''}`,
          fundamento: item.base || BASE_NOTIF,
          providencias: item.providencia || '',
          prazo: null
        });
      }
    }
    for (const v of visitas) {
      for (const item of v.itens || []) {
        if (item.situacao !== 'divergente') continue;
        lista.push({
          chave: `visita:${v.id}:${item.chave}`, grupo: 'Divergências da visita à secretaria',
          rotulo: `${Utils.escolaCurta(v.escola)} — ${item.titulo} (visita de ${Utils.fmtData(v.data_visita)})`,
          escola_id: v.escola_id || '', escola: v.escola,
          origem_tipo: 'visita_secretaria', origem_id: v.id,
          origem_descricao: `Visita à secretaria de ${Utils.fmtData(v.data_visita)} — item “${item.titulo}”`,
          nao_conformidade: `${item.titulo}.${item.observacao ? ` Divergência encontrada: ${item.observacao}` : ''}`,
          fundamento: item.base || BASE_NOTIF,
          providencias: item.providencia || '',
          prazo: item.prazo || null
        });
      }
    }
    for (const p of pastas) {
      for (const item of p.itens || []) {
        if (item.situacao !== 'falta') continue;
        lista.push({
          chave: `pasta:${p.id}:${item.chave}`, grupo: 'Pastas documentais faltantes',
          rotulo: `${Utils.escolaCurta(p.escola)} — falta: ${item.titulo}`,
          escola_id: p.escola_id || '', escola: p.escola,
          origem_tipo: 'pasta_documental', origem_id: p.id,
          origem_descricao: `Pasta documental da escola — item “${item.titulo}” marcado como falta${item.data_conferencia ? ` em ${Utils.fmtData(item.data_conferencia)}` : ''}`,
          nao_conformidade: `Pasta documental faltante: ${item.titulo}.${item.observacao ? ` Observação da conferência: ${item.observacao}` : ''}`,
          fundamento: item.base || 'Portaria SEDU 090-R/2022, art. 23, VII',
          providencias: 'Constituir/localizar a pasta indicada, organizá-la e apresentá-la à supervisão para nova conferência.',
          prazo: null
        });
      }
    }
    return lista;
  };

  // ---------- Estado da tela (abas da Regulação) ----------
  let dados = null;
  let ctxAtual = null;
  let areaAtual = null;
  let abaAtual = 'notificacoes';
  let aviso = '';
  let abertoNotifId = null;
  let abertoDemandaId = null;
  let presetPendente = null;
  const fNotif = { escola: '', status: '' };
  const fDem = { situacao: '', sigilo: '' };

  const carregar = async ctx => {
    const [rn, rd, ra, rau] = await Promise.all([
      Db.client.from('notificacoes_nao_conformidade').select('*').order('created_at', { ascending: false }),
      Db.client.from('demandas_especificas').select('*').order('data_recebimento', { ascending: false }),
      Db.client.from('atos_autorizativos').select('*'),
      Db.client.from('auditorias_atos').select('*').order('data_auditoria', { ascending: false })
    ]);
    aviso = (rn.error || rd.error)
      ? 'As tabelas de notificações/demandas ainda não responderam; aplique a migração 20261222_notificacoes_demandas.sql.'
      : '';
    dados = {
      notificacoes: rn.error ? [] : (rn.data || []),
      demandas: rd.error ? [] : (rd.data || []),
      atos: ra.error ? [] : (ra.data || []),
      auditorias: rau.error ? [] : (rau.data || []),
      escolasObj: ctx.escolasObj || [],
      visitas: ctx.visitas || [],
      pastas: ctx.pastas || []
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

  const chipPrazo = (iso, rotulo = 'Prazo') => {
    if (!iso) return '<span>Sem prazo assinalado</span>';
    const d = diasPara(iso);
    if (d < 0) return `<span class="chip chip-alerta">${rotulo} vencido há ${-d} dia${-d > 1 ? 's' : ''} (${Utils.fmtData(iso)})</span>`;
    if (d === 0) return `<span class="chip chip-alerta">${rotulo} vence hoje (${Utils.fmtData(iso)})</span>`;
    if (d <= 7) return `<span class="chip chip-alerta">${rotulo} em ${d} dia${d > 1 ? 's' : ''} (${Utils.fmtData(iso)})</span>`;
    return `<span>${rotulo}: ${Utils.fmtData(iso)}</span>`;
  };

  const opcoesEscolas = (selecionada, vazio) =>
    `<option value="">${Utils.esc(vazio)}</option>` +
    dados.escolasObj.map(e => `<option value="${e.id}" ${e.id === selecionada ? 'selected' : ''}>${Utils.esc(e.nome)}</option>`).join('');
  const escolaPorId = id => dados.escolasObj.find(e => e.id === id) || null;
  const escolaIdPorNome = nome => dados.escolasObj.find(e => e.nome === nome)?.id || '';

  const historicoHtml = historico => (historico || []).length ? `
    <details class="gv-historico" open>
      <summary>Histórico (${historico.length})</summary>
      <ul>${[...historico].reverse().map(h => `
        <li>${Utils.fmtData(h.data)} — ${Utils.esc(h.evento)}${h.detalhe ? ` · ${Utils.esc(h.detalhe)}` : ''}</li>`).join('')}
      </ul>
    </details>` : '';

  const redesenhar = () => desenhar(areaAtual, abaAtual, ctxAtual);

  // ---------- Notificações: criação ----------
  const tituloNotif = escolaNome => `Notificação de não conformidade — ${Utils.escolaCurta(escolaNome)} (${Utils.fmtData(Utils.hojeISO())})`;

  // Registra também no histórico Gerados (sem virar "aguardando
  // E-Docs": status 'ignorado'). Falha aqui não bloqueia a
  // notificação — o histórico próprio continua sendo a fonte.
  const registrarNoGerados = async n => {
    try {
      const { data: g, error } = await Db.client.from('documentos_gerados').insert({
        tipo: 'notificacao_nao_conformidade',
        escola_nome: n.escola,
        nome_arquivo: n.titulo,
        data_documento: Utils.hojeISO(),
        dados: { notificacao_id: n.id, origem_tipo: n.origem_tipo, origem_descricao: n.origem_descricao || '' },
        status_edocs: 'ignorado'
      }).select().single();
      if (error) throw error;
      const { error: e2 } = await Db.client.from('notificacoes_nao_conformidade')
        .update({ documento_gerado_id: g.id }).eq('id', n.id);
      if (e2) throw e2;
      return g.id;
    } catch (e) {
      console.error(e);
      Utils.toast('Notificação salva; o registro no histórico Gerados falhou e pode ser refeito depois.', 'erro');
      return null;
    }
  };

  const novaNotificacao = (preset = null) => {
    const origens = origensDisponiveis(dados);
    const grupos = [...new Set(origens.map(o => o.grupo))];
    const inicial = preset || {};
    Modal.abrir({
      titulo: 'Nova notificação de não conformidade',
      corpo: `
        <p class="small text-secondary">Fundamento: ${BASE_NOTIF} — notificação escrita à direção da escola,
          com providências e prazo. O app gera o texto e acompanha; <strong>nunca envia</strong> por você. ${botaoNorma('090-R')}</p>
        <label class="form-label" for="nd-n-origem">Origem do alerta/divergência</label>
        <select id="nd-n-origem" class="form-select mb-3">
          <option value="">Manual (sem alerta vinculado)</option>
          ${grupos.map(g => `<optgroup label="${Utils.esc(g)}">
            ${origens.filter(o => o.grupo === g).map(o =>
              `<option value="${Utils.esc(o.chave)}" ${preset && preset.chave === o.chave ? 'selected' : ''}>${Utils.esc(o.rotulo)}</option>`).join('')}
          </optgroup>`).join('')}
        </select>
        <label class="form-label" for="nd-n-escola">Escola</label>
        <select id="nd-n-escola" class="form-select mb-3">${opcoesEscolas(inicial.escola_id || escolaIdPorNome(inicial.escola), 'Selecione a escola…')}</select>
        <label class="form-label" for="nd-n-naoconf">Não conformidade constatada</label>
        <textarea id="nd-n-naoconf" class="form-control mb-3" rows="3" placeholder="O que foi constatado, onde e quando">${Utils.esc(inicial.nao_conformidade)}</textarea>
        <label class="form-label" for="nd-n-fundamento">Fundamento</label>
        <input id="nd-n-fundamento" class="form-control mb-3" value="${Utils.esc(inicial.fundamento || BASE_NOTIF)}">
        <label class="form-label" for="nd-n-providencias">Providências exigidas</label>
        <textarea id="nd-n-providencias" class="form-control mb-3" rows="3" placeholder="O que a direção deve fazer">${Utils.esc(inicial.providencias)}</textarea>
        <label class="form-label" for="nd-n-prazo">Prazo para cumprimento e resposta</label>
        <input id="nd-n-prazo" type="date" class="form-control" value="${Utils.esc(inicial.prazo)}">`,
      rotuloSalvar: 'Salvar rascunho e gerar texto',
      aoSalvar: async root => {
        const escolaId = root.querySelector('#nd-n-escola').value;
        const escola = escolaPorId(escolaId);
        const naoConf = root.querySelector('#nd-n-naoconf').value.trim();
        if (!escola) { Utils.toast('Selecione a escola.', 'erro'); return false; }
        if (!naoConf) { Utils.toast('Descreva a não conformidade constatada.', 'erro'); return false; }
        const origemSel = origens.find(o => o.chave === root.querySelector('#nd-n-origem').value) || preset;
        const registro = {
          escola_id: escolaId, escola: escola.nome, titulo: tituloNotif(escola.nome),
          origem_tipo: origemSel?.origem_tipo || 'manual',
          origem_id: origemSel?.origem_id || null,
          origem_descricao: origemSel?.origem_descricao || null,
          nao_conformidade: naoConf,
          fundamento: root.querySelector('#nd-n-fundamento').value.trim() || BASE_NOTIF,
          providencias: root.querySelector('#nd-n-providencias').value.trim() || null,
          prazo: root.querySelector('#nd-n-prazo').value || null,
          status: 'rascunho',
          historico: [{ data: Utils.hojeISO(), evento: 'Rascunho criado',
            detalhe: origemSel ? `Origem: ${ORIGENS_NOTIF[origemSel.origem_tipo] || origemSel.origem_tipo}` : 'Origem manual' }]
        };
        registro.texto = gerarTextoNotificacao(registro);
        const { data: criada, error } = await Db.client.from('notificacoes_nao_conformidade')
          .insert(registro).select().single();
        if (error) throw error;
        await registrarNoGerados(criada);
        Utils.toast('Rascunho salvo. Revise o texto antes de enviar pelos seus canais.');
        abertoNotifId = criada.id;
        redesenhar();
      }
    });
    const el = document.getElementById('modal');
    ligarNormas(el);
    el.querySelector('#nd-n-origem').onchange = e => {
      const o = origens.find(x => x.chave === e.target.value);
      if (!o) return;
      el.querySelector('#nd-n-escola').value = o.escola_id || escolaIdPorNome(o.escola);
      el.querySelector('#nd-n-naoconf').value = o.nao_conformidade || '';
      el.querySelector('#nd-n-fundamento').value = o.fundamento || BASE_NOTIF;
      el.querySelector('#nd-n-providencias').value = o.providencias || '';
      el.querySelector('#nd-n-prazo').value = o.prazo || '';
    };
  };

  // Entrada a partir de divergência/falta nas telas de origem:
  // guarda o preset e a Regulação abre esta aba já com o formulário.
  const prepararNova = preset => { presetPendente = preset; };

  // ---------- Notificações: lista e detalhe ----------
  const listaNotifHtml = () => {
    const lista = dados.notificacoes.filter(n =>
      (!fNotif.escola || n.escola === fNotif.escola) &&
      (!fNotif.status || statusEfetivo(n) === fNotif.status));
    if (!lista.length) {
      return Utils.vazio('Nenhuma notificação registrada.',
        'Crie a partir de um alerta existente (ato vencido, divergência de auditoria/visita, pasta faltante) ou manualmente. O texto sai pronto para revisar; o envio é sempre seu.');
    }
    return `<ul class="lista mt-2">${lista.map(n => {
      const st = statusEfetivo(n);
      return `<li class="item" data-id="${n.id}">
        <div class="item-corpo" data-acao="abrir-notif" role="button" tabindex="0">
          <div class="item-titulo">${Utils.esc(n.titulo)}</div>
          <div class="item-meta">
            <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(n.escola))}</span>
            <span class="chip ${st === 'vencida_sem_resposta' ? 'chip-alerta' : st === 'resolvida' ? 'chip-ok' : 'chip-tipo'}">${STATUS_NOTIF[st] || st}</span>
            <span>${ORIGENS_NOTIF[n.origem_tipo] || n.origem_tipo}</span>
            ${['enviada', 'vencida_sem_resposta'].includes(st) ? chipPrazo(n.prazo) : n.prazo ? `<span>Prazo: ${Utils.fmtData(n.prazo)}</span>` : ''}
          </div>
          <div class="item-obs">${Utils.esc(String(n.nao_conformidade || '').slice(0, 160))}</div>
        </div>
      </li>`;
    }).join('')}</ul>`;
  };

  const salvarNotif = async n => {
    const { error } = await Db.client.from('notificacoes_nao_conformidade').update({
      titulo: n.titulo, nao_conformidade: n.nao_conformidade, fundamento: n.fundamento || null,
      providencias: n.providencias || null, prazo: n.prazo || null, texto: n.texto || null,
      status: n.status, data_envio: n.data_envio || null, canal_envio: n.canal_envio || null,
      resposta: n.resposta || null, data_resposta: n.data_resposta || null,
      historico: n.historico || [], updated_at: new Date().toISOString()
    }).eq('id', n.id);
    if (error) throw error;
    if (n.documento_gerado_id) {
      await Db.client.from('documentos_gerados')
        .update({ nome_arquivo: n.titulo, updated_at: new Date().toISOString() })
        .eq('id', n.documento_gerado_id).then(() => {}, () => {});
    }
  };

  const detalheNotifHtml = n => {
    const st = statusEfetivo(n);
    return `
      <button type="button" class="btn btn-light btn-sm mb-2" id="nd-n-voltar"><i class="bi bi-arrow-left"></i> Todas as notificações</button>
      <h2 class="h5">${Utils.esc(n.titulo)}</h2>
      <div class="item-meta mb-2">
        <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(n.escola))}</span>
        <span class="chip ${st === 'vencida_sem_resposta' ? 'chip-alerta' : st === 'resolvida' ? 'chip-ok' : 'chip-tipo'}">${STATUS_NOTIF[st] || st}</span>
        <span>Origem: ${ORIGENS_NOTIF[n.origem_tipo] || n.origem_tipo}</span>
        ${n.documento_gerado_id ? '<span class="chip chip-ok"><i class="bi bi-file-earmark-check"></i> No histórico Gerados</span>' : ''}
      </div>
      ${n.origem_descricao ? `<p class="small text-secondary">${Utils.esc(n.origem_descricao)}</p>` : ''}
      ${st === 'vencida_sem_resposta' ? `<p class="aviso-offline">Prazo vencido sem resposta registrada. Confira se a escola respondeu por outro canal e registre aqui, ou reitere a notificação.</p>` : ''}
      <div class="reg-campos my-2">
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-n-titulo">Título</label>
          <input id="nd-n-titulo" class="form-control" value="${Utils.esc(n.titulo)}">
        </div>
        <div>
          <label class="form-label" for="nd-n-status">Situação</label>
          <select id="nd-n-status" class="form-select">
            ${Object.entries(STATUS_NOTIF).map(([v, r]) =>
              `<option value="${v}" ${n.status === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="nd-n-prazo-edit">Prazo para cumprimento/resposta</label>
          <input id="nd-n-prazo-edit" type="date" class="form-control" value="${Utils.esc(n.prazo)}">
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-n-naoconf-edit">Não conformidade constatada</label>
          <textarea id="nd-n-naoconf-edit" class="form-control" rows="3">${Utils.esc(n.nao_conformidade)}</textarea>
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-n-fundamento-edit">Fundamento</label>
          <input id="nd-n-fundamento-edit" class="form-control" value="${Utils.esc(n.fundamento)}">
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-n-providencias-edit">Providências exigidas</label>
          <textarea id="nd-n-providencias-edit" class="form-control" rows="3">${Utils.esc(n.providencias)}</textarea>
        </div>
        <div>
          <label class="form-label" for="nd-n-data-envio">Data do envio (por você)</label>
          <input id="nd-n-data-envio" type="date" class="form-control" value="${Utils.esc(n.data_envio)}">
        </div>
        <div>
          <label class="form-label" for="nd-n-canal">Canal do envio</label>
          <input id="nd-n-canal" class="form-control" value="${Utils.esc(n.canal_envio)}" placeholder="Ex.: E-Docs, e-mail, entrega na escola">
        </div>
        <div>
          <label class="form-label" for="nd-n-data-resposta">Data da resposta da escola</label>
          <input id="nd-n-data-resposta" type="date" class="form-control" value="${Utils.esc(n.data_resposta)}">
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-n-resposta">Resposta da escola</label>
          <textarea id="nd-n-resposta" class="form-control" rows="3" placeholder="Resumo da resposta e das providências apresentadas">${Utils.esc(n.resposta)}</textarea>
        </div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="nd-n-salvar"><i class="bi bi-check-lg"></i> Salvar</button>
        <button type="button" class="btn btn-light" id="nd-n-marcar-enviada"><i class="bi bi-send-check"></i> Marcar enviada hoje</button>
        <button type="button" class="btn btn-light" id="nd-n-marcar-resposta"><i class="bi bi-reply"></i> Registrar resposta</button>
        <button type="button" class="btn btn-light" id="nd-n-marcar-resolvida"><i class="bi bi-check2-circle"></i> Marcar resolvida</button>
        ${n.origem_tipo === 'visita_secretaria' && n.origem_id ? '<button type="button" class="btn btn-light" id="nd-n-origem"><i class="bi bi-arrow-left-circle"></i> Abrir visita de origem</button>' : ''}
        ${n.origem_tipo === 'pasta_documental' && n.origem_id ? '<button type="button" class="btn btn-light" id="nd-n-origem"><i class="bi bi-arrow-left-circle"></i> Abrir pasta de origem</button>' : ''}
        <button type="button" class="btn btn-outline-danger" id="nd-n-excluir"><i class="bi bi-trash"></i> Excluir</button>
      </div>
      <h3 class="secao">Texto do ofício/notificação</h3>
      <p class="small text-secondary">Revise antes de copiar/compartilhar. O envio é feito por você, pelos seus canais — o app não envia nada automaticamente.</p>
      <label class="form-label" for="nd-n-texto">Texto pronto (editável)</label>
      <textarea id="nd-n-texto" class="form-control reg-termo" rows="16">${Utils.esc(n.texto || gerarTextoNotificacao(n))}</textarea>
      <div class="gv-acoes mt-2">
        <button type="button" class="btn btn-primary" id="nd-n-copiar"><i class="bi bi-clipboard"></i> Copiar texto</button>
        <button type="button" class="btn btn-light" id="nd-n-compartilhar"><i class="bi bi-share"></i> Compartilhar texto</button>
        <button type="button" class="btn btn-light" id="nd-n-regenerar"><i class="bi bi-arrow-repeat"></i> Regenerar dos campos</button>
      </div>
      ${historicoHtml(n.historico)}`;
  };

  const coletarNotif = (area, n) => {
    n.titulo = area.querySelector('#nd-n-titulo').value.trim() || n.titulo;
    n.status = area.querySelector('#nd-n-status').value;
    n.prazo = area.querySelector('#nd-n-prazo-edit').value || null;
    n.nao_conformidade = area.querySelector('#nd-n-naoconf-edit').value.trim();
    n.fundamento = area.querySelector('#nd-n-fundamento-edit').value.trim();
    n.providencias = area.querySelector('#nd-n-providencias-edit').value.trim();
    n.data_envio = area.querySelector('#nd-n-data-envio').value || null;
    n.canal_envio = area.querySelector('#nd-n-canal').value.trim();
    n.data_resposta = area.querySelector('#nd-n-data-resposta').value || null;
    n.resposta = area.querySelector('#nd-n-resposta').value.trim();
    n.texto = area.querySelector('#nd-n-texto').value;
    return n;
  };

  const desenharNotificacoes = area => {
    const aberta = dados.notificacoes.find(n => n.id === abertoNotifId);
    const cabecalho = `
      <p class="small text-secondary">Ofício de notificação à direção da escola quando constatada não conformidade
        (${BASE_NOTIF}): a partir de ato vencido, divergência de auditoria/visita à secretaria ou pasta faltante — ou manual.
        Texto pronto para revisar/copiar/compartilhar, com acompanhamento de envio, resposta e prazo.
        <strong>O app nunca envia automaticamente.</strong> ${botaoNorma('090-R')}</p>
      ${aviso ? `<p class="aviso-offline">${Utils.esc(aviso)}</p>` : ''}`;
    if (aberta) {
      area.innerHTML = cabecalho + detalheNotifHtml(aberta);
      ligarNormas(area);
      const salvarComEvento = async (evento, detalhe = '') => {
        const statusAntes = aberta.status;
        coletarNotif(area, aberta);
        if (!aberta.nao_conformidade) { Utils.toast('Descreva a não conformidade constatada.', 'erro'); return false; }
        if (aberta.status === 'enviada' && !aberta.data_envio) aberta.data_envio = Utils.hojeISO();
        if (aberta.status === 'resposta_recebida' && !aberta.data_resposta) aberta.data_resposta = Utils.hojeISO();
        const ev = evento || (statusAntes !== aberta.status
          ? `Situação: ${STATUS_NOTIF[statusAntes] || statusAntes} → ${STATUS_NOTIF[aberta.status] || aberta.status}` : 'Dados atualizados');
        aberta.historico = [...(aberta.historico || []),
          { data: Utils.hojeISO(), evento: ev, detalhe }];
        try {
          await salvarNotif(aberta);
          Utils.toast('Notificação salva.');
          redesenhar();
          return true;
        } catch (e) { Utils.erro(e); return false; }
      };
      area.querySelector('#nd-n-voltar').onclick = () => { abertoNotifId = null; redesenhar(); };
      area.querySelector('#nd-n-salvar').onclick = () => salvarComEvento();
      area.querySelector('#nd-n-marcar-enviada').onclick = () => {
        area.querySelector('#nd-n-status').value = 'enviada';
        if (!area.querySelector('#nd-n-data-envio').value) area.querySelector('#nd-n-data-envio').value = Utils.hojeISO();
        salvarComEvento('Notificação enviada pelo supervisor',
          area.querySelector('#nd-n-canal').value.trim() ? `Canal: ${area.querySelector('#nd-n-canal').value.trim()}` : '');
      };
      area.querySelector('#nd-n-marcar-resposta').onclick = () => {
        area.querySelector('#nd-n-status').value = 'resposta_recebida';
        if (!area.querySelector('#nd-n-data-resposta').value) area.querySelector('#nd-n-data-resposta').value = Utils.hojeISO();
        salvarComEvento('Resposta da escola recebida');
      };
      area.querySelector('#nd-n-marcar-resolvida').onclick = () => {
        area.querySelector('#nd-n-status').value = 'resolvida';
        salvarComEvento('Não conformidade resolvida');
      };
      const btnOrigem = area.querySelector('#nd-n-origem');
      if (btnOrigem) btnOrigem.onclick = () => {
        if (aberta.origem_tipo === 'visita_secretaria') Regulacao.abrirVisita(aberta.origem_id);
        else if (aberta.origem_tipo === 'pasta_documental') Regulacao.abrirPasta(aberta.origem_id);
      };
      area.querySelector('#nd-n-excluir').onclick = async () => {
        if (!confirm('Excluir esta notificação? Essa ação não pode ser desfeita.')) return;
        const { error } = await Db.client.from('notificacoes_nao_conformidade').delete().eq('id', aberta.id);
        if (error) { Utils.erro(error); return; }
        abertoNotifId = null;
        Utils.toast('Notificação excluída.');
        redesenhar();
      };
      area.querySelector('#nd-n-copiar').onclick = () =>
        Utils.copiar(area.querySelector('#nd-n-texto').value, 'Texto da notificação copiado.');
      area.querySelector('#nd-n-compartilhar').onclick = () =>
        Utils.compartilhar({ titulo: aberta.titulo, texto: area.querySelector('#nd-n-texto').value });
      area.querySelector('#nd-n-regenerar').onclick = () => {
        if (!confirm('Regenerar o texto a partir dos campos? Edições manuais no texto serão substituídas.')) return;
        coletarNotif(area, aberta);
        area.querySelector('#nd-n-texto').value = gerarTextoNotificacao(aberta);
        Utils.toast('Texto regenerado. Salve para guardar.');
      };
      return;
    }
    const vencidas = dados.notificacoes.filter(n => statusEfetivo(n) === 'vencida_sem_resposta').length;
    area.innerHTML = cabecalho + `
      ${vencidas ? `<p class="aviso-offline">${vencidas} notificaç${vencidas > 1 ? 'ões vencidas' : 'ão vencida'} sem resposta registrada.</p>` : ''}
      <div class="gv-filtros">
        <div>
          <label class="form-label" for="nd-f-escola">Escola</label>
          <select id="nd-f-escola" class="form-select">
            <option value="">Todas as escolas acompanhadas</option>
            ${dados.escolasObj.map(e => `<option value="${Utils.esc(e.nome)}" ${fNotif.escola === e.nome ? 'selected' : ''}>${Utils.esc(e.nome)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="nd-f-status">Situação</label>
          <select id="nd-f-status" class="form-select">
            <option value="">Todas as situações</option>
            ${Object.entries(STATUS_NOTIF).map(([v, r]) => `<option value="${v}" ${fNotif.status === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="nd-n-nova"><i class="bi bi-plus-lg"></i> Nova notificação</button>
      </div>
      <div id="nd-n-lista">${listaNotifHtml()}</div>`;
    ligarNormas(area);
    area.querySelector('#nd-n-nova').onclick = () => novaNotificacao();
    const religar = () => {
      area.querySelector('#nd-n-lista').innerHTML = listaNotifHtml();
      ligarListaNotif(area);
    };
    area.querySelector('#nd-f-escola').onchange = e => { fNotif.escola = e.target.value; religar(); };
    area.querySelector('#nd-f-status').onchange = e => { fNotif.status = e.target.value; religar(); };
    ligarListaNotif(area);
  };

  const ligarListaNotif = area => {
    area.querySelectorAll('[data-acao="abrir-notif"]').forEach(el => {
      const abrir = () => { abertoNotifId = el.closest('.item').dataset.id; redesenhar(); };
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) abrir(); });
    });
  };

  // ---------- Demandas específicas (art. 28) ----------
  const novaDemanda = () => {
    Modal.abrir({
      titulo: 'Nova demanda específica',
      corpo: `
        <p class="small text-secondary">Demandas do ${BASE_DEMANDA}: denúncia, Fale Conosco, Ministério Público/Justiça/PGE,
          cidadão (E-Docs, e-mail ou presencial) e Unidade Central SEDU. Demanda <strong>sigilosa</strong> só é lida
          por você (admin) ou por quem a criou, e nunca entra em compartilhamento nem na exportação da Gestão à Vista. ${botaoNorma('090-R')}</p>
        <label class="form-label" for="nd-d-origem">Origem</label>
        <select id="nd-d-origem" class="form-select mb-3">
          ${Object.entries(ORIGENS_DEMANDA).map(([v, r]) => `<option value="${v}">${r}</option>`).join('')}
        </select>
        <label class="form-label" for="nd-d-escola">Escola relacionada (opcional)</label>
        <select id="nd-d-escola" class="form-select mb-3">${opcoesEscolas('', 'Sem escola relacionada')}</select>
        <label class="form-label" for="nd-d-assunto">Assunto</label>
        <input id="nd-d-assunto" class="form-control mb-3" placeholder="Resumo curto da demanda">
        <label class="form-label" for="nd-d-descricao">Descrição</label>
        <textarea id="nd-d-descricao" class="form-control mb-3" rows="3" placeholder="O que foi pedido/denunciado (não vai para compartilhamento)"></textarea>
        <label class="form-label" for="nd-d-sigilo">Sigilo</label>
        <select id="nd-d-sigilo" class="form-select mb-3">
          <option value="normal">Normal</option>
          <option value="sigiloso">Sigiloso (só você lê; fora de painel/exportação/compartilhar)</option>
        </select>
        <label class="form-label" for="nd-d-recebimento">Data de recebimento</label>
        <input id="nd-d-recebimento" type="date" class="form-control mb-3" value="${Utils.hojeISO()}">
        <label class="form-label" for="nd-d-prazo">Prazo de resposta (opcional)</label>
        <input id="nd-d-prazo" type="date" class="form-control mb-3">
        <label class="form-label" for="nd-d-edocs">Código E-Docs (opcional)</label>
        <input id="nd-d-edocs" class="form-control" placeholder="Ex.: 2026-XXXXX">`,
      rotuloSalvar: 'Registrar demanda',
      aoSalvar: async root => {
        const assunto = root.querySelector('#nd-d-assunto').value.trim();
        if (!assunto) { Utils.toast('Informe o assunto da demanda.', 'erro'); return false; }
        const escolaId = root.querySelector('#nd-d-escola').value || null;
        const registro = {
          origem: root.querySelector('#nd-d-origem').value,
          escola_id: escolaId,
          escola: escolaId ? escolaPorId(escolaId)?.nome : null,
          assunto,
          descricao: root.querySelector('#nd-d-descricao').value.trim() || null,
          sigilo: root.querySelector('#nd-d-sigilo').value,
          data_recebimento: root.querySelector('#nd-d-recebimento').value || Utils.hojeISO(),
          prazo_resposta: root.querySelector('#nd-d-prazo').value || null,
          codigo_edocs: root.querySelector('#nd-d-edocs').value.trim() || null,
          situacao: 'recebida',
          historico: [{ data: Utils.hojeISO(), evento: 'Demanda registrada',
            detalhe: `Origem: ${ORIGENS_DEMANDA[root.querySelector('#nd-d-origem').value]}` }]
        };
        const { data: criada, error } = await Db.client.from('demandas_especificas')
          .insert(registro).select().single();
        if (error) throw error;
        Utils.toast(criada.sigilo === 'sigiloso' ? 'Demanda sigilosa registrada.' : 'Demanda registrada.');
        abertoDemandaId = criada.id;
        redesenhar();
      }
    });
    ligarNormas(document.getElementById('modal'));
  };

  const listaDemandasHtml = () => {
    const lista = dados.demandas.filter(d =>
      (!fDem.situacao || d.situacao === fDem.situacao) &&
      (!fDem.sigilo || d.sigilo === fDem.sigilo));
    if (!lista.length) {
      return Utils.vazio('Nenhuma demanda específica registrada.',
        'Registre denúncias, Fale Conosco, Ministério Público/Justiça/PGE, cidadão e Unidade Central SEDU, com prazo de resposta e sigilo quando for o caso.');
    }
    return `<ul class="lista mt-2">${lista.map(d => `
      <li class="item" data-id="${d.id}">
        <div class="item-corpo" data-acao="abrir-demanda" role="button" tabindex="0">
          <div class="item-titulo">${d.sigilo === 'sigiloso' ? '<i class="bi bi-lock-fill" aria-label="Sigilosa"></i> ' : ''}${Utils.esc(d.assunto)}</div>
          <div class="item-meta">
            <span class="chip chip-tipo">${ORIGENS_DEMANDA[d.origem] || d.origem}</span>
            ${d.escola ? `<span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(d.escola))}</span>` : ''}
            <span class="chip ${DEMANDA_ABERTA(d.situacao) ? 'chip-tipo' : 'chip-ok'}">${SITUACOES_DEMANDA[d.situacao] || d.situacao}</span>
            ${d.sigilo === 'sigiloso' ? '<span class="chip chip-alerta">Sigilosa</span>' : ''}
            <span>Recebida em ${Utils.fmtData(d.data_recebimento)}</span>
            ${DEMANDA_ABERTA(d.situacao) && d.prazo_resposta ? chipPrazo(d.prazo_resposta, 'Prazo de resposta') : ''}
          </div>
        </div>
      </li>`).join('')}</ul>`;
  };

  const salvarDemanda = async d => {
    const { error } = await Db.client.from('demandas_especificas').update({
      origem: d.origem, escola_id: d.escola_id || null, escola: d.escola || null,
      assunto: d.assunto, descricao: d.descricao || null, sigilo: d.sigilo,
      data_recebimento: d.data_recebimento, prazo_resposta: d.prazo_resposta || null,
      situacao: d.situacao, providencias: d.providencias || null,
      resposta: d.resposta || null, data_resposta: d.data_resposta || null,
      codigo_edocs: d.codigo_edocs || null, historico: d.historico || [],
      updated_at: new Date().toISOString()
    }).eq('id', d.id);
    if (error) throw error;
  };

  const detalheDemandaHtml = d => `
      <button type="button" class="btn btn-light btn-sm mb-2" id="nd-d-voltar"><i class="bi bi-arrow-left"></i> Todas as demandas</button>
      <h2 class="h5">${d.sigilo === 'sigiloso' ? '<i class="bi bi-lock-fill" aria-label="Sigilosa"></i> ' : ''}${Utils.esc(d.assunto)}</h2>
      <div class="item-meta mb-2">
        <span class="chip chip-tipo">${ORIGENS_DEMANDA[d.origem] || d.origem}</span>
        ${d.escola ? `<span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(d.escola))}</span>` : ''}
        <span class="chip ${DEMANDA_ABERTA(d.situacao) ? 'chip-tipo' : 'chip-ok'}">${SITUACOES_DEMANDA[d.situacao] || d.situacao}</span>
        ${d.sigilo === 'sigiloso' ? '<span class="chip chip-alerta">Sigilosa — fora de painel, exportação e compartilhamento</span>' : ''}
        ${DEMANDA_ABERTA(d.situacao) && d.prazo_resposta ? chipPrazo(d.prazo_resposta, 'Prazo de resposta') : ''}
      </div>
      <div class="reg-campos my-2">
        <div>
          <label class="form-label" for="nd-d-origem-edit">Origem</label>
          <select id="nd-d-origem-edit" class="form-select">
            ${Object.entries(ORIGENS_DEMANDA).map(([v, r]) => `<option value="${v}" ${d.origem === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="nd-d-escola-edit">Escola relacionada (opcional)</label>
          <select id="nd-d-escola-edit" class="form-select">${opcoesEscolas(d.escola_id || escolaIdPorNome(d.escola), 'Sem escola relacionada')}</select>
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-d-assunto-edit">Assunto</label>
          <input id="nd-d-assunto-edit" class="form-control" value="${Utils.esc(d.assunto)}">
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-d-descricao-edit">Descrição</label>
          <textarea id="nd-d-descricao-edit" class="form-control" rows="4">${Utils.esc(d.descricao)}</textarea>
        </div>
        <div>
          <label class="form-label" for="nd-d-sigilo-edit">Sigilo</label>
          <select id="nd-d-sigilo-edit" class="form-select">
            <option value="normal" ${d.sigilo === 'normal' ? 'selected' : ''}>Normal</option>
            <option value="sigiloso" ${d.sigilo === 'sigiloso' ? 'selected' : ''}>Sigiloso</option>
          </select>
        </div>
        <div>
          <label class="form-label" for="nd-d-situacao-edit">Situação</label>
          <select id="nd-d-situacao-edit" class="form-select">
            ${Object.entries(SITUACOES_DEMANDA).map(([v, r]) => `<option value="${v}" ${d.situacao === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="nd-d-recebimento-edit">Data de recebimento</label>
          <input id="nd-d-recebimento-edit" type="date" class="form-control" value="${Utils.esc(d.data_recebimento)}">
        </div>
        <div>
          <label class="form-label" for="nd-d-prazo-edit">Prazo de resposta</label>
          <input id="nd-d-prazo-edit" type="date" class="form-control" value="${Utils.esc(d.prazo_resposta)}">
        </div>
        <div>
          <label class="form-label" for="nd-d-edocs-edit">Código E-Docs</label>
          <input id="nd-d-edocs-edit" class="form-control" value="${Utils.esc(d.codigo_edocs)}" placeholder="Ex.: 2026-XXXXX">
        </div>
        <div>
          <label class="form-label" for="nd-d-data-resposta-edit">Data da resposta</label>
          <input id="nd-d-data-resposta-edit" type="date" class="form-control" value="${Utils.esc(d.data_resposta)}">
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-d-providencias-edit">Providências</label>
          <textarea id="nd-d-providencias-edit" class="form-control" rows="3" placeholder="O que foi/será feito, por quem">${Utils.esc(d.providencias)}</textarea>
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-d-resposta-edit">Resposta dada</label>
          <textarea id="nd-d-resposta-edit" class="form-control" rows="3" placeholder="Resumo da resposta enviada a quem demandou">${Utils.esc(d.resposta)}</textarea>
        </div>
        <div class="gv-campo-largo">
          <label class="form-label" for="nd-d-andamento">Registrar andamento no histórico</label>
          <input id="nd-d-andamento" class="form-control" placeholder="Ex.: escola oficiada; aguardando documentos">
        </div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="nd-d-salvar"><i class="bi bi-check-lg"></i> Salvar</button>
        <button type="button" class="btn btn-light" id="nd-d-marcar-respondida"><i class="bi bi-reply"></i> Marcar respondida hoje</button>
        <button type="button" class="btn btn-light" id="nd-d-marcar-concluida"><i class="bi bi-check2-circle"></i> Marcar concluída</button>
        ${d.sigilo === 'sigiloso'
          ? '<button type="button" class="btn btn-light" id="nd-d-compartilhar" disabled title="Demanda sigilosa não é compartilhada"><i class="bi bi-lock"></i> Sigilosa: não compartilhar</button>'
          : '<button type="button" class="btn btn-light" id="nd-d-compartilhar"><i class="bi bi-share"></i> Compartilhar resumo</button>'}
        <button type="button" class="btn btn-outline-danger" id="nd-d-excluir"><i class="bi bi-trash"></i> Excluir</button>
      </div>
      ${historicoHtml(d.historico)}`;

  const coletarDemanda = (area, d) => {
    d.origem = area.querySelector('#nd-d-origem-edit').value;
    const escolaId = area.querySelector('#nd-d-escola-edit').value || null;
    d.escola_id = escolaId;
    d.escola = escolaId ? escolaPorId(escolaId)?.nome : null;
    d.assunto = area.querySelector('#nd-d-assunto-edit').value.trim();
    d.descricao = area.querySelector('#nd-d-descricao-edit').value.trim();
    d.sigilo = area.querySelector('#nd-d-sigilo-edit').value;
    d.situacao = area.querySelector('#nd-d-situacao-edit').value;
    d.data_recebimento = area.querySelector('#nd-d-recebimento-edit').value || d.data_recebimento;
    d.prazo_resposta = area.querySelector('#nd-d-prazo-edit').value || null;
    d.codigo_edocs = area.querySelector('#nd-d-edocs-edit').value.trim();
    d.data_resposta = area.querySelector('#nd-d-data-resposta-edit').value || null;
    d.providencias = area.querySelector('#nd-d-providencias-edit').value.trim();
    d.resposta = area.querySelector('#nd-d-resposta-edit').value.trim();
    return d;
  };

  const desenharDemandas = area => {
    const aberta = dados.demandas.find(d => d.id === abertoDemandaId);
    const cabecalho = `
      <p class="small text-secondary">Fila das demandas específicas (${BASE_DEMANDA}): denúncia, Fale Conosco,
        Ministério Público/Justiça/PGE, cidadão por E-Docs/e-mail/presencial e Unidade Central SEDU — com prazo de
        resposta, providências e histórico. Sigilosa só você lê e nunca vai para painel, exportação ou compartilhamento. ${botaoNorma('090-R')}</p>
      ${aviso ? `<p class="aviso-offline">${Utils.esc(aviso)}</p>` : ''}`;
    if (aberta) {
      area.innerHTML = cabecalho + detalheDemandaHtml(aberta);
      ligarNormas(area);
      const salvarComEvento = async evento => {
        const situacaoAntes = aberta.situacao;
        coletarDemanda(area, aberta);
        if (!aberta.assunto) { Utils.toast('Informe o assunto da demanda.', 'erro'); return; }
        if (aberta.situacao === 'respondida' && !aberta.data_resposta) aberta.data_resposta = Utils.hojeISO();
        const andamento = area.querySelector('#nd-d-andamento').value.trim();
        const ev = evento || (andamento ? 'Andamento registrado'
          : situacaoAntes !== aberta.situacao
            ? `Situação: ${SITUACOES_DEMANDA[situacaoAntes] || situacaoAntes} → ${SITUACOES_DEMANDA[aberta.situacao] || aberta.situacao}`
            : 'Dados atualizados');
        aberta.historico = [...(aberta.historico || []),
          { data: Utils.hojeISO(), evento: ev, detalhe: andamento }];
        try {
          await salvarDemanda(aberta);
          Utils.toast('Demanda salva.');
          redesenhar();
        } catch (e) { Utils.erro(e); }
      };
      area.querySelector('#nd-d-voltar').onclick = () => { abertoDemandaId = null; redesenhar(); };
      area.querySelector('#nd-d-salvar').onclick = () => salvarComEvento();
      area.querySelector('#nd-d-marcar-respondida').onclick = () => {
        area.querySelector('#nd-d-situacao-edit').value = 'respondida';
        if (!area.querySelector('#nd-d-data-resposta-edit').value) area.querySelector('#nd-d-data-resposta-edit').value = Utils.hojeISO();
        salvarComEvento('Demanda respondida');
      };
      area.querySelector('#nd-d-marcar-concluida').onclick = () => {
        area.querySelector('#nd-d-situacao-edit').value = 'concluida';
        salvarComEvento('Demanda concluída');
      };
      const btnComp = area.querySelector('#nd-d-compartilhar');
      if (btnComp && !btnComp.disabled) btnComp.onclick = () => {
        coletarDemanda(area, aberta);
        const resumo = resumoCompartilhavelDemanda(aberta);
        if (!resumo) { Utils.toast('Demanda sigilosa não é compartilhada.', 'erro'); return; }
        Utils.compartilhar({ titulo: `Demanda específica — ${aberta.assunto}`, texto: resumo });
      };
      area.querySelector('#nd-d-excluir').onclick = async () => {
        if (!confirm('Excluir esta demanda? Essa ação não pode ser desfeita.')) return;
        const { error } = await Db.client.from('demandas_especificas').delete().eq('id', aberta.id);
        if (error) { Utils.erro(error); return; }
        abertoDemandaId = null;
        Utils.toast('Demanda excluída.');
        redesenhar();
      };
      return;
    }
    const abertas = dados.demandas.filter(d => DEMANDA_ABERTA(d.situacao));
    const vencidas = abertas.filter(d => d.prazo_resposta && d.prazo_resposta < Utils.hojeISO()).length;
    const sigilosas = abertas.filter(d => d.sigilo === 'sigiloso').length;
    area.innerHTML = cabecalho + `
      <div class="gv-resumo" aria-label="Resumo das demandas">
        <div class="gv-resumo-item"><strong>${abertas.length}</strong><span>demandas abertas</span></div>
        <div class="gv-resumo-item"><strong>${vencidas}</strong><span>prazo de resposta vencido</span></div>
        <div class="gv-resumo-item"><strong>${sigilosas}</strong><span>sigilosas abertas</span></div>
        <div class="gv-resumo-item"><strong>${dados.demandas.length}</strong><span>registradas no total</span></div>
      </div>
      <div class="gv-filtros">
        <div>
          <label class="form-label" for="nd-f-situacao">Situação</label>
          <select id="nd-f-situacao" class="form-select">
            <option value="">Todas as situações</option>
            ${Object.entries(SITUACOES_DEMANDA).map(([v, r]) => `<option value="${v}" ${fDem.situacao === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="nd-f-sigilo">Sigilo</label>
          <select id="nd-f-sigilo" class="form-select">
            <option value="">Normal e sigilosa</option>
            <option value="normal" ${fDem.sigilo === 'normal' ? 'selected' : ''}>Somente normais</option>
            <option value="sigiloso" ${fDem.sigilo === 'sigiloso' ? 'selected' : ''}>Somente sigilosas</option>
          </select>
        </div>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="nd-d-nova"><i class="bi bi-plus-lg"></i> Nova demanda</button>
      </div>
      <div id="nd-d-lista">${listaDemandasHtml()}</div>`;
    ligarNormas(area);
    area.querySelector('#nd-d-nova').onclick = () => novaDemanda();
    const religar = () => {
      area.querySelector('#nd-d-lista').innerHTML = listaDemandasHtml();
      ligarListaDemandas(area);
    };
    area.querySelector('#nd-f-situacao').onchange = e => { fDem.situacao = e.target.value; religar(); };
    area.querySelector('#nd-f-sigilo').onchange = e => { fDem.sigilo = e.target.value; religar(); };
    ligarListaDemandas(area);
  };

  const ligarListaDemandas = area => {
    area.querySelectorAll('[data-acao="abrir-demanda"]').forEach(el => {
      const abrir = () => { abertoDemandaId = el.closest('.item').dataset.id; redesenhar(); };
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) abrir(); });
    });
  };

  // ctx: { escolasObj, visitas, pastas } vindos da Regulação.
  const desenhar = async (area, aba, ctx) => {
    areaAtual = area; abaAtual = aba; ctxAtual = ctx;
    await carregar(ctx);
    if (aba === 'demandas') desenharDemandas(area);
    else desenharNotificacoes(area);
    if (presetPendente && aba === 'notificacoes') {
      const preset = presetPendente;
      presetPendente = null;
      novaNotificacao(preset);
    }
  };

  const abrirNotificacao = id => { abertoNotifId = id; };
  const abrirDemanda = id => { abertoDemandaId = id; };

  return {
    desenhar, prepararNova, abrirNotificacao, abrirDemanda,
    gerarTextoNotificacao, statusEfetivo, origensDisponiveis,
    resumoCompartilhavelDemanda, diasPara,
    ORIGENS_NOTIF, STATUS_NOTIF, ORIGENS_DEMANDA, SITUACOES_DEMANDA,
    BASE_NOTIF, BASE_DEMANDA
  };
})();
