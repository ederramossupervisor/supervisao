const Atos = (() => {
  let cache = [];
  const f = { busca: '', escola: '', natureza: '' };

  const carregar = async () => {
    const { data, error } = await Db.client.from('atos_autorizativos').select('*')
      .order('escola').order('ano', { ascending: false, nullsFirst: false }).order('ato');
    if (error) throw error;
    return data;
  };

  const valores = campo => [...new Set(cache.map(a => a[campo]).filter(v => v !== null && v !== ''))];
  const opcoes = (lista, atual, vazio) =>
    `<option value="">${vazio}</option>` + lista.map(v => `<option value="${Utils.esc(v)}" ${String(v) === String(atual) ? 'selected' : ''}>${Utils.esc(v)}</option>`).join('');

  // Selo de alerta: texto de alerta, vencimento passado ou vencendo em
  // até 12 meses. Ato superado por posterior vigente não alerta: ganha
  // o selo "Superado" e fica só como registro histórico.
  const selo = a => {
    if (Renovacoes.ehSuperado(a, cache)) return { texto: 'Superado', classe: 'chip-historica', superado: true };
    if (a.vencimento_data) {
      const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      const venc = new Date(`${a.vencimento_data}T12:00:00`);
      const em12 = new Date(hoje); em12.setFullYear(em12.getFullYear() + 1);
      if (venc < hoje) return { texto: 'Vencido', classe: 'chip-alerta' };
      if (venc <= em12) return { texto: 'Vence em até 12 meses', classe: 'chip-alerta' };
    }
    if (a.alerta) return { texto: 'Alerta', classe: 'chip-alerta' };
    return null;
  };

  const filtrar = () => {
    const termo = f.busca.trim().toLowerCase();
    return cache.filter(a =>
      (!f.escola || a.escola === f.escola) &&
      (!f.natureza || a.natureza === f.natureza) &&
      (!termo || `${a.escola} ${a.ato} ${a.natureza ?? ''} ${a.modalidade ?? ''} ${a.observacoes ?? ''} ${a.alerta ?? ''}`.toLowerCase().includes(termo))
    );
  };

  const itemHtml = a => {
    const s = selo(a);
    const sup = Renovacoes.superadoPor(a, cache);
    const vencSup = sup ? Renovacoes.vencimentoDe(sup) : null;
    return `
    <li class="item" data-id="${a.id}">
      <div class="item-corpo" data-acao="editar" role="button" tabindex="0">
        <div class="item-titulo">${Utils.esc(a.ato)}</div>
        <div class="item-meta">
          <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(a.escola))}${a.municipio ? ` · ${Utils.esc(a.municipio)}` : ''}</span>
          ${a.ano ? `<span>${a.ano}</span>` : ''}
          ${a.natureza ? `<span>${Utils.esc(a.natureza)}</span>` : ''}
          ${a.modalidade ? `<span>${Utils.esc(a.modalidade)}</span>` : ''}
          ${s ? `<span class="chip ${s.classe}">${s.texto}</span>` : ''}
        </div>
        ${a.validade || a.vencimento ? `<div class="item-obs">${a.validade ? `Validade: ${Utils.esc(a.validade)}` : ''}${a.validade && a.vencimento ? ' · ' : ''}${a.vencimento ? `Vencimento: ${Utils.esc(a.vencimento)}` : ''}</div>` : ''}
        ${sup ? `<div class="item-obs">Superado por ${Utils.esc(sup.ato)}${vencSup ? `, vigente até ${Utils.fmtData(Utils.paraISO(vencSup.data))}` : ''}.</div>` : ''}
        ${a.alerta && !sup ? `<div class="item-obs texto-alerta">${Utils.esc(a.alerta)}</div>` : ''}
        ${a.observacoes ? `<div class="item-obs">${Utils.esc(a.observacoes)}</div>` : ''}
      </div>
      <div class="acoes">${a.link_oficial ? `<a class="btn btn-sm btn-primary" href="${Utils.esc(a.link_oficial)}" target="_blank" rel="noopener" aria-label="Abrir link oficial de ${Utils.esc(a.ato)}" title="Link oficial"><i class="bi bi-box-arrow-up-right"></i></a>` : ''}${Utils.botaoCompartilharHtml(a.ato)}</div>
    </li>`;
  };

  const formulario = (a, aoMudar) => {
    const novo = !a;
    const campo = (id, rotulo, valor, extra = '') => `
      <label class="form-label" for="fa-${id}">${rotulo}</label>
      <input id="fa-${id}" name="${id}" class="form-control mb-3" value="${Utils.esc(valor)}" ${extra}>`;
    Modal.abrir({
      titulo: novo ? 'Novo ato autorizativo' : 'Editar ato autorizativo',
      corpo: `
        <form id="f-ato" novalidate>
          ${campo('escola', 'Escola', a?.escola, 'required list="escolas-atos" placeholder="Ex.: EEEFM Pedra Azul"')}
          <datalist id="escolas-atos">${valores('escola').sort().map(e => `<option value="${Utils.esc(e)}">`).join('')}</datalist>
          <div class="row g-3">
            <div class="col-12 col-sm-8">${campo('municipio', 'Município', a?.municipio)}</div>
            <div class="col-12 col-sm-4">${campo('ano', 'Ano', a?.ano ?? '', 'type="number" min="1900" max="2100"')}</div>
          </div>
          ${campo('ato', 'Ato (tipo/número/data)', a?.ato, 'required placeholder="Ex.: Resolução CEE-ES nº 8.915/2025"')}
          <div class="row g-3">
            <div class="col-12 col-sm-6">${campo('natureza', 'Natureza', a?.natureza, 'list="naturezas-atos" placeholder="Ex.: Renovação de credenciamento"')}</div>
            <div class="col-12 col-sm-6">${campo('modalidade', 'Modalidade/Etapa', a?.modalidade, 'placeholder="Ex.: Ensino Médio"')}</div>
          </div>
          <datalist id="naturezas-atos">${valores('natureza').sort().map(n => `<option value="${Utils.esc(n)}">`).join('')}</datalist>
          ${campo('validade', 'Validade', a?.validade, 'placeholder="Ex.: 5 anos da publicação"')}
          <div class="row g-3">
            <div class="col-12 col-sm-7">${campo('vencimento', 'Vencimento (texto)', a?.vencimento, 'placeholder="Ex.: 31/12/2027 ou set/2030 — CONFIRMAR"')}</div>
            <div class="col-12 col-sm-5">${campo('vencimento_data', 'Vencimento (data certa)', a?.vencimento_data ?? '', 'type="date"')}</div>
          </div>
          ${campo('publicacao', 'Publicação (Diário Oficial)', a?.publicacao, 'placeholder="Ex.: 22/09/2025"')}
          ${campo('link_oficial', 'Link oficial', a?.link_oficial, 'type="url" placeholder="https://…"')}
          <label class="form-label" for="fa-observacoes">Observações</label>
          <textarea id="fa-observacoes" name="observacoes" class="form-control mb-3" rows="3">${Utils.esc(a?.observacoes)}</textarea>
          <label class="form-label" for="fa-alerta">Alerta</label>
          <textarea id="fa-alerta" name="alerta" class="form-control" rows="2" placeholder="Preencha para destacar este ato">${Utils.esc(a?.alerta)}</textarea>
        </form>`,
      aoSalvar: async root => {
        const form = root.querySelector('#f-ato');
        if (!form.escola.value.trim()) { form.escola.focus(); Utils.toast('Informe a escola.', 'erro'); return false; }
        if (!form.ato.value.trim()) { form.ato.focus(); Utils.toast('Informe o ato.', 'erro'); return false; }
        const texto = campoNome => form[campoNome].value.trim() || null;
        const dados = {
          escola: form.escola.value.trim(),
          municipio: texto('municipio'),
          ano: form.ano.value ? Number(form.ano.value) : null,
          ato: form.ato.value.trim(),
          natureza: texto('natureza'),
          modalidade: texto('modalidade'),
          validade: texto('validade'),
          vencimento: texto('vencimento'),
          vencimento_data: form.vencimento_data.value || null,
          publicacao: texto('publicacao'),
          link_oficial: texto('link_oficial'),
          observacoes: texto('observacoes'),
          alerta: texto('alerta'),
          updated_at: new Date().toISOString()
        };
        const { error } = novo
          ? await Db.client.from('atos_autorizativos').insert(dados)
          : await Db.client.from('atos_autorizativos').update(dados).eq('id', a.id);
        if (error) throw error;
        Utils.toast(novo ? 'Ato salvo.' : 'Ato atualizado.');
        aoMudar();
      },
      aoExcluir: novo ? null : async () => {
        const { error } = await Db.client.from('atos_autorizativos').delete().eq('id', a.id);
        if (error) throw error;
        Utils.toast('Ato excluído.');
        aoMudar();
      }
    });
  };

  // Faixa de vencimentos: vencidos e vencendo em até 12 meses, com dias
  // restantes e janela ideal de protocolo (abril/outubro, Res. 9.110/2025).
  // O fluxo completo fica na aba Renovações da Biblioteca.
  const faixaVencimentos = () => {
    const itens = cache
      .filter(a => !Renovacoes.ehSuperado(a, cache))
      .map(a => ({ a, venc: Renovacoes.vencimentoDe(a) }))
      .filter(x => x.venc && /credenciamento|aprova/i.test(x.a.natureza ?? ''))
      .map(x => ({ ...x, dias: Renovacoes.diasAte(x.venc.data) }))
      .filter(x => x.dias <= 365)
      .sort((x, y) => x.dias - y.dias);
    if (!itens.length) return '';
    const linha = ({ a, venc, dias }) => {
      const janela = Renovacoes.janelaIdeal(venc.data);
      return `<div class="item-obs ${dias < 0 ? 'texto-alerta' : ''}"><i class="bi bi-exclamation-triangle"></i> <strong>${Utils.esc(Utils.escolaCurta(a.escola))}</strong> — ${Utils.esc(a.modalidade ?? a.ato)}: ${dias < 0 ? `vencido há ${-dias} dias` : `vence em ${dias} dias`} (${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ', estimado' : ''}); protocolar renovação em <strong>${janela.rotulo}</strong>.</div>`;
    };
    return `<div class="border rounded p-2 mb-3">
      <div class="small fw-semibold mb-1">Vencimentos próximos — veja o fluxo na aba Renovações</div>
      ${itens.map(linha).join('')}
    </div>`;
  };

  const render = async box => {
    cache = await carregar();
    const alertas = cache.filter(a => { const s = selo(a); return s && !s.superado; });
    box.innerHTML = `
      <div class="barra-aba">
        <button class="btn btn-primary" id="novo-ato"><i class="bi bi-plus-lg"></i> Novo ato</button>
      </div>
      ${faixaVencimentos()}
      ${alertas.length ? `<div class="item-obs texto-alerta mb-2"><i class="bi bi-exclamation-triangle"></i> ${alertas.length} ato${alertas.length > 1 ? 's' : ''} com alerta.</div>` : ''}
      <div class="filtros">
        <input id="fa-busca" type="search" class="form-control form-control-sm" placeholder="Buscar por ato, modalidade ou observação" value="${Utils.esc(f.busca)}" aria-label="Buscar">
        <select id="fa-escola" class="form-select form-select-sm" aria-label="Escola">${opcoes(valores('escola').sort(), f.escola, 'Todas as escolas')}</select>
        <select id="fa-natureza" class="form-select form-select-sm" aria-label="Natureza">${opcoes(valores('natureza').sort(), f.natureza, 'Todas as naturezas')}</select>
      </div>
      <p class="small text-secondary" id="atos-contagem"></p>
      <div id="atos-lista"></div>`;

    const recarregar = () => render(box);
    const desenhar = () => {
      const lista = filtrar();
      box.querySelector('#atos-contagem').textContent = cache.length ? `${lista.length} de ${cache.length}` : '';
      const area = box.querySelector('#atos-lista');
      area.innerHTML = lista.length
        ? `<ul class="lista">${lista.map(itemHtml).join('')}</ul>`
        : Utils.vazio(cache.length ? 'Nada encontrado.' : 'Nenhum ato ainda.', cache.length ? 'Ajuste os filtros ou a busca.' : 'Use “Novo ato” para cadastrar o primeiro.');
      area.querySelectorAll('.item').forEach(li => {
        const a = cache.find(x => x.id === li.dataset.id);
        const corpo = li.querySelector('[data-acao="editar"]');
        corpo.addEventListener('click', () => formulario(a, recarregar));
        corpo.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === corpo) formulario(a, recarregar); });
        const sup = Renovacoes.superadoPor(a, cache);
        Utils.ligarCompartilhar(li, {
          titulo: a.ato,
          texto: [sup ? `Superado por ${sup.ato}` : '', a.escola, a.municipio, a.natureza, a.modalidade, a.vencimento ? `Vencimento: ${a.vencimento}` : '']
            .filter(Boolean).join(' — '),
          url: a.link_oficial || ''
        });
      });
    };

    box.querySelector('#novo-ato').onclick = () => formulario(null, recarregar);
    box.querySelector('#fa-busca').oninput = e => { f.busca = e.target.value; desenhar(); };
    box.querySelector('#fa-escola').onchange = e => { f.escola = e.target.value; desenhar(); };
    box.querySelector('#fa-natureza').onchange = e => { f.natureza = e.target.value; desenhar(); };
    desenhar();
  };

  return { render };
})();
