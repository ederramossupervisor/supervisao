// Comunicação com o Apps Script (upload, download e exclusão no Drive)
const Drive = (() => {
  const LIMITE_MB = 25;

  const chamar = async payload => {
    if (!CONFIG.APPS_SCRIPT_URL) throw new Error('Configure APPS_SCRIPT_URL em js/config.js.');
    const { data } = await Db.client.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error('Sessão expirada. Entre novamente.');
    // Sem cabeçalho Content-Type: evita a requisição de pré-verificação (CORS) do Apps Script
    const res = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ ...payload, token }) });
    const json = await res.json();
    if (!json.ok) throw new Error(json.erro || 'Falha ao falar com o Drive.');
    return json;
  };

  const lerBase64 = arquivo => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    r.readAsDataURL(arquivo);
  });

  // caminho: ['Legislações'] ou ['Pareceres', 'Escola', 'Tema']
  const enviar = async (arquivo, caminho) => {
    if (arquivo.size > LIMITE_MB * 1024 * 1024) throw new Error(`Arquivo maior que ${LIMITE_MB} MB.`);
    const base64 = await lerBase64(arquivo);
    return chamar({ acao: 'upload', caminho, nome: arquivo.name, mime: arquivo.type, base64 });
  };

  const baixar = async (id, nomeFallback = 'arquivo') => {
    Utils.toast('Baixando…');
    const r = await chamar({ acao: 'download', id });
    const bytes = Uint8Array.from(atob(r.base64), c => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: r.mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = r.nome || nomeFallback;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const excluir = id => chamar({ acao: 'excluir', id });

  const mover = (id, caminho) => chamar({ acao: 'mover', id, caminho });

  const tamanho = b => {
    if (!b) return '';
    return b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`;
  };

  // HTML do campo de arquivo; obrigatorio = true ao criar
  const campoArquivo = (obrigatorio, atual) => `
    <label class="form-label" for="f-arquivo">${obrigatorio ? 'Arquivo' : 'Trocar arquivo (opcional)'}</label>
    <input id="f-arquivo" name="arquivo" type="file" class="form-control mb-1" ${obrigatorio ? 'required' : ''}>
    ${atual ? `<p class="small text-secondary mb-3">Atual: ${Utils.esc(atual)}</p>` : '<div class="mb-3"></div>'}`;

  return { enviar, baixar, excluir, mover, tamanho, campoArquivo };
})();
