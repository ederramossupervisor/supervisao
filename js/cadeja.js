// Fluxo CadEJA: lê a planilha do portal, encaminha cada cidadão à escola de EJA por e-mail
// e guarda as mensagens enviadas e as respostas das escolas.
const Cadeja = (() => {
  const MUNICIPIOS = ['Afonso Cláudio', 'Brejetuba', 'Conceição do Castelo', 'Domingos Martins', 'Laranja da Terra', 'Santa Maria de Jetibá', 'Venda Nova do Imigrante'];
  // vizinhos dentro da regional, para sugerir escola fora do município quando não há oferta local
  const VIZINHOS = {
    'Afonso Cláudio': ['Laranja da Terra', 'Santa Maria de Jetibá', 'Domingos Martins', 'Brejetuba', 'Conceição do Castelo'],
    'Brejetuba': ['Afonso Cláudio', 'Conceição do Castelo', 'Laranja da Terra'],
    'Conceição do Castelo': ['Venda Nova do Imigrante', 'Brejetuba', 'Domingos Martins', 'Afonso Cláudio'],
    'Domingos Martins': ['Venda Nova do Imigrante', 'Conceição do Castelo', 'Santa Maria de Jetibá', 'Afonso Cláudio'],
    'Laranja da Terra': ['Afonso Cláudio', 'Santa Maria de Jetibá', 'Brejetuba'],
    'Santa Maria de Jetibá': ['Afonso Cláudio', 'Laranja da Terra', 'Domingos Martins'],
    'Venda Nova do Imigrante': ['Conceição do Castelo', 'Domingos Martins']
  };
  const ETAPAS = [['eja_anos_iniciais', 'Anos iniciais'], ['eja_anos_finais', 'Anos finais'], ['eja_medio', 'Ensino Médio']];
  const FLEX = 'Flexível (semipresencial)';
  // cadastro padrão das escolas de EJA/NEEJA da regional (levantamento de 20/12/2026)
  const PADRAO = [
    { nome: 'EEEFM José Cupertino', email: 'escolajosecupertino@sedu.es.gov.br', municipio: 'Afonso Cláudio', rede: 'Estadual', modalidade: 'NEEJA', turno: FLEX, eja_anos_iniciais: true, eja_anos_finais: true, eja_medio: true, observacao: 'EJA presencial encerrada em 2025; hoje só NEEJA.' },
    { nome: "EMEF Augusta Lamas D'Ávila", email: 'em.augustalamas@afonsoclaudio.es.gov.br', municipio: 'Afonso Cláudio', rede: 'Municipal', modalidade: 'EJA presencial', turno: 'Noturno', eja_anos_iniciais: true, observacao: 'EJA 1º segmento retomada em 2025.' },
    { nome: 'EEEFM Álvaro Castelo', email: 'escolaalvarocastelo@sedu.es.gov.br', municipio: 'Brejetuba', rede: 'Estadual', modalidade: 'NEEJA', turno: FLEX, eja_anos_iniciais: true, eja_anos_finais: true, eja_medio: true },
    { nome: 'EEEFM Profª Aldy Soares Merçon Vargas', email: 'escolaaldy@sedu.es.gov.br', municipio: 'Conceição do Castelo', rede: 'Estadual', modalidade: 'EJA presencial', turno: 'Noturno', eja_anos_finais: true, eja_medio: true },
    { nome: 'CEEFMTI Elisa Paiva', email: 'ceefmtielisapaiva@sedu.es.gov.br', municipio: 'Conceição do Castelo', rede: 'Estadual', modalidade: 'EJA presencial', eja_medio: true, sugerir: false, observacao: 'Sem EJA em 2025/2026; EJA Profissional (Médio) a partir de 2027. Não sugerir para demandas atuais.' },
    { nome: 'EEEFM Teófilo Paulino', email: 'escolateofilo@sedu.es.gov.br', municipio: 'Domingos Martins', rede: 'Estadual', modalidade: 'NEEJA', turno: FLEX, eja_anos_iniciais: true, eja_anos_finais: true, eja_medio: true, observacao: 'NEEJA autorizado em 2026 (Portaria SEDU 102-R).' },
    { nome: 'EEEFM Luiz Jouffroy', email: 'escolaluiz@sedu.es.gov.br', municipio: 'Laranja da Terra', rede: 'Estadual', modalidade: 'NEEJA', turno: FLEX, eja_anos_finais: true, eja_medio: true, observacao: '1º segmento a confirmar.' },
    { nome: 'EEEFM Graça Aranha', email: 'escolagracaaranha@sedu.es.gov.br', municipio: 'Santa Maria de Jetibá', rede: 'Estadual', modalidade: 'EJA + NEEJA', turno: 'Noturno / flexível', eja_anos_iniciais: true, eja_anos_finais: true, eja_medio: true },
    { nome: 'EEEFM Fioravante Caliman', email: 'escolafioravante@sedu.es.gov.br', municipio: 'Venda Nova do Imigrante', rede: 'Estadual', modalidade: 'NEEJA', turno: FLEX, eja_anos_finais: true, eja_medio: true, observacao: '1º segmento incerto: título da Res. CEE 9.200/2026 cita, Art. 2º aprova só 2º segmento + Médio. Confirmar com a escola.' }
  ];

  // ---------------------------------------------------------------- sugestão de escola
  const semAcento = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  // etapa demandada a partir da escolaridade informada no CadEJA; null = não identificável (escolha manual)
  const etapaDemanda = escolaridade => {
    const t = semAcento(escolaridade);
    if (!t) return null;
    if (/nao alfabetiz|sem escolaridade|alfabetiza|series iniciais|anos iniciais|1.? segmento/.test(t)) return 'eja_anos_iniciais';
    if (/series finais|anos finais|2.? segmento/.test(t)) return 'eja_anos_finais';
    if (/ensino medio|medio/.test(t)) return 'eja_medio';
    if (/fundamental/.test(t)) return 'eja_anos_finais';
    return null;
  };
  const rotuloEtapa = campo => ETAPAS.find(([c]) => c === campo)?.[1] ?? '';
  const etapasOfertadas = e => ETAPAS.filter(([c]) => e[c]).map(([, r]) => r);
  // sugere escola ativa do mesmo município que cubra a etapa; sem oferta local, a do município vizinho.
  // Entre candidatas, prefere a mais específica (menos etapas ofertadas). Retorna { escola, fora, etapa } ou null.
  const sugerirEscola = (cidadao, lista) => {
    const etapa = etapaDemanda(cidadao.escolaridade);
    if (!etapa) return null;
    const candidatas = (lista ?? escolas).filter(e => e.ativa && e.sugerir !== false && e[etapa]);
    if (!candidatas.length) return null;
    const mun = MUNICIPIOS.find(m => semAcento(m) === semAcento(cidadao.municipio));
    const ordem = mun ? [mun, ...(VIZINHOS[mun] ?? []), ...MUNICIPIOS.filter(m => m !== mun && !(VIZINHOS[mun] ?? []).includes(m))] : MUNICIPIOS;
    for (const m of ordem) {
      const doMunicipio = candidatas.filter(e => semAcento(e.municipio) === semAcento(m))
        .sort((a, b) => etapasOfertadas(a).length - etapasOfertadas(b).length || a.nome.localeCompare(b.nome));
      if (doMunicipio.length) return { escola: doMunicipio[0], fora: !!mun && m !== mun, etapa };
    }
    return null;
  };

  const STATUS = { pendente: 'Aguardando envio', enviado: 'Aguardando resposta', respondido: 'Respondido', encerrado: 'Encerrado' };
  const CLASSE_STATUS = { pendente: '', enviado: 'chip-alerta', respondido: 'chip-ok', encerrado: '' };

  const TEMPLATE_ASSUNTO = 'CadEJA: {nome} deseja retornar aos estudos';
  const TEMPLATE_CORPO = `{saudacao}

Prezados(as),

O(a) cidadão(ã) abaixo manifestou, pela plataforma CadEJA, o desejo de retornar aos estudos na Educação de Jovens e Adultos (EJA). Solicito que a escola entre em contato com o(a) estudante para orientá-lo(a) sobre a matrícula.

{dados}

Peço a gentileza de responder a este e-mail informando o resultado do contato (matrícula realizada, sem retorno, entre outros).`;

  let aba = 'novo';
  let escolas = [];
  let desmarcados = new Set();   // pendentes que o usuário tirou do envio
  let resumoImportacao = null;
  let filtroStatus = '';
  let busca = '';

  const sb = () => Db.client;
  const dataHora = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const guardado = (k, padrao) => { try { return localStorage.getItem(k) ?? padrao; } catch (_) { return padrao; } };
  const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* sem armazenamento */ } };
  const saudacao = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia.' : h < 18 ? 'Boa tarde.' : 'Boa noite.'; };
  const emailValido = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  // ---------------------------------------------------------------- texto do e-mail
  const blocoDados = c => [
    `Nome: ${c.nome}`,
    `Telefone: ${c.telefone || 'não informado'}`,
    c.outro_contato ? `Outro contato: ${c.outro_contato}` : null,
    c.municipio ? `Município: ${c.municipio}` : null,
    c.bairro ? `Região: ${c.bairro}` : null,
    c.escolaridade ? `Escolaridade informada: ${c.escolaridade}` : null,
    c.turno ? `Turno preferido: ${c.turno}` : null,
    /^sim/i.test(c.pcd || '') ? `Pessoa com deficiência: sim${c.deficiencia ? ` (${c.deficiencia})` : ''}` : null,
    `Protocolo CadEJA: ${c.protocolo}`
  ].filter(Boolean).join('\n');

  const preencher = (modelo, c) => modelo
    .replaceAll('{saudacao}', saudacao())
    .replaceAll('{dados}', blocoDados(c))
    .replaceAll('{assinatura}', '')
    .replaceAll('{nome}', c.nome)
    .replaceAll('{telefone}', c.telefone || '')
    .replaceAll('{protocolo}', c.protocolo)
    // “Atenciosamente” e a assinatura são colocados pelo envio; evita repetir se o modelo já tiver
    .replace(/\s*atenciosamente,?[\s\S]*$/i, '');

  // ---------------------------------------------------------------- tarefa recorrente "Verificar CadEJA"
  const tarefasCadeja = async () => {
    const { data, error } = await sb().from('tarefas').select('id, titulo, prazo, descricao, serie_id')
      .eq('status', 'pendente').ilike('titulo', '%cadeja%').order('prazo', { ascending: true, nullsFirst: false });
    if (error) throw error;
    return Tarefas.proximasDaSerie(data);
  };

  const concluirTarefa = async (id, texto) => {
    const { data: t } = await sb().from('tarefas').select('descricao').eq('id', id).single();
    const descricao = [t?.descricao, `${Utils.fmtData(Utils.hojeISO())}: ${texto}`].filter(Boolean).join('\n');
    const { error } = await sb().from('tarefas').update({ status: 'concluida', concluida_em: new Date().toISOString(), descricao }).eq('id', id);
    if (error) throw error;
  };

  // ---------------------------------------------------------------- envio
  // Envia pelo Apps Script (conta do próprio usuário). Ação 'email' do apps-script/Code.gs
  // A imagem da assinatura (img/assinatura-email.png) vai junto; o script a coloca no fim do e-mail
  let assinaturaImagem;
  const carregarAssinatura = () => assinaturaImagem ??= fetch('img/assinatura-email.png')
    .then(r => (r.ok ? r.blob() : Promise.reject(new Error('sem imagem'))))
    .then(b => new Promise((ok, erro) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = erro; f.readAsDataURL(b); }))
    .catch(() => null);
  const enviarEmail = async ({ para, assunto, corpo }) =>
    Drive.chamar({ acao: 'email', para, assunto, corpo, assinatura: await carregarAssinatura() });

  const registrarEnvio = async (c, escola, assunto, corpo) => {
    const agora = new Date().toISOString();
    const { error } = await sb().from('cadeja_encaminhamentos').update({
      status: 'enviado', escola_id: escola.id, escola_nome: escola.nome, escola_email: escola.email, enviado_em: agora
    }).eq('id', c.id);
    if (error) throw error;
    const { error: e2 } = await sb().from('cadeja_mensagens').insert({
      encaminhamento_id: c.id, tipo: 'enviado', assunto, texto: `Para: ${escola.nome} <${escola.email}>\n\n${corpo}\n\nAtenciosamente,`
    });
    if (e2) throw e2;
  };

  const restantesPendentes = async () => {
    const { count, error } = await sb().from('cadeja_encaminhamentos').select('id', { count: 'exact', head: true }).eq('status', 'pendente');
    if (error) throw error;
    return count ?? 0;
  };

  const finalizarLote = async (view, enviados, falhas, tarefaId) => {
    let resumo = `${enviados} e-mail${enviados === 1 ? '' : 's'} enviado${enviados === 1 ? '' : 's'}.`;
    let tarefaOk = false;
    if (!falhas) {
      const restam = await restantesPendentes();
      if (restam) resumo += ` ${restam} continua${restam === 1 ? '' : 'm'} sem envio (desmarcado${restam === 1 ? '' : 's'}), por isso a tarefa de verificação não foi concluída.`;
      else if (tarefaId) {
        await concluirTarefa(tarefaId, `CadEJA verificado: ${enviados} cidadão${enviados === 1 ? '' : 's'} encaminhado${enviados === 1 ? '' : 's'} às escolas.`);
        tarefaOk = true;
        resumo += ' A tarefa de verificação do CadEJA foi concluída automaticamente.';
      }
    } else resumo += ` ${falhas} falharam e continuam na lista para nova tentativa; a tarefa só é concluída quando todos forem enviados.`;
    return { resumo, tarefaOk };
  };

  const modoManual = (view, lote, mensagens, tarefaId) => {
    const el = Modal.abrir({
      titulo: 'Envio manual',
      corpo: `
        <p class="small text-secondary">O envio automático não está disponível (veja a nota abaixo). Abra cada e-mail, envie e marque como enviado.</p>
        <ul class="lista">${lote.map(({ c, escola }, i) => `
          <li class="item" data-i="${i}">
            <div class="item-corpo"><div class="item-titulo">${Utils.esc(c.nome)}</div><div class="item-meta"><span>${Utils.esc(escola.nome)}</span></div></div>
            <div class="d-flex gap-2">
              <a class="btn btn-sm btn-outline-primary" href="mailto:${escola.email}?subject=${encodeURIComponent(mensagens[i].assunto)}&body=${encodeURIComponent(mensagens[i].corpo.replace(/\n/g, '\r\n'))}"><i class="bi bi-envelope"></i> Abrir</a>
              <button type="button" class="btn btn-sm btn-light" data-feito><i class="bi bi-check2"></i> Enviado</button>
            </div>
          </li>`).join('')}</ul>
        <p class="small text-secondary mb-0">Para o envio automático, use o <code>apps-script/Code.gs</code> atualizado no seu Apps Script e publique uma nova versão.</p>`,
      rodape: '<button type="button" class="btn btn-primary" data-bs-dismiss="modal">Fechar</button>'
    });
    el.querySelectorAll('[data-feito]').forEach(b => {
      b.onclick = async () => {
        const i = Number(b.closest('li').dataset.i);
        b.disabled = true;
        try {
          await registrarEnvio(lote[i].c, lote[i].escola, mensagens[i].assunto, mensagens[i].corpo);
          b.closest('li').style.opacity = .5;
          b.textContent = 'Registrado';
          lote[i].feito = true;
          if (lote.every(x => x.feito)) {
            const { resumo } = await finalizarLote(view, lote.length, 0, tarefaId);
            Utils.toast(resumo);
          }
        } catch (e) { Utils.erro(e); b.disabled = false; }
      };
    });
    el.addEventListener('hidden.bs.modal', () => render(view), { once: true });
  };

  const enviarLote = async (view, pendentes, tarefaId) => {
    const lote = pendentes.filter(c => !desmarcados.has(c.id)).map(c => ({ c, escola: escolas.find(e => e.id === c.escola_id) }));
    if (!lote.length) { Utils.toast('Selecione ao menos um cidadão.', 'erro'); return; }
    const semEscola = lote.filter(x => !x.escola);
    if (semEscola.length) { Utils.toast(`Escolha a escola de ${semEscola.length} cidadão(s) antes de enviar.`, 'erro'); return; }

    const porEscola = new Map();
    lote.forEach(({ escola }) => porEscola.set(escola.nome, (porEscola.get(escola.nome) ?? 0) + 1));

    const el = Modal.abrir({
      titulo: `Enviar ${lote.length} e-mail${lote.length > 1 ? 's' : ''}`,
      rotuloSalvar: 'Enviar agora',
      corpo: `
        <p class="mb-2">Será enviado <strong>um e-mail por cidadão</strong>:</p>
        <ul class="small">${[...porEscola].map(([n, q]) => `<li>${Utils.esc(n)}: ${q}</li>`).join('')}</ul>
        <label class="form-label" for="cj-assunto">Assunto</label>
        <input id="cj-assunto" class="form-control mb-3" value="${Utils.esc(guardado('cadeja-assunto', TEMPLATE_ASSUNTO))}">
        <label class="form-label" for="cj-corpo">Texto <span class="text-muted small">(use {nome}, {dados}, {saudacao})</span></label>
        <textarea id="cj-corpo" class="form-control texto-email mb-3" rows="14">${Utils.esc(guardado('cadeja-corpo-v2', TEMPLATE_CORPO))}</textarea>
        <details><summary class="small">Ver como ficará o primeiro e-mail</summary><pre class="texto-email small mt-2 mb-0" id="cj-previa" style="white-space:pre-wrap"></pre></details>
        <p class="small text-secondary mb-0 mt-2">No envio automático, “Atenciosamente,” e a imagem da sua assinatura são adicionados ao final.</p>`,
      aoSalvar: async root => {
        const assuntoModelo = root.querySelector('#cj-assunto').value.trim();
        const corpoModelo = root.querySelector('#cj-corpo').value;
        if (!assuntoModelo || !corpoModelo.trim()) { Utils.toast('Preencha o assunto e o texto.', 'erro'); return false; }
        guardar('cadeja-assunto', assuntoModelo);
        guardar('cadeja-corpo-v2', corpoModelo);
        const mensagens = lote.map(({ c }) => ({ assunto: preencher(assuntoModelo, c), corpo: preencher(corpoModelo, c) }));
        executar(view, lote, mensagens, tarefaId);
        return false; // o próprio executar() troca o conteúdo da janela
      }
    });
    const atualizarPrevia = () => {
      el.querySelector('#cj-previa').textContent =
        `Para: ${lote[0].escola.email}\nAssunto: ${preencher(el.querySelector('#cj-assunto').value, lote[0].c)}\n\n${preencher(el.querySelector('#cj-corpo').value, lote[0].c)}\n\nAtenciosamente,\n[imagem da assinatura]`;
    };
    el.querySelector('#cj-assunto').addEventListener('input', atualizarPrevia);
    el.querySelector('#cj-corpo').addEventListener('input', atualizarPrevia);
    atualizarPrevia();
  };

  const executar = async (view, lote, mensagens, tarefaId) => {
    const el = Modal.abrir({
      titulo: 'Enviando…',
      corpo: `<div class="progress mb-2" role="progressbar" aria-label="Progresso do envio"><div class="progress-bar" id="cj-barra" style="width:0%"></div></div>
              <p class="mb-2" id="cj-status">Preparando…</p><ul class="small mb-0" id="cj-erros"></ul>`,
      rodape: '<button type="button" class="btn btn-light" data-bs-dismiss="modal" id="cj-fechar" disabled>Fechar</button>'
    });
    let enviados = 0, falhas = 0;
    for (let i = 0; i < lote.length; i++) {
      const { c, escola } = lote[i];
      el.querySelector('#cj-status').textContent = `Enviando ${i + 1} de ${lote.length}: ${c.nome}`;
      try {
        await enviarEmail({ para: escola.email, assunto: mensagens[i].assunto, corpo: mensagens[i].corpo });
        try { await registrarEnvio(c, escola, mensagens[i].assunto, mensagens[i].corpo); }
        catch (e) { throw new Error(`o e-mail foi enviado, mas o registro falhou (${e.message}). Marque manualmente.`); }
        enviados++;
      } catch (e) {
        if (i === 0 && !enviados) {
          // provável envio automático indisponível: oferece o modo manual
          el.querySelector('#cj-status').textContent = '';
          el.querySelector('#cj-erros').innerHTML = `<li class="text-danger">${Utils.esc(e.message)}</li>`;
          el.querySelector('.modal-footer').innerHTML = '<button type="button" class="btn btn-primary" id="cj-manual">Enviar manualmente</button><button type="button" class="btn btn-light" data-bs-dismiss="modal">Fechar</button>';
          el.querySelector('#cj-manual').onclick = () => modoManual(view, lote, mensagens, tarefaId);
          return;
        }
        falhas++;
        el.querySelector('#cj-erros').insertAdjacentHTML('beforeend', `<li class="text-danger">${Utils.esc(c.nome)}: ${Utils.esc(e.message)}</li>`);
      }
      el.querySelector('#cj-barra').style.width = `${Math.round(((i + 1) / lote.length) * 100)}%`;
    }
    let resumo = '';
    try { ({ resumo } = await finalizarLote(view, enviados, falhas, tarefaId)); } catch (e) { resumo = `Enviados: ${enviados}. Erro ao concluir a tarefa: ${e.message}`; }
    el.querySelector('.modal-title').textContent = falhas ? 'Envio concluído com falhas' : 'Envio concluído';
    el.querySelector('#cj-status').textContent = resumo;
    el.querySelector('#cj-fechar').disabled = false;
    el.addEventListener('hidden.bs.modal', () => render(view), { once: true });
  };

  // ---------------------------------------------------------------- aba: Novo envio
  const importar = async arquivo => {
    const registros = CadejaCsv.parsear(CadejaCsv.decodificar(await arquivo.arrayBuffer()));
    const { data: existentes, error } = await sb().from('cadeja_encaminhamentos').select('id, protocolo, status');
    if (error) throw error;
    const porProtocolo = new Map(existentes.map(e => [e.protocolo, e]));
    const aguardando = registros.filter(CadejaCsv.aguardandoContato);

    const novos = aguardando.filter(r => !porProtocolo.has(r.protocolo));
    const jaEncaminhados = aguardando.filter(r => porProtocolo.has(r.protocolo) && porProtocolo.get(r.protocolo).status !== 'pendente').length;
    // pendentes que o CadEJA já mostra como contatados saem da fila
    const resolvidos = registros.filter(r => !CadejaCsv.aguardandoContato(r) && porProtocolo.get(r.protocolo)?.status === 'pendente');

    if (novos.length) {
      const linhas = novos.map(r => ({
        protocolo: r.protocolo, nome: r.nome, telefone: r.telefone || null, outro_contato: r.outro_contato || null,
        municipio: r.municipio || null, bairro: r.bairro || null, escolaridade: r.escolaridade || null, turno: r.turno || null,
        pcd: r.pcd || null, deficiencia: r.deficiencia || null, data_cadastro: r.data_cadastro, situacao_cadeja: r.situacao
      }));
      const { error: e1 } = await sb().from('cadeja_encaminhamentos').insert(linhas);
      if (e1) throw e1;
    }
    for (const r of resolvidos) {
      const { error: e2 } = await sb().from('cadeja_encaminhamentos').update({
        status: 'encerrado', situacao_cadeja: r.situacao, observacoes: `CadEJA informou: ${r.situacao}`
      }).eq('id', porProtocolo.get(r.protocolo).id);
      if (e2) throw e2;
    }
    return { total: registros.length, aguardando: aguardando.length, novos: novos.length, jaEncaminhados, resolvidos: resolvidos.length };
  };

  const renderNovo = async (box, view) => {
    const [pend, tarefas] = await Promise.all([
      sb().from('cadeja_encaminhamentos').select('*').eq('status', 'pendente').order('nome'),
      tarefasCadeja().catch(() => [])
    ]);
    if (pend.error) throw pend.error;
    const pendentes = pend.data;
    const ativas = escolas.filter(e => e.ativa);
    const opcoes = sel => `<option value="">Escolha a escola…</option>` + ativas.map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${Utils.esc(e.nome)}${e.municipio ? ` (${Utils.esc(e.municipio)})` : ''}</option>`).join('');
    // pré-seleção automática (editável): só para quem ainda não tem escola escolhida
    const sugestoes = new Map(pendentes.filter(c => !c.escola_id).map(c => [c.id, sugerirEscola(c, ativas)]).filter(([, s]) => s));
    const r = resumoImportacao;

    box.innerHTML = `
      <section class="cartao">
        <h2 class="secao">1. Suba a planilha do CadEJA</h2>
        <p class="small text-secondary">Baixe “solicitações de vagas” no portal e selecione o arquivo (.csv). Só entram na lista os cidadãos com situação <strong>Aguardando contato</strong> que você ainda não encaminhou.</p>
        <div class="d-flex flex-wrap gap-2 align-items-center">
          <input type="file" id="cj-arquivo" accept=".csv,text/csv" class="form-control" style="max-width:420px">
        </div>
        ${r ? `<p class="small mt-3 mb-0"><i class="bi bi-check2-circle text-success"></i> Planilha lida: ${r.total} inscrito${r.total === 1 ? '' : 's'}; ${r.aguardando} aguardando contato.
          ${r.novos ? `<strong>${r.novos} novo${r.novos === 1 ? '' : 's'}</strong> na lista.` : 'Nenhum novo.'}
          ${r.jaEncaminhados ? ` ${r.jaEncaminhados} já foi${r.jaEncaminhados === 1 ? '' : 'ram'} encaminhado${r.jaEncaminhados === 1 ? '' : 's'} por você (aguardam retorno das escolas).` : ''}
          ${r.resolvidos ? ` ${r.resolvidos} saiu${r.resolvidos === 1 ? '' : 'ram'} da fila por já constar${r.resolvidos === 1 ? '' : 'em'} como contatado${r.resolvidos === 1 ? '' : 's'} no CadEJA.` : ''}</p>` : ''}
      </section>

      <section class="cartao">
        <h2 class="secao">2. Escolha a escola de cada cidadão <span class="contagem">${pendentes.length}</span></h2>
        <p class="small text-secondary">A escola vem pré-selecionada pela sugestão automática (mesmo município e etapa ofertada); confira e troque se precisar antes de enviar.</p>
        ${!ativas.length ? `<p class="mb-0">Cadastre as escolas que ofertam EJA na aba <a href="#cadeja" data-ir="escolas">Escolas</a>.</p>` :
          !pendentes.length ? Utils.vazio('Ninguém aguardando envio.', 'Suba uma planilha acima. Se o CadEJA não tiver ninguém novo, você pode concluir a tarefa de verificação abaixo.') : `
          <div class="d-flex flex-wrap gap-2 align-items-center mb-3">
            <span class="small">Mesma escola para quem ficou sem sugestão:</span>
            <select id="cj-todos" class="form-select form-select-sm" style="width:auto;max-width:100%">${opcoes('')}</select>
            <button type="button" class="btn btn-sm btn-light" id="cj-aplicar">Aplicar</button>
          </div>
          <div class="table-responsive"><table class="table table-sm align-middle">
            <thead><tr><th style="width:2rem"><input type="checkbox" class="form-check-input" id="cj-todos-check" checked aria-label="Selecionar todos"></th><th>Cidadão</th><th>Escolaridade / turno</th><th style="min-width:14rem">Escola</th></tr></thead>
            <tbody>${pendentes.map(c => `
              <tr data-id="${c.id}">
                <td><input type="checkbox" class="form-check-input cj-sel" ${desmarcados.has(c.id) ? '' : 'checked'} aria-label="Enviar para ${Utils.esc(c.nome)}"></td>
                <td><strong>${Utils.esc(c.nome)}</strong><div class="small text-secondary">${Utils.esc(c.telefone || 'sem telefone')}${c.outro_contato ? ` · ${Utils.esc(c.outro_contato)}` : ''}${c.bairro ? `<br>${Utils.esc(c.bairro)}` : ''}</div></td>
                <td class="small">${Utils.esc(c.escolaridade || '—')}<br>${Utils.esc(c.turno || '')}</td>
                <td><select class="form-select form-select-sm cj-escola" aria-label="Escola de ${Utils.esc(c.nome)}">${opcoes(c.escola_id ?? sugestoes.get(c.id)?.escola.id)}</select>
                ${sugestoes.has(c.id) ? `<div class="small ${sugestoes.get(c.id).fora ? 'text-warning-emphasis' : 'text-secondary'}"><i class="bi bi-lightbulb"></i> Sugerida: ${sugestoes.get(c.id).fora ? `sem oferta de ${rotuloEtapa(sugestoes.get(c.id).etapa).toLowerCase()} em ${Utils.esc(c.municipio)} — escola de ${Utils.esc(sugestoes.get(c.id).escola.municipio)} (fora do município)` : `mesmo município, oferta ${rotuloEtapa(sugestoes.get(c.id).etapa).toLowerCase()}`}</div>` : ''}</td>
              </tr>`).join('')}</tbody></table></div>`}
      </section>

      <section class="cartao">
        <h2 class="secao">3. Envie</h2>
        <div class="mb-3">
          <label class="form-label" for="cj-tarefa">Tarefa recorrente a concluir quando todos forem enviados</label>
          <select id="cj-tarefa" class="form-select">
            ${tarefas.length ? tarefas.map(t => `<option value="${t.id}">${Utils.esc(t.titulo)}${t.prazo ? ` (${Utils.fmtData(t.prazo)})` : ''}</option>`).join('') : ''}
            <option value="">${tarefas.length ? 'Não concluir nenhuma tarefa' : 'Nenhuma tarefa com “CadEJA” no título'}</option>
          </select>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-primary" id="cj-enviar" ${pendentes.length && ativas.length ? '' : 'disabled'}><i class="bi bi-envelope"></i> Enviar e-mails</button>
          ${!pendentes.length ? `<button type="button" class="btn btn-outline-primary" id="cj-nada" ${tarefas.length ? '' : 'disabled'}><i class="bi bi-check2"></i> Nada a encaminhar: concluir tarefa</button>` : ''}
        </div>
      </section>`;

    const arquivo = box.querySelector('#cj-arquivo');
    arquivo.onchange = async () => {
      if (!arquivo.files[0]) return;
      arquivo.disabled = true;
      try { resumoImportacao = await importar(arquivo.files[0]); desmarcados = new Set(); await render(view); }
      catch (e) { Utils.erro(e); arquivo.disabled = false; arquivo.value = ''; }
    };
    box.querySelector('[data-ir]')?.addEventListener('click', e => { e.preventDefault(); aba = 'escolas'; render(view); });

    if (pendentes.length) {
      box.querySelectorAll('.cj-escola').forEach(s => {
        s.onchange = async () => {
          const id = s.closest('tr').dataset.id;
          const { error } = await sb().from('cadeja_encaminhamentos').update({ escola_id: s.value || null }).eq('id', id);
          if (error) Utils.erro(error); else pendentes.find(p => p.id === id).escola_id = s.value || null;
        };
      });
      box.querySelectorAll('.cj-sel').forEach(c => {
        c.onchange = () => { const id = c.closest('tr').dataset.id; c.checked ? desmarcados.delete(id) : desmarcados.add(id); };
      });
      box.querySelector('#cj-todos-check').onchange = e => {
        box.querySelectorAll('.cj-sel').forEach(c => { c.checked = e.target.checked; c.onchange(); });
      };
      const aplicar = box.querySelector('#cj-aplicar');
      if (aplicar) aplicar.onclick = async () => {
        const escolaId = box.querySelector('#cj-todos').value;
        if (!escolaId) { Utils.toast('Escolha a escola para aplicar.', 'erro'); return; }
        const ids = pendentes.filter(p => !p.escola_id && !sugestoes.has(p.id)).map(p => p.id);
        if (!ids.length) { Utils.toast('Todos já têm escola ou sugestão.'); return; }
        const { error } = await sb().from('cadeja_encaminhamentos').update({ escola_id: escolaId }).in('id', ids);
        if (error) Utils.erro(error); else render(view);
      };
      box.querySelector('#cj-enviar').onclick = () => {
        pendentes.forEach(p => { const s = box.querySelector(`tr[data-id="${p.id}"] .cj-escola`); if (s) p.escola_id = s.value || null; });
        enviarLote(view, pendentes, box.querySelector('#cj-tarefa').value || null);
      };
    }
    const nada = box.querySelector('#cj-nada');
    if (nada) nada.onclick = async () => {
      const id = box.querySelector('#cj-tarefa').value;
      if (!id) { Utils.toast('Escolha a tarefa a concluir.', 'erro'); return; }
      nada.disabled = true;
      try { await concluirTarefa(id, 'CadEJA verificado: nenhum cidadão aguardando contato.'); Utils.toast('Tarefa de verificação concluída.'); render(view); }
      catch (e) { Utils.erro(e); nada.disabled = false; }
    };
  };

  // ---------------------------------------------------------------- aba: Registro
  const mensagemHtml = m => {
    const rotulo = m.tipo === 'enviado' ? 'E-mail enviado' : m.tipo === 'resposta' ? 'Resposta da escola' : 'Anotação';
    const cor = m.tipo === 'resposta' ? 'chip-ok' : m.tipo === 'enviado' ? 'chip-tipo' : '';
    return `<div class="msg-cadeja msg-${m.tipo}"><div class="small mb-1"><span class="chip ${cor}">${rotulo}</span> <span class="text-secondary">${dataHora(m.created_at)}</span>${m.assunto ? ` · <em>${Utils.esc(m.assunto)}</em>` : ''}</div><div class="msg-texto">${Utils.linkificar(m.texto)}</div></div>`;
  };

  const detalhe = async (id, view) => {
    const [{ data: c, error }, { data: msgs, error: e2 }] = await Promise.all([
      sb().from('cadeja_encaminhamentos').select('*').eq('id', id).single(),
      sb().from('cadeja_mensagens').select('*').eq('encaminhamento_id', id).order('created_at')
    ]);
    if (error || e2) throw (error || e2);
    const el = Modal.abrir({
      titulo: c.nome,
      corpo: `
        <div class="small text-secondary mb-3">
          ${Utils.esc(c.telefone || 'sem telefone')}${c.outro_contato ? ` · ${Utils.esc(c.outro_contato)}` : ''} · protocolo ${Utils.esc(c.protocolo)}<br>
          ${Utils.esc(c.escolaridade || '')}${c.turno ? ` · ${Utils.esc(c.turno)}` : ''}${c.escola_nome ? `<br>Encaminhado a <strong>${Utils.esc(c.escola_nome)}</strong> (${Utils.esc(c.escola_email)}) em ${c.enviado_em ? dataHora(c.enviado_em) : '—'}` : ''}
        </div>
        <label class="form-label" for="cj-status-sel">Situação</label>
        <select id="cj-status-sel" class="form-select form-select-sm mb-3" style="max-width:15rem">
          ${Object.entries(STATUS).filter(([v]) => v !== 'pendente').map(([v, r]) => `<option value="${v}" ${c.status === v ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
        <div id="cj-thread">${msgs.length ? msgs.map(mensagemHtml).join('') : '<p class="text-secondary">Nenhuma mensagem registrada.</p>'}</div>
        <hr>
        <label class="form-label" for="cj-novo-tipo">Registrar</label>
        <select id="cj-novo-tipo" class="form-select form-select-sm mb-2" style="max-width:15rem">
          <option value="resposta">Resposta da escola (colada do e-mail)</option><option value="anotacao">Minha anotação</option>
        </select>
        <textarea id="cj-novo-texto" class="form-control mb-2" rows="5" placeholder="Cole aqui a resposta da escola…"></textarea>
        <button type="button" class="btn btn-primary btn-sm" id="cj-registrar"><i class="bi bi-plus-lg"></i> Registrar</button>`,
      rodape: '<button type="button" class="btn btn-light" data-bs-dismiss="modal">Fechar</button>'
    });
    el.querySelector('#cj-status-sel').onchange = async e => {
      const { error: er } = await sb().from('cadeja_encaminhamentos').update({ status: e.target.value }).eq('id', id);
      if (er) Utils.erro(er); else Utils.toast('Situação atualizada.');
    };
    el.querySelector('#cj-registrar').onclick = async () => {
      const texto = el.querySelector('#cj-novo-texto').value.trim();
      const tipo = el.querySelector('#cj-novo-tipo').value;
      if (!texto) { Utils.toast('Cole ou digite o texto.', 'erro'); return; }
      try {
        const { error: er } = await sb().from('cadeja_mensagens').insert({ encaminhamento_id: id, tipo, texto });
        if (er) throw er;
        if (tipo === 'resposta' && c.status === 'enviado') {
          await sb().from('cadeja_encaminhamentos').update({ status: 'respondido' }).eq('id', id);
        }
        Utils.toast('Registrado.');
        await detalhe(id, view);
        if (aba === 'registro') renderRegistro(document.getElementById('cadeja-corpo'), view);
      } catch (e) { Utils.erro(e); }
    };
  };

  const renderRegistro = async (box, view) => {
    let q = sb().from('cadeja_encaminhamentos').select('*').neq('status', 'pendente').order('enviado_em', { ascending: false, nullsFirst: false });
    if (filtroStatus) q = q.eq('status', filtroStatus);
    const { data, error } = await q;
    if (error) throw error;
    const termo = busca.trim().toLowerCase();
    const lista = termo ? data.filter(c => `${c.nome} ${c.escola_nome ?? ''} ${c.protocolo}`.toLowerCase().includes(termo)) : data;
    box.innerHTML = `
      <div class="d-flex flex-wrap gap-2 mb-3">
        <input type="search" id="cj-busca" class="form-control" style="max-width:260px" placeholder="Buscar nome, escola ou protocolo" value="${Utils.esc(busca)}">
        <select id="cj-filtro" class="form-select" style="max-width:220px" aria-label="Filtrar por situação">
          <option value="">Todas as situações</option>
          ${['enviado', 'respondido', 'encerrado'].map(v => `<option value="${v}" ${filtroStatus === v ? 'selected' : ''}>${STATUS[v]}</option>`).join('')}
        </select>
      </div>
      ${lista.length ? `<ul class="lista">${lista.map(c => `
        <li class="item" data-id="${c.id}">
          <div class="item-corpo" role="button" tabindex="0">
            <div class="item-titulo">${Utils.esc(c.nome)}</div>
            <div class="item-meta">
              <span>${Utils.esc(c.escola_nome ?? 'sem escola')}</span>
              ${c.enviado_em ? `<span><i class="bi bi-send"></i> ${Utils.fmtData(c.enviado_em.slice(0, 10))}</span>` : ''}
              <span class="chip ${CLASSE_STATUS[c.status]}">${STATUS[c.status]}</span>
            </div>
          </div>
        </li>`).join('')}</ul>` : Utils.vazio('Nenhum encaminhamento.', 'Os cidadãos enviados às escolas aparecem aqui, com as respostas.')}`;
    box.querySelector('#cj-busca').oninput = e => { busca = e.target.value; clearTimeout(renderRegistro.t); renderRegistro.t = setTimeout(() => renderRegistro(box, view), 250); };
    box.querySelector('#cj-filtro').onchange = e => { filtroStatus = e.target.value; renderRegistro(box, view); };
    box.querySelectorAll('.item').forEach(li => {
      const abrir = () => detalhe(li.dataset.id, view).catch(Utils.erro);
      const corpo = li.querySelector('.item-corpo');
      corpo.onclick = abrir;
      corpo.onkeydown = e => { if (e.key === 'Enter') abrir(); };
    });
  };

  // ---------------------------------------------------------------- aba: Escolas
  const formEscola = (e, view) => {
    const opcoesSel = (valores, atual) => `<option value="">—</option>` + valores.map(v => `<option ${v === atual ? 'selected' : ''}>${Utils.esc(v)}</option>`).join('');
    Modal.abrir({
      titulo: e ? 'Editar escola' : 'Nova escola de EJA',
      corpo: `
        <label class="form-label" for="ce-nome">Nome da escola</label>
        <input id="ce-nome" class="form-control mb-3" value="${Utils.esc(e?.nome)}">
        <label class="form-label" for="ce-email">E-mail</label>
        <input id="ce-email" type="email" class="form-control mb-3" value="${Utils.esc(e?.email)}">
        <div class="row g-2 mb-3">
          <div class="col-6"><label class="form-label" for="ce-municipio">Município</label>
            <select id="ce-municipio" class="form-select">${opcoesSel(MUNICIPIOS, e?.municipio)}</select></div>
          <div class="col-6"><label class="form-label" for="ce-rede">Rede</label>
            <select id="ce-rede" class="form-select">${opcoesSel(['Estadual', 'Municipal'], e?.rede)}</select></div>
          <div class="col-6"><label class="form-label" for="ce-modalidade">Modalidade</label>
            <select id="ce-modalidade" class="form-select">${opcoesSel(['EJA presencial', 'NEEJA', 'EJA + NEEJA'], e?.modalidade)}</select></div>
          <div class="col-6"><label class="form-label" for="ce-turno">Turno</label>
            <input id="ce-turno" class="form-control" placeholder="Noturno, flexível…" value="${Utils.esc(e?.turno)}"></div>
        </div>
        <div class="mb-3"><span class="form-label d-block">Etapas ofertadas</span>
          ${ETAPAS.map(([campo, rotulo]) => `<div class="form-check form-check-inline"><input class="form-check-input ce-etapa" type="checkbox" id="ce-${campo}" data-campo="${campo}" ${e?.[campo] ? 'checked' : ''}><label class="form-check-label" for="ce-${campo}">${rotulo}</label></div>`).join('')}
        </div>
        <div class="form-check form-switch mb-3">
          <input class="form-check-input" type="checkbox" role="switch" id="ce-sugerir" ${e?.sugerir === false ? '' : 'checked'}>
          <label class="form-check-label" for="ce-sugerir">Entrar na sugestão automática de escola</label>
        </div>
        <label class="form-label" for="ce-obs">Observação</label>
        <textarea id="ce-obs" class="form-control" rows="2">${Utils.esc(e?.observacao)}</textarea>`,
      aoExcluir: e ? async () => {
        const { error } = await sb().from('cadeja_escolas').delete().eq('id', e.id);
        if (error) throw error;
        render(view);
      } : undefined,
      aoSalvar: async root => {
        const dados = {
          nome: root.querySelector('#ce-nome').value.trim(),
          email: root.querySelector('#ce-email').value.trim().toLowerCase(),
          municipio: root.querySelector('#ce-municipio').value || null,
          rede: root.querySelector('#ce-rede').value || null,
          modalidade: root.querySelector('#ce-modalidade').value || null,
          turno: root.querySelector('#ce-turno').value.trim() || null,
          sugerir: root.querySelector('#ce-sugerir').checked,
          observacao: root.querySelector('#ce-obs').value.trim() || null
        };
        root.querySelectorAll('.ce-etapa').forEach(c => { dados[c.dataset.campo] = c.checked; });
        if (!dados.nome || !emailValido(dados.email)) { Utils.toast('Informe o nome e um e-mail válido.', 'erro'); return false; }
        const { error } = e ? await sb().from('cadeja_escolas').update(dados).eq('id', e.id) : await sb().from('cadeja_escolas').insert(dados);
        if (error) throw error;
        render(view);
      }
    });
  };

  const renderEscolas = (box, view) => {
    box.innerHTML = `
      <div class="d-flex flex-wrap gap-2 mb-3">
        <button type="button" class="btn btn-primary" id="ce-nova"><i class="bi bi-plus-lg"></i> Nova escola</button>
        <button type="button" class="btn btn-light" id="ce-padrao">Adicionar as ${PADRAO.length} escolas de EJA/NEEJA da regional</button>
      </div>
      ${escolas.length ? `<ul class="lista">${escolas.map(e => `
        <li class="item" data-id="${e.id}">
          <div class="item-corpo" role="button" tabindex="0"><div class="item-titulo">${Utils.esc(e.nome)}</div>
            <div class="item-meta"><span>${Utils.esc(e.email)}</span>${e.ativa ? '' : '<span class="chip">Desativada</span>'}${e.sugerir === false ? '<span class="chip chip-alerta">Fora da sugestão</span>' : ''}</div>
            <div class="item-meta">${[e.municipio, e.rede, e.modalidade, e.turno, etapasOfertadas(e).join(' · ') || null].filter(Boolean).map(v => `<span class="chip">${Utils.esc(v)}</span>`).join('')}</div>
            ${e.observacao ? `<div class="small text-secondary">${Utils.esc(e.observacao)}</div>` : ''}</div>
          <div class="form-check form-switch"><input class="form-check-input ce-ativa" type="checkbox" role="switch" ${e.ativa ? 'checked' : ''} aria-label="Ativa"></div>
        </li>`).join('')}</ul>` : Utils.vazio('Nenhuma escola cadastrada.', 'Cadastre as escolas que ofertam EJA e os e-mails que recebem os encaminhamentos.')}`;
    box.querySelector('#ce-nova').onclick = () => formEscola(null, view);
    box.querySelector('#ce-padrao').onclick = async () => {
      const faltam = PADRAO.filter(p => !escolas.some(e => e.email === p.email));
      if (!faltam.length) { Utils.toast('Todas já estão cadastradas.'); return; }
      const { error } = await sb().from('cadeja_escolas').insert(faltam);
      if (error) Utils.erro(error); else render(view);
    };
    box.querySelectorAll('.item').forEach(li => {
      const e = escolas.find(x => x.id === li.dataset.id);
      const corpo = li.querySelector('.item-corpo');
      corpo.onclick = () => formEscola(e, view);
      corpo.onkeydown = ev => { if (ev.key === 'Enter') formEscola(e, view); };
      li.querySelector('.ce-ativa').onchange = async ev => {
        const { error } = await sb().from('cadeja_escolas').update({ ativa: ev.target.checked }).eq('id', e.id);
        if (error) Utils.erro(error); else render(view);
      };
    });
  };

  // ---------------------------------------------------------------- tela
  const render = async view => {
    const { data, error } = await sb().from('cadeja_escolas').select('*').order('nome');
    if (error) throw error;
    escolas = data;
    view.innerHTML = `
      <div class="cabecalho"><h1>CadEJA</h1></div>
      <div class="abas" role="tablist">
        ${[['novo', 'Novo envio'], ['registro', 'Registro'], ['escolas', 'Escolas']].map(([id, r]) =>
          `<button role="tab" class="${aba === id ? 'ativa' : ''}" data-aba="${id}" aria-selected="${aba === id}">${r}</button>`).join('')}
      </div>
      <div id="cadeja-corpo"></div>`;
    view.querySelectorAll('[data-aba]').forEach(b => { b.onclick = () => { aba = b.dataset.aba; render(view); }; });
    const box = view.querySelector('#cadeja-corpo');
    if (aba === 'novo') await renderNovo(box, view);
    else if (aba === 'registro') await renderRegistro(box, view);
    else renderEscolas(box, view);
  };

  return { render, sugerirEscola, etapaDemanda };
})();
