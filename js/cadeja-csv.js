// Leitura da planilha de solicitações de vagas baixada do portal CadEJA (CSV com ";" em Windows-1252)
// Só as colunas úteis são lidas: CPF e data de nascimento são deixados de lado de propósito.
const CadejaCsv = (() => {
  const semAcento = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  const CAMPOS = {
    'protocolo': 'protocolo', 'nome': 'nome', 'telefone': 'telefone', 'outro contato': 'outro_contato',
    'municipio': 'municipio', 'bairro/regiao': 'bairro', 'escolaridade': 'escolaridade', 'turno preferido': 'turno',
    'pcd': 'pcd', 'deficiencia': 'deficiencia', 'data do cadastro': 'data_cadastro', 'situacao': 'situacao', 'status': 'status'
  };

  // O portal exporta em Windows-1252; se vier em UTF-8, também funciona
  const decodificar = buffer => {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
    catch (_) { return new TextDecoder('windows-1252').decode(buffer); }
  };

  const separarLinhas = (texto, sep) => {
    const linhas = [];
    let campo = '', linha = [], aspas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (aspas) {
        if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
        else campo += c;
      } else if (c === '"') aspas = true;
      else if (c === sep) { linha.push(campo); campo = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        linha.push(campo); campo = '';
        linhas.push(linha); linha = [];
      } else campo += c;
    }
    if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }
    return linhas;
  };

  const dataIso = br => { const m = String(br ?? '').match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };

  // "ALICE BRANDÃO PIRES DUARTE" -> "Alice Brandão Pires Duarte"
  const nomeProprio = nome => String(nome ?? '').toLocaleLowerCase('pt-BR').replace(/\S+/g, (p, i) =>
    i > 0 && ['da', 'de', 'do', 'das', 'dos', 'e'].includes(p) ? p : p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1));

  const aguardandoContato = r => semAcento(r.situacao) === 'aguardando contato';

  const parsear = texto => {
    texto = texto.replace(/^﻿/, '');
    const primeira = texto.split(/\r?\n/).find(l => l.trim());
    if (!primeira) throw new Error('A planilha está vazia.');
    const sep = (primeira.match(/;/g) || []).length >= (primeira.match(/,/g) || []).length ? ';' : ',';
    const linhas = separarLinhas(texto, sep).filter(l => l.some(c => c.trim()));
    const cab = linhas[0].map(c => CAMPOS[semAcento(c)] ?? null);
    if (!cab.includes('protocolo') || !cab.includes('nome') || !cab.includes('situacao')) {
      throw new Error('Não reconheci as colunas. Use a planilha “solicitações de vagas” baixada do CadEJA (colunas Protocolo, Nome e Situação).');
    }
    return linhas.slice(1).map(l => {
      const o = {};
      cab.forEach((campo, i) => { if (campo) o[campo] = String(l[i] ?? '').trim(); });
      o.data_cadastro = dataIso(o.data_cadastro);
      o.nome = nomeProprio(o.nome);
      return o;
    }).filter(o => o.protocolo && o.nome);
  };

  return { decodificar, parsear, aguardandoContato, nomeProprio };
})();
