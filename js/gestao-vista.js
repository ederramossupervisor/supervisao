// Gestão à Vista + Auditoria de atos (Etapa 1 das melhorias GENPRO,
// aprovada pelo Eder em 22/12/2026).
//
// Base normativa: compilado GENPRO da Portaria SEDU 090-R/2022
// (versão 01.2026), arts. 18–28 — em especial o art. 27 (Gestão à
// Vista: painel único dos processos das escolas acompanhadas, para
// prestar informações à GENPRO, que consta como interessada nos
// processos destinados ao CEE-ES) e o art. 23, VIII (auditoria da
// vigência dos atos autorizativos e da sua correspondência no SEGES,
// no CEE-ES e nos documentos da escola). Arts. 24 e 26: planilha de
// atos, pasta da escola e documentos escolares com o ato mais recente.
//
// A aba Processos é somente leitura: agrega renovações, checklists do
// Protocolo, documentos gerados aguardando o E-Docs, atos vencidos ou
// vencendo sem fluxo aberto e auditorias com divergência — sem
// duplicar registros. Checklist do Protocolo vinculado a uma
// renovação (renovacao_id) aparece uma vez só, pela fonte Protocolo.
// A aba Auditoria grava na tabela auditorias_atos (migração
// 20261222_auditorias_atos.sql). As funções puras (agregar, gerarCsv,
// gerarTexto, itensAuditoria, progressoAuditoria) ficam expostas para
// as próximas etapas reaproveitarem.
const GestaoVista = (() => {
  const dobrar = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  const SITUACOES = {
    aguardando_inicio: 'Aguardando início',
    em_andamento: 'Em andamento',
    aguardando_escola: 'Aguardando documentos da escola',
    em_analise_sre: 'Em análise na SRE',
    em_diligencia: 'Em diligência',
    protocolado: 'Protocolado',
    aguardando_edocs: 'Aguardando o E-Docs',
    a_renovar: 'Ato a renovar (sem fluxo aberto)',
    divergencia: 'Divergência de auditoria aberta',
    concluido: 'Concluído/arquivado'
  };

  const FONTES = {
    renovacao: 'Renovação',
    protocolo: 'Protocolo',
    gerado: 'Documento gerado',
    ato: 'Ato autorizativo',
    auditoria: 'Auditoria de atos',
    visita_secretaria: 'Visita à secretaria',
    pasta_documental: 'Pasta documental',
    notificacao: 'Notificação de não conformidade',
    demanda: 'Demanda específica',
    calendario_regimento: 'Calendário/Regimento',
    vida_escolar: 'Vida escolar'
  };

  const TIPOS_GERADO = {
    cuidador: 'Cuidador', justificativa: 'Justificativa', parecer: 'Parecer',
    regularizacao_aee: 'Regularização AEE', viagem_pedagogica: 'Viagem Pedagógica',
    manifestacao: 'Manifestação', eletivas: 'Eletivas', projeto: 'Projeto',
    pca: 'PCA', localizacao_provisoria: 'Localização provisória',
    atividade_pesquisa: 'Atividade de Pesquisa',
    coordenacao_escolar: 'Coordenação Escolar',
    ata_circuito_gestao: 'Ata de Reunião do Circuito de Gestão',
    notificacao_nao_conformidade: 'Notificação de não conformidade'
  };

  // ---------- Auditoria: itens do checklist (art. 23, VIII) ----------
  // Conferência, não exigência nova: cada item compara o ato vigente
  // com um registro/documento. "Não se aplica" cobre, por exemplo,
  // PDI/PAI e diploma em escola sem educação profissional.
  const itensAuditoria = () => [
    { chave: 'ato-vigente', grupo: 'Ato vigente', titulo: 'Atos vigentes localizados e lidos (credenciamento e aprovação de cada oferta)',
      descricao: 'Resolução publicada, vigência de cada oferta e vagas/turnos conferidos artigo por artigo. Ato superado por posterior vigente é só registro histórico e não gera alerta.',
      base: 'Portaria SEDU 090-R/2022, arts. 23, VIII, e 24', norma_busca: '090-R' },
    { chave: 'seges', grupo: 'Registros oficiais', titulo: 'SEGES confere com o ato vigente',
      descricao: 'Denominação da escola, ofertas, turnos e vigência cadastrados no SEGES iguais aos do ato vigente.',
      base: 'Portaria SEDU 090-R/2022, arts. 24, §2º, e 26', norma_busca: '090-R' },
    { chave: 'cee', grupo: 'Registros oficiais', titulo: 'Registro no CEE-ES confere com o ato vigente',
      descricao: 'Resolução/parecer do CEE-ES arquivado e correspondente ao ato em vigor (número, data de publicação e vigência).',
      base: 'Portaria SEDU 090-R/2022, art. 23, VIII', norma_busca: '090-R' },
    { chave: 'pasta-planilha', grupo: 'Registros oficiais', titulo: 'Pasta da escola e planilha de atos da SRE atualizadas',
      descricao: 'Ato publicado na pasta da escola, planilha de atos da SRE e Gestão à Vista com o mesmo vencimento.',
      base: 'Portaria SEDU 090-R/2022, arts. 24 e 27', norma_busca: '090-R' },
    { chave: 'ppp', grupo: 'Documentos de gestão', titulo: 'PPP cita denominação, ofertas e atos vigentes',
      descricao: 'Identificação da escola e ofertas do PPP iguais às aprovadas; nenhum ato vencido ou superado citado como vigente.',
      base: 'Portaria SEDU 090-R/2022, art. 23, VIII; Res. CEE 3.777/2014, art. 47, I', norma_busca: '3.777' },
    { chave: 'pdi-pai', grupo: 'Documentos de gestão', titulo: 'PDI/PAI e plano de curso citam a aprovação vigente (educação profissional)',
      descricao: 'Quando há educação profissional: PDI, PAI e plano de curso com o ato de aprovação vigente da oferta. Sem oferta profissional, marcar “Não se aplica”.',
      base: 'Portaria SEDU 090-R/2022, art. 23, VIII; Res. CEE 3.777/2014, art. 47, II', norma_busca: '3.777' },
    { chave: 'regimento', grupo: 'Documentos de gestão', titulo: 'Regimento escolar confere com denominação e ofertas aprovadas',
      descricao: 'Regimento aprovado pela SRE, com a denominação atual e só as etapas/modalidades com ato vigente.',
      base: 'Portaria SEDU 090-R/2022, art. 23, VIII; Res. CEE 3.777/2014, art. 53', norma_busca: '3.777' },
    { chave: 'calendario', grupo: 'Documentos de gestão', titulo: 'Calendário/plano operacional compatível com as ofertas aprovadas',
      descricao: 'Turnos, turmas e jornada do calendário dentro do que o ato aprova (vagas/turnos), sem oferta sem ato em funcionamento.',
      base: 'Portaria SEDU 090-R/2022, arts. 23, VIII, e 24, §§5º–6º', norma_busca: '090-R' },
    { chave: 'declaracao', grupo: 'Documentos escolares', titulo: 'Declaração escolar cita o ato mais recente',
      descricao: 'Modelo de declaração com o ato de credenciamento/aprovação mais recente da oferta do estudante.',
      base: 'Portaria SEDU 090-R/2022, art. 26', norma_busca: '090-R' },
    { chave: 'historico', grupo: 'Documentos escolares', titulo: 'Histórico escolar cita o ato mais recente',
      descricao: 'Modelo de histórico com o ato mais recente; nenhum ato vencido ou superado impresso como vigente.',
      base: 'Portaria SEDU 090-R/2022, art. 26', norma_busca: '090-R' },
    { chave: 'diploma', grupo: 'Documentos escolares', titulo: 'Diploma cita o ato mais recente (quando aplicável)',
      descricao: 'Diploma de curso técnico/profissional só com instituição credenciada e curso aprovado, citando o ato vigente. Sem essa oferta, marcar “Não se aplica”.',
      base: 'Portaria SEDU 090-R/2022, art. 26; Res. CEE 3.777/2014, art. 392, IX', norma_busca: '090-R' },
    { chave: 'certificado', grupo: 'Documentos escolares', titulo: 'Certificado cita o ato mais recente (quando aplicável)',
      descricao: 'Certificado de conclusão/qualificação com o ato vigente da oferta. Sem essa oferta, marcar “Não se aplica”.',
      base: 'Portaria SEDU 090-R/2022, art. 26', norma_busca: '090-R' }
  ].map(i => ({ ...i, situacao: 'pendente', divergencia: '', providencia: '', data: null, historico: [] }));

  const progressoAuditoria = a => {
    const itens = a.itens || [];
    const total = itens.length;
    const conferidos = itens.filter(i => i.situacao && i.situacao !== 'pendente').length;
    const conformes = itens.filter(i => i.situacao === 'conforme').length;
    const divergentes = itens.filter(i => i.situacao === 'divergente').length;
    return { total, conferidos, conformes, divergentes, pct: total ? Math.round(conferidos * 100 / total) : 0 };
  };

  // ---------- Gestão à Vista: agregação somente leitura ----------
  const situacaoFluxo = status => ({
    aguardando_inicio: 'aguardando_inicio',
    em_andamento: 'em_andamento',
    em_analise_sre: 'em_analise_sre',
    em_diligencia: 'em_diligencia',
    cancelada: 'concluido',
    cancelado: 'concluido',
    aguardando_escola: 'aguardando_escola',
    protocolada: 'protocolado',
    protocolado: 'protocolado',
    concluida: 'concluido',
    concluido: 'concluido',
    arquivada: 'concluido',
    arquivado: 'concluido'
  }[status] || 'em_andamento');

  const linha = dados => ({
    codigo: '', etapa: '', responsavel: '', prazoTexto: '', prazoData: null,
    janela: '', genpro: 'nao', destino: '', ...dados,
    situacaoRotulo: SITUACOES[dados.situacao] || dados.situacao,
    fonteRotulo: FONTES[dados.fonte] || dados.fonte,
    aberto: dados.situacao !== 'concluido'
  });

  // dados: { renovacoes, protocolos, gerados, atos, auditorias, escolas }
  // escolas = nomes das escolas acompanhadas (escopo do painel).
  const agregar = dados => {
    const escopo = new Set((dados.escolas || []).map(dobrar));
    const noEscopo = nome => !escopo.size || !nome || escopo.has(dobrar(nome));
    const linhas = [];
    const protocolos = (dados.protocolos || []).filter(p => noEscopo(p.escola));
    const renovacoesVinculadas = new Set(protocolos.map(p => p.renovacao_id).filter(Boolean));

    for (const r of dados.renovacoes || []) {
      if (!noEscopo(r.escola) || renovacoesVinculadas.has(r.id)) continue;
      const etapas = r.etapas || [];
      const atual = etapas.find(e => e.status !== 'concluida');
      const feitas = etapas.filter(e => e.status === 'concluida').length;
      linhas.push(linha({
        id: `renovacao:${r.id}`, fonte: 'renovacao', refId: r.id, escola: r.escola,
        tipo: r.tipo === 'credenciamento' ? 'Renovação de credenciamento' : 'Renovação de aprovação',
        titulo: r.titulo, codigo: r.codigo_edocs || '',
        situacao: situacaoFluxo(r.status),
        etapa: atual ? `${atual.titulo} (${feitas}/${etapas.length} etapas)` : 'Todas as etapas concluídas',
        responsavel: atual?.responsavel || '',
        prazoTexto: r.vencimento_data ? `Vencimento do ato: ${Utils.fmtData(r.vencimento_data)}` : '',
        prazoData: r.vencimento_data || null,
        janela: r.janela_protocolo || '', genpro: 'sim', destino: 'CEE-ES (via SRE)'
      }));
    }

    for (const p of protocolos) {
      const itens = p.itens || [];
      const atual = itens.find(i => !i.feito);
      const feitas = itens.filter(i => i.feito).length;
      linhas.push(linha({
        id: `protocolo:${p.id}`, fonte: 'protocolo', refId: p.id, escola: p.escola,
        tipo: (typeof Protocolo !== 'undefined' && Protocolo.TIPOS[p.tipo_processo]?.curto) || p.tipo_processo,
        titulo: p.titulo, codigo: p.codigo_edocs || '',
        situacao: situacaoFluxo(p.status),
        etapa: atual ? `${atual.titulo} (${feitas}/${itens.length} itens)` : 'Checklist completo',
        responsavel: atual?.responsavel || '',
        prazoTexto: p.vencimento_data ? `Vencimento do ato: ${Utils.fmtData(p.vencimento_data)}` : (atual?.prazo || ''),
        prazoData: p.vencimento_data || null,
        janela: p.janela_protocolo || '', genpro: 'sim', destino: 'CEE-ES (via SRE)'
      }));
    }

    for (const d of dados.gerados || []) {
      // Notificação de não conformidade tem linha própria abaixo
      // (fonte notificacao); o registro no Gerados é só histórico.
      if (d.tipo === 'notificacao_nao_conformidade') continue;
      const escola = d.escola_nome || 'Escola não identificada';
      if (d.escola_nome && !noEscopo(d.escola_nome)) continue;
      const aguardando = d.status_edocs === 'aguardando' || d.status_edocs === 'nao_encontrado';
      linhas.push(linha({
        id: `gerado:${d.id}`, fonte: 'gerado', refId: d.id, escola,
        tipo: TIPOS_GERADO[d.tipo] || d.tipo || 'Documento',
        titulo: d.nome_arquivo || TIPOS_GERADO[d.tipo] || 'Documento gerado',
        codigo: d.codigo_edocs || '',
        situacao: aguardando ? 'aguardando_edocs' : 'concluido',
        etapa: d.status_edocs === 'nao_encontrado'
          ? 'Não localizado no E-Docs: verificar e registrar o código'
          : aguardando ? 'Localizar no E-Docs e registrar o código' : 'Localizado no E-Docs',
        responsavel: d.supervisor || 'Supervisor',
        prazoTexto: d.gerado_em ? `Gerado em ${Utils.fmtData(String(d.gerado_em).slice(0, 10))}` : '',
        prazoData: d.gerado_em ? String(d.gerado_em).slice(0, 10) : null,
        genpro: 'nao', destino: 'E-Docs'
      }));
    }

    // Atos vencidos ou vencendo em até 18 meses, sem fluxo aberto
    // (a janela segura é abril do ano anterior ao vencimento, então
    // 12 meses esconderia o ato bem na hora de abrir o fluxo):
    // ato superado por posterior vigente nunca entra (Renovacoes).
    const atos = dados.atos || [];
    const comFluxo = new Set([
      ...(dados.renovacoes || []).filter(r => situacaoFluxo(r.status) !== 'concluido').map(r => r.ato_id),
      ...protocolos.filter(p => situacaoFluxo(p.status) !== 'concluido').map(p => p.ato_id)
    ].filter(Boolean));
    for (const a of atos) {
      if (!noEscopo(a.escola) || comFluxo.has(a.id)) continue;
      if (!/credenciamento|aprova/i.test(a.natureza ?? '')) continue;
      if (typeof Renovacoes !== 'undefined' && Renovacoes.ehSuperado(a, atos)) continue;
      const venc = typeof Renovacoes !== 'undefined' ? Renovacoes.vencimentoDe(a) : null;
      if (!venc) continue;
      const dias = Renovacoes.diasAte(venc.data);
      if (dias > 548) continue;
      linhas.push(linha({
        id: `ato:${a.id}`, fonte: 'ato', refId: a.id, escola: a.escola,
        tipo: a.natureza || 'Ato autorizativo',
        titulo: `${a.ato}${a.modalidade ? ` — ${a.modalidade}` : ''}`,
        situacao: 'a_renovar',
        etapa: dias < 0 ? `Ato vencido há ${-dias} dias: abrir o fluxo de renovação` : 'Abrir o fluxo de renovação',
        responsavel: 'Supervisor',
        prazoTexto: `Vencimento: ${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ' (estimado)' : ''}`,
        prazoData: Utils.paraISO(venc.data),
        janela: Renovacoes.janelaIdeal(venc.data).rotulo,
        genpro: 'ao_protocolar', destino: 'CEE-ES (via SRE)'
      }));
    }

    for (const a of dados.auditorias || []) {
      if (!noEscopo(a.escola)) continue;
      const p = progressoAuditoria(a);
      const aberta = !a.status || a.status === 'em_andamento';
      linhas.push(linha({
        id: `auditoria:${a.id}`, fonte: 'auditoria', refId: a.id, escola: a.escola,
        tipo: 'Auditoria de atos × documentos',
        titulo: a.titulo,
        situacao: !aberta ? 'concluido' : p.divergentes ? 'divergencia' : 'em_andamento',
        etapa: `${p.conferidos}/${p.total} itens conferidos${p.divergentes ? ` · ${p.divergentes} divergência${p.divergentes > 1 ? 's' : ''} aberta${p.divergentes > 1 ? 's' : ''}` : ''}`,
        responsavel: 'Supervisor',
        prazoTexto: a.data_auditoria ? `Auditoria de ${Utils.fmtData(a.data_auditoria)}` : '',
        prazoData: a.data_auditoria || null,
        genpro: 'nao', destino: 'SRE/escola'
      }));
    }

    // Etapa 2 GENPRO: visita à secretaria e pasta documental entram
    // no painel somente leitura (divergência/falta aberta), sem
    // duplicar o registro da área Regulação.
    for (const v of dados.visitas || []) {
      if (!noEscopo(v.escola)) continue;
      const itens = v.itens || [];
      const conferidos = itens.filter(i => i.situacao && i.situacao !== 'pendente').length;
      const divergentes = itens.filter(i => i.situacao === 'divergente');
      const prazos = divergentes.map(i => i.prazo).filter(Boolean).sort();
      const aberta = !v.status || v.status === 'em_andamento';
      linhas.push(linha({
        id: `visita_secretaria:${v.id}`, fonte: 'visita_secretaria', refId: v.id, escola: v.escola,
        tipo: 'Visita in loco à secretaria',
        titulo: v.titulo,
        situacao: !aberta ? 'concluido' : divergentes.length ? 'divergencia' : 'em_andamento',
        etapa: `${conferidos}/${itens.length} itens verificados${divergentes.length ? ` · ${divergentes.length} divergência${divergentes.length > 1 ? 's' : ''} aberta${divergentes.length > 1 ? 's' : ''}` : ''}`,
        responsavel: 'Supervisor',
        prazoTexto: prazos.length ? `Prazo da providência: ${Utils.fmtData(prazos[0])}` : (v.data_visita ? `Visita de ${Utils.fmtData(v.data_visita)}` : ''),
        prazoData: prazos[0] || v.data_visita || null,
        genpro: 'nao', destino: 'SRE/escola'
      }));
    }

    for (const pasta of dados.pastas || []) {
      if (!noEscopo(pasta.escola)) continue;
      const itens = pasta.itens || [];
      const conferidos = itens.filter(i => i.situacao && i.situacao !== 'pendente').length;
      const faltam = itens.filter(i => i.situacao === 'falta').length;
      const datas = itens.map(i => i.data_conferencia).filter(Boolean).sort();
      const aberta = !pasta.status || pasta.status === 'em_andamento';
      linhas.push(linha({
        id: `pasta_documental:${pasta.id}`, fonte: 'pasta_documental', refId: pasta.id, escola: pasta.escola,
        tipo: 'Pasta documental da escola (art. 23, VII)',
        titulo: pasta.titulo,
        situacao: !aberta || (conferidos === itens.length && !faltam) ? 'concluido' : faltam ? 'divergencia' : 'em_andamento',
        etapa: `${conferidos}/${itens.length} pastas conferidas${faltam ? ` · ${faltam} falta${faltam > 1 ? 'm' : ''}` : ''}`,
        responsavel: 'Supervisor',
        prazoTexto: datas.length ? `Última conferência: ${Utils.fmtData(datas[datas.length - 1])}` : '',
        prazoData: datas.length ? datas[datas.length - 1] : null,
        genpro: 'nao', destino: 'SRE/escola'
      }));
    }

    // Etapa 3 GENPRO: notificação de não conformidade (art. 23, §2º)
    // e demandas específicas (art. 28) entram no painel somente
    // leitura. Demanda sigilosa NUNCA vira linha individual: só uma
    // linha de contagem genérica, sem escola, assunto ou descrição
    // (vale para a tela, o CSV e o texto para a GENPRO).
    for (const n of dados.notificacoes || []) {
      if (!noEscopo(n.escola)) continue;
      const hoje = Utils.hojeISO();
      const vencida = n.status === 'enviada' && n.prazo && n.prazo < hoje;
      const situacao = n.status === 'resolvida' || n.status === 'arquivada' ? 'concluido'
        : n.status === 'enviada' || n.status === 'vencida_sem_resposta' ? 'aguardando_escola'
        : 'em_andamento';
      linhas.push(linha({
        id: `notificacao:${n.id}`, fonte: 'notificacao', refId: n.id, escola: n.escola,
        tipo: 'Notificação à direção (art. 23, §2º)',
        titulo: n.titulo,
        situacao,
        etapa: n.status === 'rascunho' ? 'Rascunho: revisar e enviar à direção'
          : vencida || n.status === 'vencida_sem_resposta' ? 'Prazo vencido sem resposta registrada'
          : n.status === 'resposta_recebida' ? 'Resposta recebida: conferir providências'
          : n.status === 'resolvida' ? 'Não conformidade resolvida'
          : 'Aguardando resposta da direção',
        responsavel: n.status === 'rascunho' || n.status === 'resposta_recebida' ? 'Supervisor' : 'Direção da escola',
        prazoTexto: n.prazo ? `Prazo: ${Utils.fmtData(n.prazo)}` : '',
        prazoData: n.prazo || null,
        genpro: 'nao', destino: 'Direção da escola'
      }));
    }

    const demandasAbertas = (dados.demandas || [])
      .filter(d => !['respondida', 'concluida', 'arquivada'].includes(d.situacao));
    for (const d of demandasAbertas.filter(x => x.sigilo !== 'sigiloso')) {
      if (d.escola && !noEscopo(d.escola)) continue;
      linhas.push(linha({
        id: `demanda:${d.id}`, fonte: 'demanda', refId: d.id,
        escola: d.escola || 'Sem escola relacionada',
        tipo: `Demanda específica (art. 28) — ${(typeof NotificacoesDemandas !== 'undefined' && NotificacoesDemandas.ORIGENS_DEMANDA[d.origem]) || d.origem}`,
        titulo: d.assunto,
        codigo: d.codigo_edocs || '',
        situacao: d.situacao === 'aguardando_escola' ? 'aguardando_escola' : 'em_andamento',
        etapa: (typeof NotificacoesDemandas !== 'undefined' && NotificacoesDemandas.SITUACOES_DEMANDA[d.situacao]) || d.situacao,
        responsavel: 'Supervisor',
        prazoTexto: d.prazo_resposta ? `Prazo de resposta: ${Utils.fmtData(d.prazo_resposta)}` : `Recebida em ${Utils.fmtData(d.data_recebimento)}`,
        prazoData: d.prazo_resposta || d.data_recebimento || null,
        genpro: 'nao', destino: 'Conforme a origem da demanda'
      }));
    }
    const sigilosas = demandasAbertas.filter(x => x.sigilo === 'sigiloso');
    if (sigilosas.length) {
      const prazos = sigilosas.map(d => d.prazo_resposta).filter(Boolean).sort();
      linhas.push(linha({
        id: 'demanda:sigilosas', fonte: 'demanda', refId: '',
        escola: 'Sigilo',
        tipo: 'Demandas específicas sigilosas (art. 28)',
        titulo: `${sigilosas.length} demanda${sigilosas.length > 1 ? 's' : ''} sigilosa${sigilosas.length > 1 ? 's' : ''} em aberto (conteúdo não exibido)`,
        situacao: 'em_andamento',
        etapa: 'Acompanhamento restrito ao supervisor (Regulação → Demandas)',
        responsavel: 'Supervisor',
        prazoTexto: prazos.length ? `Prazo de resposta mais próximo: ${Utils.fmtData(prazos[0])}` : '',
        prazoData: prazos[0] || null,
        genpro: 'nao', destino: 'Conforme a origem da demanda'
      }));
    }

    // Etapa 4 GENPRO: fluxos de aprovação de calendário/regimento
    // (art. 24) em aberto/atrasados e casos de vida escolar
    // (art. 23, XXII). Caso sigiloso NUNCA vira linha individual:
    // só contagem genérica, sem escola/instituto/resumo (vale para
    // tela, CSV e texto para a GENPRO).
    for (const fl of dados.fluxosCalReg || []) {
      if (!noEscopo(fl.escola)) continue;
      const itens = fl.itens || [];
      const feitos = itens.filter(i => i.situacao && i.situacao !== 'pendente').length;
      const aberto = !['aprovado', 'arquivado'].includes(fl.situacao);
      const atrasado = aberto && fl.prazo && fl.prazo < Utils.hojeISO();
      linhas.push(linha({
        id: `calendario_regimento:${fl.id}`, fonte: 'calendario_regimento', refId: fl.id, escola: fl.escola,
        tipo: fl.tipo === 'regimento' ? 'Aprovação do regimento escolar (art. 24)' : 'Aprovação do calendário escolar (art. 24)',
        titulo: fl.titulo, codigo: fl.codigo_edocs || '',
        situacao: !aberto ? 'concluido' : atrasado ? 'divergencia' : fl.situacao === 'aguardando_escola' || fl.situacao === 'em_diligencia' ? 'aguardando_escola' : 'em_andamento',
        etapa: `${(typeof CalendarioRegimentoVida !== 'undefined' && CalendarioRegimentoVida.SIT_FLUXO[fl.situacao]) || fl.situacao} · ${feitos}/${itens.length} itens do checklist${atrasado ? ' · prazo vencido' : ''}`,
        responsavel: fl.situacao === 'aguardando_escola' || fl.situacao === 'em_diligencia' || fl.situacao === 'em_elaboracao' ? 'Escola' : 'Supervisor',
        prazoTexto: fl.prazo ? `Prazo: ${Utils.fmtData(fl.prazo)}` : fl.data_aprovacao ? `Aprovado em ${Utils.fmtData(fl.data_aprovacao)}` : '',
        prazoData: fl.prazo || fl.data_aprovacao || null,
        genpro: 'nao', destino: 'SRE/escola'
      }));
    }
    const casosAbertos = (dados.casosVida || [])
      .filter(c => !['concluido', 'arquivado'].includes(c.situacao));
    for (const c of casosAbertos.filter(x => x.sigilo !== 'sigiloso')) {
      if (c.escola && !noEscopo(c.escola)) continue;
      linhas.push(linha({
        id: `vida_escolar:${c.id}`, fonte: 'vida_escolar', refId: c.id,
        escola: c.escola || 'Sem escola relacionada',
        tipo: `Regularização da vida escolar (art. 23, XXII) — ${(typeof CalendarioRegimentoVida !== 'undefined' && CalendarioRegimentoVida.INSTITUTOS[c.instituto]) || c.instituto}`,
        titulo: c.resumo,
        situacao: c.situacao === 'aguardando_escola' ? 'aguardando_escola' : 'em_andamento',
        etapa: c.situacao, responsavel: 'Supervisor',
        prazoTexto: c.data_orientacao ? `Orientação de ${Utils.fmtData(c.data_orientacao)}` : '',
        prazoData: c.data_orientacao || null,
        genpro: 'nao', destino: 'SRE/escola'
      }));
    }
    const casosSigilosos = casosAbertos.filter(x => x.sigilo === 'sigiloso');
    if (casosSigilosos.length) {
      linhas.push(linha({
        id: 'vida_escolar:sigilosos', fonte: 'vida_escolar', refId: '',
        escola: 'Sigilo',
        tipo: 'Regularização da vida escolar sigilosa (art. 23, XXII)',
        titulo: `${casosSigilosos.length} caso${casosSigilosos.length > 1 ? 's' : ''} sigiloso${casosSigilosos.length > 1 ? 's' : ''} em aberto (conteúdo não exibido)`,
        situacao: 'em_andamento',
        etapa: 'Acompanhamento restrito ao supervisor (Regulação → Vida escolar)',
        responsavel: 'Supervisor', prazoTexto: '', prazoData: null,
        genpro: 'nao', destino: 'SRE/escola'
      }));
    }

    return linhas.sort((x, y) =>
      (y.aberto - x.aberto) ||
      String(x.prazoData || '9999-12-31').localeCompare(String(y.prazoData || '9999-12-31')) ||
      x.escola.localeCompare(y.escola) || x.titulo.localeCompare(y.titulo));
  };

  const genproTexto = l => l.genpro === 'sim'
    ? 'Sim — interessada (processo ao CEE)'
    : l.genpro === 'ao_protocolar' ? 'Ao protocolar (processo ao CEE)' : 'Não';

  // ---------- Exportação para prestar informações à GENPRO ----------
  const COLUNAS = ['Escola', 'Fonte', 'Tipo', 'Processo/Documento', 'Código E-Docs', 'Situação',
    'Etapa atual', 'Responsável', 'Prazo/Vencimento', 'Janela de protocolo', 'GENPRO interessada', 'Destino'];

  const celulas = l => [l.escola, l.fonteRotulo, l.tipo, l.titulo, l.codigo || '—', l.situacaoRotulo,
    l.etapa, l.responsavel || '—', l.prazoTexto || '—', l.janela || '—', genproTexto(l), l.destino || '—'];

  const gerarCsv = linhas => {
    const escCsv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    return '﻿' + [COLUNAS, ...linhas.map(celulas)].map(c => c.map(escCsv).join(';')).join('\r\n') + '\r\n';
  };

  const gerarTexto = (linhas, hoje = new Date()) => {
    const porEscola = new Map();
    for (const l of linhas) {
      if (!porEscola.has(l.escola)) porEscola.set(l.escola, []);
      porEscola.get(l.escola).push(l);
    }
    const partes = [
      'Gestão à Vista — processos das escolas acompanhadas',
      `Data: ${Utils.fmtData(Utils.paraISO(hoje))} · Fundamento: Portaria SEDU 090-R/2022, art. 27 (GENPRO interessada nos processos destinados ao CEE-ES)`,
      ''
    ];
    if (!linhas.length) partes.push('Nenhum processo nos filtros selecionados.');
    for (const [escola, ls] of porEscola) {
      partes.push(escola);
      for (const l of ls) {
        partes.push(`- [${l.fonteRotulo}] ${l.titulo}`);
        partes.push(`  Tipo: ${l.tipo} · Situação: ${l.situacaoRotulo} · E-Docs: ${l.codigo || '—'}`);
        if (l.etapa) partes.push(`  Etapa atual: ${l.etapa}`);
        const resto = [
          l.responsavel ? `Responsável: ${l.responsavel}` : '',
          l.prazoTexto || '',
          l.janela ? `Janela de protocolo: ${l.janela}` : '',
          `GENPRO interessada: ${genproTexto(l)}`
        ].filter(Boolean).join(' · ');
        partes.push(`  ${resto}`);
      }
      partes.push('');
    }
    return partes.join('\n').trim() + '\n';
  };

  // ---------- Tela ----------
  let aba = 'processos';
  let dados = null;
  let avisoAuditoria = '';
  let abertoId = null;
  const f = { escola: '', situacao: '', fonte: '', encerrados: false };

  const carregar = async () => {
    const [rr, rp, rg, ra, rau, re, rv, rpd, rnot, rdem, rflux, rcasos] = await Promise.all([
      Db.client.from('renovacoes').select('*').order('vencimento_data', { ascending: true, nullsFirst: false }),
      Db.client.from('protocolo_acompanhamentos').select('*').order('vencimento_data', { ascending: true, nullsFirst: false }),
      Db.client.from('documentos_gerados').select('*').order('gerado_em', { ascending: false }),
      Db.client.from('atos_autorizativos').select('*'),
      Db.client.from('auditorias_atos').select('*').order('data_auditoria', { ascending: false }),
      Db.client.from('escolas').select('id,nome').eq('ativa', true).order('nome'),
      Db.client.from('visitas_secretaria').select('*').order('data_visita', { ascending: false }),
      Db.client.from('pastas_documentais').select('*').order('escola'),
      Db.client.from('notificacoes_nao_conformidade').select('*').order('created_at', { ascending: false }),
      Db.client.from('demandas_especificas').select('*').order('data_recebimento', { ascending: false }),
      Db.client.from('aprovacoes_calendario_regimento').select('*').order('created_at', { ascending: false }),
      Db.client.from('casos_vida_escolar').select('*').order('data_orientacao', { ascending: false })
    ]);
    for (const r of [rr, rp, rg, ra, re]) if (r.error) throw r.error;
    avisoAuditoria = rau.error ? 'A tabela de auditorias ainda não respondeu; os processos seguem disponíveis.' : '';

    // Escopo: as escolas do supervisor logado (supervisor_escolas);
    // sem vínculo, as escolas que já têm atos cadastrados.
    let escolas = [];
    try {
      const { data: u } = await Db.client.auth.getUser();
      if (u?.user) {
        const { data: vinculos } = await Db.client.from('supervisor_escolas')
          .select('escola_id').eq('user_id', u.user.id);
        const ids = new Set((vinculos || []).map(v => v.escola_id));
        escolas = (re.data || []).filter(e => ids.has(e.id));
      }
    } catch (_) { /* segue para o reserva abaixo */ }
    if (!escolas.length) {
      const nomes = new Set((ra.data || []).map(a => dobrar(a.escola)));
      escolas = (re.data || []).filter(e => nomes.has(dobrar(e.nome)));
    }

    dados = {
      renovacoes: rr.data || [], protocolos: rp.data || [], gerados: rg.data || [],
      atos: ra.data || [], auditorias: rau.error ? [] : (rau.data || []),
      visitas: rv.error ? [] : (rv.data || []), pastas: rpd.error ? [] : (rpd.data || []),
      notificacoes: rnot.error ? [] : (rnot.data || []), demandas: rdem.error ? [] : (rdem.data || []),
      fluxosCalReg: rflux.error ? [] : (rflux.data || []), casosVida: rcasos.error ? [] : (rcasos.data || []),
      escolas: escolas.map(e => e.nome), escolasObj: escolas
    };
    return dados;
  };

  const linhasFiltradas = () => agregar(dados).filter(l =>
    (f.encerrados || l.aberto) &&
    (!f.escola || l.escola === f.escola) &&
    (!f.situacao || l.situacao === f.situacao) &&
    (!f.fonte || l.fonte === f.fonte));

  const botaoNorma = termo =>
    `<button type="button" class="btn btn-sm btn-light prot-norma" data-norma="${Utils.esc(termo)}"><i class="bi bi-book"></i> Ver na Biblioteca</button>`;

  const ligarNormas = box => {
    box.querySelectorAll('[data-norma]').forEach(b => b.onclick = () => {
      if (typeof Legislacoes !== 'undefined' && Legislacoes.buscar) Legislacoes.buscar(b.dataset.norma);
      Biblioteca.abrir('legislacoes');
    });
  };

  const baixarCsv = linhas => {
    const csv = gerarCsv(linhas);
    if (typeof URL !== 'undefined' && URL.createObjectURL) {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `gestao-a-vista-${Utils.hojeISO()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      Utils.toast('CSV gerado com os filtros atuais.');
    } else {
      Utils.copiar(csv, 'CSV copiado.');
    }
  };

  const seloSituacao = l => {
    const classe = l.situacao === 'divergencia' || l.situacao === 'a_renovar' ? 'chip-alerta'
      : l.situacao === 'protocolado' ? 'chip-ok'
      : l.situacao === 'concluido' ? 'chip-historica' : 'chip-tipo';
    return `<span class="chip ${classe}">${Utils.esc(l.situacaoRotulo)}</span>`;
  };

  const processosHtml = linhas => {
    const todas = agregar(dados);
    const abertas = todas.filter(l => l.aberto);
    const cont = s => abertas.filter(l => l.situacao === s).length;
    return `
      <p class="small text-secondary">Painel único dos processos das escolas acompanhadas, para prestar informações à GENPRO
        (Portaria SEDU 090-R/2022, art. 27). A GENPRO consta como <strong>interessada</strong> nos processos destinados ao CEE-ES.
        Somente leitura: cada linha vem da sua tela de origem, sem duplicar registro. ${botaoNorma('090-R')}</p>
      <div class="gv-resumo" aria-label="Resumo dos processos abertos">
        <div class="gv-resumo-item"><strong>${abertas.length}</strong><span>processos abertos</span></div>
        <div class="gv-resumo-item"><strong>${cont('a_renovar')}</strong><span>atos a renovar</span></div>
        <div class="gv-resumo-item"><strong>${cont('aguardando_edocs')}</strong><span>aguardando o E-Docs</span></div>
        <div class="gv-resumo-item"><strong>${cont('divergencia')}</strong><span>divergências abertas</span></div>
      </div>
      <div class="gv-filtros">
        <div>
          <label class="form-label" for="gv-f-escola">Escola</label>
          <select id="gv-f-escola" class="form-select">
            <option value="">Todas as escolas</option>
            ${dados.escolas.map(e => `<option value="${Utils.esc(e)}" ${f.escola === e ? 'selected' : ''}>${Utils.esc(e)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="gv-f-situacao">Situação</label>
          <select id="gv-f-situacao" class="form-select">
            <option value="">Todas as situações</option>
            ${Object.entries(SITUACOES).map(([v, r]) => `<option value="${v}" ${f.situacao === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="form-label" for="gv-f-fonte">Fonte</label>
          <select id="gv-f-fonte" class="form-select">
            <option value="">Todas as fontes</option>
            ${Object.entries(FONTES).map(([v, r]) => `<option value="${v}" ${f.fonte === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <label class="gv-check">
          <input type="checkbox" class="form-check-input" id="gv-f-encerrados" ${f.encerrados ? 'checked' : ''}>
          <span>Incluir concluídos/arquivados</span>
        </label>
      </div>
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="gv-csv"><i class="bi bi-filetype-csv"></i> Exportar CSV</button>
        <button type="button" class="btn btn-light" id="gv-copiar"><i class="bi bi-clipboard"></i> Copiar texto para a GENPRO</button>
        <span class="small text-secondary" id="gv-contagem">${linhas.length} ${linhas.length === 1 ? 'processo' : 'processos'} nos filtros</span>
      </div>
      <div id="gv-lista">${listaProcessosHtml(linhas)}</div>`;
  };

  const listaProcessosHtml = linhas => linhas.length ? `
    <ul class="lista">
      ${linhas.map(l => `
      <li class="item" data-linha="${Utils.esc(l.id)}">
        <div class="item-corpo">
          <div class="item-titulo">${Utils.esc(l.titulo)}</div>
          <div class="item-meta">
            <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(l.escola))}</span>
            <span>${Utils.esc(l.fonteRotulo)} · ${Utils.esc(l.tipo)}</span>
            ${seloSituacao(l)}
            ${l.genpro !== 'nao' ? `<span class="chip chip-ok"><i class="bi bi-eye"></i> GENPRO interessada${l.genpro === 'ao_protocolar' ? ' ao protocolar' : ''}</span>` : ''}
          </div>
          <div class="item-obs">
            ${l.codigo ? `E-Docs <strong>${Utils.esc(l.codigo)}</strong> · ` : 'Sem código E-Docs · '}
            ${Utils.esc(l.etapa)}
            ${l.responsavel ? `<br>Responsável: ${Utils.esc(l.responsavel)}` : ''}
            ${l.prazoTexto ? ` · ${Utils.esc(l.prazoTexto)}` : ''}
            ${l.janela ? ` · Janela de protocolo: <strong>${Utils.esc(l.janela)}</strong>` : ''}
          </div>
        </div>
        <div class="acoes">
          <button type="button" class="btn btn-sm btn-light" data-origem="${Utils.esc(l.id)}">Abrir na origem</button>
        </div>
      </li>`).join('')}
    </ul>`
    : Utils.vazio('Nenhum processo nos filtros.', 'Ajuste a escola, a situação ou a fonte — ou inclua os concluídos/arquivados.');

  const abrirOrigem = (id, box) => {
    const [fonte, refId] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
    if (fonte === 'protocolo') location.hash = '#protocolo';
    else if (fonte === 'renovacao') Biblioteca.abrir('renovacoes');
    else if (fonte === 'ato') Biblioteca.abrir('atos');
    else if (fonte === 'gerado') Biblioteca.abrir('gerados');
    else if (fonte === 'auditoria') { aba = 'auditoria'; abertoId = refId; render(box); }
    else if (fonte === 'visita_secretaria' && typeof Regulacao !== 'undefined') Regulacao.abrirVisita(refId);
    else if (fonte === 'pasta_documental' && typeof Regulacao !== 'undefined') Regulacao.abrirPasta(refId);
    else if (fonte === 'notificacao' && typeof Regulacao !== 'undefined') Regulacao.abrirNotificacoes(refId);
    else if (fonte === 'demanda' && typeof Regulacao !== 'undefined') Regulacao.abrirDemandas(refId || undefined);
    else if (fonte === 'calendario_regimento' && typeof Regulacao !== 'undefined') Regulacao.abrirCalendarioRegimento(refId);
    else if (fonte === 'vida_escolar' && typeof Regulacao !== 'undefined') Regulacao.abrirVidaEscolar();
  };

  const desenharProcessos = box => {
    const area = box.querySelector('#gv-conteudo');
    area.innerHTML = processosHtml(linhasFiltradas());
    ligarNormas(area);
    const atualizar = () => {
      const linhas = linhasFiltradas();
      area.querySelector('#gv-lista').innerHTML = listaProcessosHtml(linhas);
      area.querySelector('#gv-contagem').textContent =
        `${linhas.length} ${linhas.length === 1 ? 'processo' : 'processos'} nos filtros`;
      ligarOrigens(area, box);
    };
    const ligarOrigens = (raiz, caixa) =>
      raiz.querySelectorAll('[data-origem]').forEach(b => b.onclick = () => abrirOrigem(b.dataset.origem, caixa));
    area.querySelector('#gv-f-escola').onchange = e => { f.escola = e.target.value; atualizar(); };
    area.querySelector('#gv-f-situacao').onchange = e => { f.situacao = e.target.value; atualizar(); };
    area.querySelector('#gv-f-fonte').onchange = e => { f.fonte = e.target.value; atualizar(); };
    area.querySelector('#gv-f-encerrados').onchange = e => { f.encerrados = e.target.checked; atualizar(); };
    area.querySelector('#gv-csv').onclick = () => baixarCsv(linhasFiltradas());
    area.querySelector('#gv-copiar').onclick = () =>
      Utils.copiar(gerarTexto(linhasFiltradas()), 'Texto copiado para prestar informações à GENPRO.');
    ligarOrigens(area, box);
  };

  // ---------- Auditoria: tela ----------
  const barraProgresso = p => `
    <div class="prot-progresso" role="progressbar" aria-valuenow="${p.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progresso da auditoria">
      <div class="prot-progresso-barra" style="width:${p.pct}%"></div>
    </div>
    <span class="prot-progresso-rotulo">${p.conferidos}/${p.total} conferidos · ${p.pct}%${p.divergentes ? ` · ${p.divergentes} divergência${p.divergentes > 1 ? 's' : ''}` : ''}</span>`;

  const salvarAuditoria = async a => {
    const { error } = await Db.client.from('auditorias_atos')
      .update({ itens: a.itens, status: a.status, observacao: a.observacao, updated_at: new Date().toISOString() })
      .eq('id', a.id);
    if (error) throw error;
  };

  const novaAuditoria = box => {
    Modal.abrir({
      titulo: 'Nova auditoria de atos',
      corpo: `
        <label class="form-label" for="gv-a-escola">Escola</label>
        <select id="gv-a-escola" class="form-select mb-3">
          <option value="">Selecione a escola…</option>
          ${dados.escolasObj.map(e => `<option value="${e.id}">${Utils.esc(e.nome)}</option>`).join('')}
        </select>
        <label class="form-label" for="gv-a-data">Data da auditoria</label>
        <input id="gv-a-data" type="date" class="form-control mb-3" value="${Utils.hojeISO()}">
        <label class="form-label" for="gv-a-obs">Observação (opcional)</label>
        <input id="gv-a-obs" class="form-control" placeholder="Ex.: conferência antes da janela de abril/2027">`,
      rotuloSalvar: 'Criar auditoria',
      aoSalvar: async root => {
        const escolaId = root.querySelector('#gv-a-escola').value;
        if (!escolaId) { Utils.toast('Selecione a escola.', 'erro'); return false; }
        const escola = dados.escolasObj.find(e => e.id === escolaId);
        const data = root.querySelector('#gv-a-data').value || Utils.hojeISO();
        const { data: criada, error } = await Db.client.from('auditorias_atos').insert({
          escola_id: escolaId,
          escola: escola.nome,
          titulo: `Auditoria de atos — ${Utils.escolaCurta(escola.nome)} (${Utils.fmtData(data)})`,
          data_auditoria: data,
          status: 'em_andamento',
          observacao: root.querySelector('#gv-a-obs').value.trim() || null,
          itens: itensAuditoria()
        }).select().single();
        if (error) throw error;
        Utils.toast('Auditoria criada.');
        abertoId = criada.id;
        render(box);
      }
    });
  };

  const atosVigentesHtml = escola => {
    const atos = (dados.atos || []).filter(a => dobrar(a.escola) === dobrar(escola));
    if (!atos.length) return '';
    const vigentes = atos.filter(a => !(typeof Renovacoes !== 'undefined' && Renovacoes.ehSuperado(a, dados.atos)));
    const superados = atos.length - vigentes.length;
    return `
      <div class="prot-resumo">
        <strong>Atos de referência desta escola</strong> (Biblioteca → Atos das escolas):
        <ul class="gv-atos-ref">
          ${vigentes.map(a => {
            const venc = typeof Renovacoes !== 'undefined' ? Renovacoes.vencimentoDe(a) : null;
            return `<li>${Utils.esc(a.ato)}${a.modalidade ? ` — ${Utils.esc(a.modalidade)}` : ''}${venc ? ` · vigente até ${Utils.fmtData(Utils.paraISO(venc.data))}${venc.estimado ? ' (estimado)' : ''}` : ''}</li>`;
          }).join('') || '<li>Nenhum ato vigente cadastrado.</li>'}
        </ul>
        ${superados ? `<span class="small text-secondary">${superados} ato${superados > 1 ? 's' : ''} superado${superados > 1 ? 's' : ''} por posterior vigente: só registro histórico, sem alerta.</span>` : ''}
      </div>`;
  };

  const SITUACAO_ITEM = {
    pendente: 'Pendente', conforme: 'Conforme', divergente: 'Divergente', nao_aplica: 'Não se aplica'
  };

  const detalheAuditoriaHtml = a => {
    const p = progressoAuditoria(a);
    const grupos = [...new Set((a.itens || []).map(i => i.grupo))];
    return `
      <button type="button" class="btn btn-light btn-sm mb-2" id="gv-a-voltar"><i class="bi bi-arrow-left"></i> Todas as auditorias</button>
      <h2 class="h5">${Utils.esc(a.titulo)}</h2>
      <div class="item-meta mb-2">
        <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(a.escola))}</span>
        <span>${Utils.fmtData(a.data_auditoria)}</span>
        ${a.observacao ? `<span>${Utils.esc(a.observacao)}</span>` : ''}
      </div>
      <div class="prot-progresso-linha" id="gv-a-progresso">${barraProgresso(p)}</div>
      <div class="row g-2 my-2">
        <div class="col-6 col-sm-4">
          <label class="form-label" for="gv-a-status">Situação da auditoria</label>
          <select id="gv-a-status" class="form-select">
            ${[['em_andamento', 'Em andamento'], ['concluida', 'Concluída'], ['arquivada', 'Arquivada']]
              .map(([v, r]) => `<option value="${v}" ${a.status === v ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
        </div>
        <div class="col-6 col-sm-4 d-flex align-items-end">
          <button type="button" class="btn btn-outline-danger" id="gv-a-excluir"><i class="bi bi-trash"></i> Excluir auditoria</button>
        </div>
      </div>
      ${atosVigentesHtml(a.escola)}
      ${grupos.map(grupo => `
        <h3 class="secao">${Utils.esc(grupo)}</h3>
        <ul class="prot-lista">
          ${(a.itens || []).map((item, idx) => item.grupo !== grupo ? '' : `
          <li class="prot-item ${item.situacao === 'conforme' ? 'prot-feito' : ''}" data-item="${idx}">
            <strong>${Utils.esc(item.titulo)}</strong>
            ${item.situacao === 'divergente' ? '<span class="chip chip-alerta">Divergência aberta</span>' : ''}
            ${item.data ? `<span class="chip chip-ok">${Utils.fmtData(item.data)}</span>` : ''}
            <p>${Utils.esc(item.descricao)}</p>
            <div class="prot-base">Fundamento: ${Utils.esc(item.base)} ${item.norma_busca ? botaoNorma(item.norma_busca) : ''}</div>
            <div class="gv-item-campos">
              <div>
                <label class="form-label" for="gv-i-sit-${idx}">Conferência</label>
                <select id="gv-i-sit-${idx}" class="form-select" data-campo="situacao">
                  ${Object.entries(SITUACAO_ITEM).map(([v, r]) => `<option value="${v}" ${item.situacao === v ? 'selected' : ''}>${r}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="form-label" for="gv-i-data-${idx}">Data</label>
                <input id="gv-i-data-${idx}" type="date" class="form-control" data-campo="data" value="${Utils.esc(item.data)}">
              </div>
              <div class="gv-campo-largo">
                <label class="form-label" for="gv-i-div-${idx}">Divergência encontrada</label>
                <textarea id="gv-i-div-${idx}" class="form-control" rows="2" data-campo="divergencia" placeholder="O que não confere, e onde">${Utils.esc(item.divergencia)}</textarea>
              </div>
              <div class="gv-campo-largo">
                <label class="form-label" for="gv-i-prov-${idx}">Providência</label>
                <textarea id="gv-i-prov-${idx}" class="form-control" rows="2" data-campo="providencia" placeholder="O que será feito, por quem e até quando">${Utils.esc(item.providencia)}</textarea>
              </div>
            </div>
            <button type="button" class="btn btn-primary btn-sm mt-2" data-salvar-item="${idx}"><i class="bi bi-check-lg"></i> Salvar item</button>
            ${item.situacao === 'divergente' ? `<button type="button" class="btn btn-light btn-sm mt-2" data-notificar-item="${idx}"><i class="bi bi-envelope-exclamation"></i> Gerar notificação à direção</button>` : ''}
            ${(item.historico || []).length ? `
              <details class="gv-historico">
                <summary>Histórico deste item (${item.historico.length})</summary>
                <ul>${[...item.historico].reverse().map(h => `
                  <li>${Utils.fmtData(h.data)} — ${Utils.esc(SITUACAO_ITEM[h.situacao] || h.situacao)}${h.divergencia ? ` · Divergência: ${Utils.esc(h.divergencia)}` : ''}${h.providencia ? ` · Providência: ${Utils.esc(h.providencia)}` : ''}</li>`).join('')}
                </ul>
              </details>` : ''}
          </li>`).join('')}
        </ul>`).join('')}`;
  };

  const desenharAuditoria = box => {
    const area = box.querySelector('#gv-conteudo');
    const aberta = (dados.auditorias || []).find(a => a.id === abertoId);
    const cabecalho = `
      <p class="small text-secondary">Conferência do ato vigente com SEGES, CEE-ES, PPP/PDI/PAI, regimento, calendário e
        declaração/histórico/diploma/certificado (Portaria SEDU 090-R/2022, art. 23, VIII). Registre a divergência,
        a providência e a data; o histórico fica salvo por escola. ${botaoNorma('090-R')}</p>
      ${avisoAuditoria ? `<p class="aviso-offline">${Utils.esc(avisoAuditoria)}</p>` : ''}
      <div class="gv-acoes">
        <button type="button" class="btn btn-primary" id="gv-a-nova"><i class="bi bi-plus-lg"></i> Nova auditoria</button>
      </div>`;

    if (aberta) {
      area.innerHTML = cabecalho + detalheAuditoriaHtml(aberta);
      ligarNormas(area);
      area.querySelector('#gv-a-nova').onclick = () => novaAuditoria(box);
      area.querySelector('#gv-a-voltar').onclick = () => { abertoId = null; render(box); };
      area.querySelector('#gv-a-status').onchange = async e => {
        aberta.status = e.target.value;
        try { await salvarAuditoria(aberta); Utils.toast('Situação da auditoria salva.'); } catch (err) { Utils.erro(err); }
      };
      area.querySelector('#gv-a-excluir').onclick = async () => {
        if (!confirm('Excluir esta auditoria? Essa ação não pode ser desfeita.')) return;
        const { error } = await Db.client.from('auditorias_atos').delete().eq('id', aberta.id);
        if (error) { Utils.erro(error); return; }
        abertoId = null;
        Utils.toast('Auditoria excluída.');
        render(box);
      };
      area.querySelectorAll('[data-notificar-item]').forEach(btn => {
        btn.onclick = () => {
          const item = aberta.itens[+btn.dataset.notificarItem];
          NotificacoesDemandas.prepararNova({
            chave: `auditoria:${aberta.id}:${item.chave}`,
            escola_id: aberta.escola_id, escola: aberta.escola,
            origem_tipo: 'auditoria', origem_id: aberta.id,
            origem_descricao: `Auditoria de atos de ${Utils.fmtData(aberta.data_auditoria)} — item “${item.titulo}”`,
            nao_conformidade: `${item.titulo}.${item.divergencia ? ` Divergência encontrada: ${item.divergencia}` : ''}`,
            fundamento: item.base || 'Portaria SEDU 090-R/2022, art. 23, §2º',
            providencias: item.providencia || '', prazo: null
          });
          Regulacao.abrirNotificacoes();
        };
      });
      area.querySelectorAll('[data-salvar-item]').forEach(btn => {
        btn.onclick = async () => {
          const idx = +btn.dataset.salvarItem;
          const li = area.querySelector(`[data-item="${idx}"]`);
          const item = aberta.itens[idx];
          const novo = {
            situacao: li.querySelector('[data-campo="situacao"]').value,
            divergencia: li.querySelector('[data-campo="divergencia"]').value.trim(),
            providencia: li.querySelector('[data-campo="providencia"]').value.trim(),
            data: li.querySelector('[data-campo="data"]').value || Utils.hojeISO()
          };
          if (novo.situacao === 'divergente' && !novo.divergencia) {
            Utils.toast('Descreva a divergência encontrada antes de salvar.', 'erro');
            li.querySelector('[data-campo="divergencia"]').focus();
            return;
          }
          const mudou = ['situacao', 'divergencia', 'providencia'].some(c => (item[c] || '') !== novo[c]);
          Object.assign(item, novo);
          if (mudou) {
            item.historico = [...(item.historico || []),
              { data: novo.data, situacao: novo.situacao, divergencia: novo.divergencia, providencia: novo.providencia }];
          }
          btn.disabled = true;
          try {
            await salvarAuditoria(aberta);
            Utils.toast('Item da auditoria salvo.');
            render(box);
          } catch (e) { Utils.erro(e); btn.disabled = false; }
        };
      });
      return;
    }

    const auditorias = dados.auditorias || [];
    area.innerHTML = cabecalho + (auditorias.length ? `
      <ul class="lista mt-2">
        ${auditorias.map(a => { const p = progressoAuditoria(a); return `
        <li class="item" data-id="${a.id}">
          <div class="item-corpo" data-acao="abrir" role="button" tabindex="0">
            <div class="item-titulo">${Utils.esc(a.titulo)}</div>
            <div class="item-meta">
              <span class="chip chip-tipo">${Utils.esc(Utils.escolaCurta(a.escola))}</span>
              <span>${Utils.fmtData(a.data_auditoria)}</span>
              <span>${a.status === 'em_andamento' ? 'Em andamento' : a.status === 'concluida' ? 'Concluída' : 'Arquivada'}</span>
              ${p.divergentes ? `<span class="chip chip-alerta">${p.divergentes} divergência${p.divergentes > 1 ? 's' : ''}</span>` : ''}
            </div>
            <div class="prot-progresso-linha">${barraProgresso(p)}</div>
          </div>
        </li>`; }).join('')}
      </ul>`
      : '<p class="small text-secondary mt-3">Nenhuma auditoria ainda. Crie a primeira pelo botão “Nova auditoria” — uma por escola, conferindo ato vigente × SEGES × CEE-ES × documentos.</p>');
    ligarNormas(area);
    area.querySelector('#gv-a-nova').onclick = () => novaAuditoria(box);
    area.querySelectorAll('[data-acao="abrir"]').forEach(el => {
      const abrir = () => { abertoId = el.closest('.item').dataset.id; render(box); };
      el.addEventListener('click', abrir);
      el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === el) abrir(); });
    });
  };

  const render = async box => {
    await carregar();
    box.innerHTML = `
      <div class="cabecalho"><h1>Gestão à Vista</h1></div>
      <div class="abas" role="tablist">
        <button role="tab" data-aba="processos" class="${aba === 'processos' ? 'ativa' : ''}" aria-selected="${aba === 'processos'}">Processos</button>
        <button role="tab" data-aba="auditoria" class="${aba === 'auditoria' ? 'ativa' : ''}" aria-selected="${aba === 'auditoria'}">Auditoria de atos (${(dados.auditorias || []).length})</button>
      </div>
      <div id="gv-conteudo"></div>`;
    box.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => {
      aba = b.dataset.aba;
      if (aba === 'processos') abertoId = null;
      render(box);
    });
    if (aba === 'processos') desenharProcessos(box);
    else desenharAuditoria(box);
  };

  return { render, agregar, gerarCsv, gerarTexto, itensAuditoria, progressoAuditoria, SITUACOES, FONTES };
})();
