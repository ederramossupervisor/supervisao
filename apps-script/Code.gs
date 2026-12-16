/**
 * Supervisão — backend do Drive (Google Apps Script)
 *
 * PASSO A PASSO
 * 1. Cole este código em um projeto novo em script.google.com.
 * 2. Em configurar(), troque EMAIL_PERMITIDO pelo e-mail que você usa para entrar no app.
 * 3. Execute a função configurar() uma vez (autorize quando o Google pedir).
 *    Ela cria a pasta "Supervisão" no seu Drive, com Legislações, Modelos e Pareceres.
 * 4. Implantar → Nova implantação → Tipo: App da Web
 *      Executar como: Eu  |  Quem pode acessar: Qualquer pessoa
 * 5. Copie a URL terminada em /exec para APPS_SCRIPT_URL em js/config.js.
 *
 * Segurança: cada pedido leva o login do Supabase; o script confere com o Supabase
 * se o usuário é o EMAIL_PERMITIDO. Sem isso, nada é lido, gravado ou apagado.
 * Depois de alterar o código, use Implantar → Gerenciar implantações → editar → nova versão.
 */

const PASTAS_PERMITIDAS = ['Legislações', 'Modelos', 'Pareceres'];

function configurar() {
  PropertiesService.getScriptProperties().setProperties({
    SUPABASE_URL: 'https://pwwyvvbifurmovabprto.supabase.co',
    SUPABASE_KEY: 'sb_publishable_zwXfP6f1X7VKCSoCz1SsqQ_uC7ttej1',
    EMAIL_PERMITIDO: 'ecramos@sedu.es.gov.br'
  });
  const raiz = pastaRaiz_();
  PASTAS_PERMITIDAS.forEach(n => filho_(raiz, n));
  Logger.log('Pasta raiz pronta: ' + raiz.getUrl());
}

function doGet() {
  return ContentService.createTextOutput('Supervisão: ativo');
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    if (!autorizado_(req.token)) return json_({ ok: false, erro: 'Não autorizado. Entre no app novamente.' });
    switch (req.acao) {
      case 'upload':   return json_(upload_(req));
      case 'download': return json_(download_(req));
      case 'excluir':  return json_(excluir_(req));
      case 'mover':    return json_(mover_(req));
      case 'email':    return json_(email_(req));
      default:         return json_({ ok: false, erro: 'Ação desconhecida.' });
    }
  } catch (err) {
    return json_({ ok: false, erro: String(err && err.message || err) });
  }
}

/* ---------- Ações ---------- */

function upload_(req) {
  const pasta = destino_(req.caminho);
  const blob = Utilities.newBlob(Utilities.base64Decode(req.base64), req.mime || 'application/octet-stream', limparNome_(req.nome) || 'arquivo');
  const arq = pasta.createFile(blob);
  return { ok: true, id: arq.getId(), nome: arq.getName(), mime: arq.getMimeType(), tamanho: arq.getSize() };
}

