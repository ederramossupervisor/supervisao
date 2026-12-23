const Gerados = (() => {
  const TIPOS = {
    cuidador: 'Cuidador',
    justificativa: 'Justificativa',
    parecer: 'Parecer',
    regularizacao_aee: 'Regularização AEE',
    viagem_pedagogica: 'Viagem Pedagógica',
    manifestacao: 'Manifestação',
    eletivas: 'Eletivas',
    projeto: 'Projeto',
    localizacao_provisoria: 'Localização provisória',
    atividade_pesquisa: 'Atividade de Pesquisa',
    pca: 'PCA',
    coordenacao_escolar: 'Coordenação Escolar',
    ata_circuito_gestao: 'Ata de Reunião do Circuito de Gestão',
    notificacao_nao_conformidade: 'Notificação de não conformidade'
  };
  const STATUS = {
    aguardando:     { rotulo: 'Aguardando',     classe: 'chip-alerta' },
    encontrado:     { rotulo: 'Encontrado',     classe: 'chip-ok' },
    nao_encontrado: { rotulo: 'Não encontrado', classe: 'chip-cancelado' },
    ignorado:       { rotulo: 'Ignorado',       classe: '' }
  };
  let cache = [];
  const f = { busca: '', status: '' };

  const carregar = async () => {
    const { data, error } = await Db.client.from('documentos_gerados').select('*')
      .order('gerado_em', { ascending: false });
    if (error) throw error;
    return data;
  };

  const rotuloTipo = t => TIPOS[t] || t || 'Documento';
  const linkSeguro = url => (/^https?:\/\//i.test(url || '') ? url : null);

  const fmtGeradoEm = iso => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const filtrar = () => {
    const termo = f.busca.trim().toLowerCase();
    return cache.filter(d =>
      (!f.status || d.status_edocs === f.status) &&
      (!termo || [rotuloTipo(d.tipo), d.tipo, d.escola_nome, d.nome_arquivo, d.codigo_edocs, d.supervisor]
        .some(v => (v || '').toLowerCase().includes(termo)))
    );
  };

  const botaoLink = (url, rotulo, icone) => {
    const u = linkSeguro(url);
    return u ? `<a class="btn btn-sm btn-light" href="${Utils.esc(u)}" target="_blank" rel="noopener noreferrer"><i class="bi ${icone}"></i> ${rotulo}</a>` : '';
  };

  const itemHtml = d => {
    const st = STATUS[d.status_edocs] || { rotulo: d.status_edocs, classe: '' };
    const links = [
      botaoLink(d.pdf_url, 'PDF', 'bi-file-earmark-pdf'),
      botaoLink(d.editavel_url, 'Editável', 'bi-file-earmark-text'),
      botaoLink(d.link_edocs, 'E-Docs', 'bi-box-arrow-up-right')
    ].filter(Boolean).join('');
    return `
    <li class="item" data-id="${d.id}">
      <div class="item-corpo">
        <div class="item-titulo">${Utils.esc(d.nome_arquivo || rotuloTipo(d.tipo))}</div>
        <div class="item-meta">
          <span class="chip chip-tipo">${Utils.esc(rotuloTipo(d.tipo))}</span>
          <span class="chip ${st.classe}">${Utils.esc(st.rotulo)}</span>
          ${d.escola_nome ? `<span>${Utils.esc(Utils.escolaCurta(d.escola_nome))}</span>` : ''}
          <span><i class="bi bi-clock"></i> ${Utils.esc(fmtGeradoEm(d.gerado_em))}</span>
          ${d.data_documento ? `<span>Documento de ${Utils.esc(Utils.fmtData(d.data_documento))}</span>` : ''}
          ${d.codigo_edocs ? `<span><i class="bi bi-hash"></i> ${Utils.esc(d.codigo_edocs)}</span>` : ''}
        </div>
        ${links ? `<div class="item-meta" style="margin-top:6px">${links}</div>` : ''}
      </div>
      <div class="acoes">
        ${Utils.botaoCompartilharHtml(d.nome_arquivo || rotuloTipo(d.tipo))}
        <button class="btn btn-sm btn-light" data-acao="codigo" aria-label="Informar código do E-Docs" title="Informar código do E-Docs"><i class="bi bi-key"></i></button>
        <button class="btn btn-sm btn-light" data-acao="excluir" aria-label="Excluir registro" title="Excluir registro"><i class="bi bi-trash"></i></button>
      </div>
    </li>`;
  };

  const informarCodigo = (d, aoMudar) => {
    const el = Modal.abrir({
      titulo: 'Código do E-Docs',
      corpo: `
        <form id="f-gerado-codigo" novalidate>
          <p class="text-muted" style="font-size:.9rem">${Utils.esc(rotuloTipo(d.tipo))}${d.escola_nome ? ` — ${Utils.esc(d.escola_nome)}` : ''}, gerado em ${Utils.esc(fmtGeradoEm(d.gerado_em))}.</p>
          <label class="form-label" for="fg-codigo">Código do documento no E-Docs</label>
          <input id="fg-codigo" name="codigo" class="form-control" placeholder="Ex.: 2026-XXXXX" required value="${Utils.esc(d.codigo_edocs)}">
        </form>`,
      aoSalvar: async root => {
        const codigo = root.querySelector('#fg-codigo').value.trim();
        if (!codigo) { root.querySelector('#fg-codigo').focus(); Utils.toast('Informe o código do E-Docs.', 'erro'); return false; }
        const agora = new Date().toISOString();
        const { error } = await Db.client.from('documentos_gerados').update({
          codigo_edocs: codigo,
          link_edocs: `https://e-docs.es.gov.br/Documento/Registro/${encodeURIComponent(codigo)}`,
          status_edocs: 'encontrado',
          localizado_em: agora,
          updated_at: agora
        }).eq('id', d.id);
        if (error) throw error;
        Utils.toast('Documento marcado como encontrado no E-Docs.');
        aoMudar();
      }
    });
    setTimeout(() => el.querySelector('#fg-codigo')?.focus(), 300);
  };

  const render = async box => {
    cache = await carregar();
    box.innerHTML = `
      <div class="filtros">
        <input id="fg-busca" type="search" class="form-control form-control-sm" placeholder="Buscar por tipo, escola, arquivo ou código" value="${Utils.esc(f.busca)}" aria-label="Buscar documentos gerados">
        <select id="fg-f-status" class="form-select form-select-sm" aria-label="Status no E-Docs">
          <option value="">Todos os status</option>
          ${Object.entries(STATUS).map(([id, s]) => `<option value="${id}" ${id === f.status ? 'selected' : ''}>${s.rotulo}</option>`).join('')}
        </select>
      </div>
      <div id="gerado-lista"></div>`;

    const recarregar = () => render(box);
    const desenhar = () => {
      const lista = filtrar();
      const area = box.querySelector('#gerado-lista');
      area.innerHTML = lista.length
        ? `<ul class="lista">${lista.map(itemHtml).join('')}</ul>`
        : Utils.vazio(cache.length ? 'Nada encontrado.' : 'Nenhum documento gerado ainda.',
            cache.length ? 'Ajuste a busca ou o filtro de status.' : 'Os documentos criados no gerador aparecem aqui, aguardando localização no E-Docs.');
      area.querySelectorAll('.item').forEach(li => {
        const d = cache.find(x => x.id === li.dataset.id);
        Utils.ligarCompartilhar(li, {
          titulo: d.nome_arquivo || rotuloTipo(d.tipo),
          texto: [rotuloTipo(d.tipo), d.escola_nome, d.codigo_edocs ? `E-Docs ${d.codigo_edocs}` : '',
                  linkSeguro(d.link_edocs) && linkSeguro(d.pdf_url) ? `E-Docs: ${d.link_edocs}` : '']
            .filter(Boolean).join(' — '),
          url: linkSeguro(d.pdf_url) || linkSeguro(d.link_edocs) || linkSeguro(d.editavel_url) || ''
        });
        li.querySelector('[data-acao="codigo"]').onclick = () => informarCodigo(d, recarregar);
        li.querySelector('[data-acao="excluir"]').onclick = async () => {
          if (!confirm('Excluir este registro de documento gerado? Essa ação não pode ser desfeita.')) return;
          const { error } = await Db.client.from('documentos_gerados').delete().eq('id', d.id);
          if (error) { Utils.erro(error); return; }
          Utils.toast('Registro excluído.');
          recarregar();
        };
      });
    };

    box.querySelector('#fg-busca').oninput = e => { f.busca = e.target.value; desenhar(); };
    box.querySelector('#fg-f-status').onchange = e => { f.status = e.target.value; desenhar(); };
    desenhar();
  };

  return { render, rotuloTipo };
})();