function download_(req) {
  const arq = arquivoDaRaiz_(req.id);
  const blob = arq.getBlob();
  return { ok: true, nome: arq.getName(), mime: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}

function mover_(req) {
  arquivoDaRaiz_(req.id).moveTo(destino_(req.caminho));
  return { ok: true };
}

function excluir_(req) {
  arquivoDaRaiz_(req.id).setTrashed(true);
  return { ok: true };
}

/* ---------- E-mail (fluxo CadEJA) ---------- */

// Só envia para estes domínios: impede que o script seja usado para mandar e-mail a qualquer pessoa.
// O e-mail sai da conta que executa o script, e as respostas das escolas chegam nessa caixa de entrada.
const EMAIL_DOMINIOS_PERMITIDOS = ['sedu.es.gov.br', 'edu.es.gov.br'];

// Execute esta função UMA vez no editor (botão Executar) para o Google pedir a permissão de envio de e-mail.
// Não envia nada: só consulta a cota diária e, com isso, dispara a tela de autorização.
function autorizarEmail() {
  Logger.log('Permissão de e-mail ok. Envios restantes hoje: ' + MailApp.getRemainingDailyQuota());
}

function email_(req) {
  const para = String(req.para || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) throw new Error('E-mail do destinatário inválido.');
  if (EMAIL_DOMINIOS_PERMITIDOS.indexOf(para.split('@')[1]) === -1) throw new Error('Destinatário fora dos domínios permitidos.');
  const assunto = String(req.assunto || '').slice(0, 200);
  const corpo = String(req.corpo || '');
  if (!assunto || !corpo) throw new Error('Assunto e texto são obrigatórios.');

  // Fecha o e-mail como a sua assinatura padrão: "Atenciosamente," + imagem da assinatura
  const opcoes = { to: para, subject: assunto, body: corpo + '\n\nAtenciosamente,' };
  let imagem = '';
  if (req.assinatura && String(req.assinatura).length < 700000) {
    opcoes.inlineImages = { assinatura: Utilities.newBlob(Utilities.base64Decode(req.assinatura), 'image/png', 'assinatura.png') };
    imagem = '<img src="cid:assinatura" alt="Assinatura" width="600" style="width:600px;max-width:100%;height:auto;border:0">';
  }
  opcoes.htmlBody = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222">' +
    htmlSeguro_(corpo).replace(/\n/g, '<br>') + '<br><br>Atenciosamente,<br>' + imagem + '</div>';
  MailApp.sendEmail(opcoes);
  return { ok: true };
}

function htmlSeguro_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ---------- Pastas ---------- */

// Cria (se preciso) e devolve a pasta do caminho, sempre dentro de "Supervisão"
function destino_(caminhoBruto) {
  const caminho = (caminhoBruto || []).map(limparNome_).filter(String);
  if (!caminho.length || PASTAS_PERMITIDAS.indexOf(caminho[0]) === -1) {
    throw new Error('Pasta de destino inválida.');
  }
  let pasta = pastaRaiz_();
  caminho.forEach(nome => { pasta = filho_(pasta, nome); });
  return pasta;
}

function pastaRaiz_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('RAIZ_ID');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* recria abaixo */ }
  }
  const pasta = DriveApp.createFolder('Supervisão');
  props.setProperty('RAIZ_ID', pasta.getId());
  return pasta;
}

function filho_(pai, nome) {
  const it = pai.getFoldersByName(nome);
  return it.hasNext() ? it.next() : pai.createFolder(nome);
}

// Só mexe em arquivos que estão dentro da pasta "Supervisão"
function arquivoDaRaiz_(id) {
  if (!id) throw new Error('Arquivo não informado.');
  const arq = DriveApp.getFileById(id);
  const raizId = pastaRaiz_().getId();
  let nivel = [arq.getParents()];
  for (let i = 0; i < 6; i++) {
    const proximos = [];
    for (const it of nivel) {
      while (it.hasNext()) {
        const p = it.next();
        if (p.getId() === raizId) return arq;
        proximos.push(p.getParents());
      }
    }
    if (!proximos.length) break;
    nivel = proximos;
  }
  throw new Error('Arquivo fora da pasta Supervisão.');
}

function limparNome_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]/g, '-').trim().slice(0, 150);
}

/* ---------- Autorização (login do Supabase) ---------- */

function autorizado_(token) {
  if (!token) return false;
  const cache = CacheService.getScriptCache();
  const chave = 'tk_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)).slice(0, 40);
  if (cache.get(chave) === '1') return true;

  const p = PropertiesService.getScriptProperties();
  const r = UrlFetchApp.fetch(p.getProperty('SUPABASE_URL') + '/auth/v1/user', {
    headers: { apikey: p.getProperty('SUPABASE_KEY'), Authorization: 'Bearer ' + token },
    muteHttpExceptions: true
  });
  if (r.getResponseCode() !== 200) return false;
  const email = String(JSON.parse(r.getContentText()).email || '').toLowerCase();
  const ok = email !== '' && email === String(p.getProperty('EMAIL_PERMITIDO') || '').toLowerCase();
  if (ok) cache.put(chave, '1', 300);
  return ok;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}