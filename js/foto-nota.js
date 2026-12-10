// Fotos de uma nota: tirar (ou escolher), ver e remover. Os arquivos ficam no Supabase Storage.
const FotoNota = (() => {
  const BUCKET = 'notas-fotos';
  const LADO_MAX = 1600;

  const arquivos = () => Db.client.storage.from(BUCKET);

  const apagar = async lista => {
    if (!lista.length) return;
    const { error } = await arquivos().remove(lista.map(f => f.caminho));
    if (error) console.warn('Foto não apagada:', error.message);
  };

  // Reduz a foto da câmera (vários MB) para algo leve, respeitando a orientação
  const reduzir = file => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, LADO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * escala);
      c.height = Math.round(img.naturalHeight * escala);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('Não foi possível processar a foto.'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler esta imagem.')); };
    img.src = url;
  });

  const montar = (box, salvas) => {
    let mantidas = [...salvas];
    const removidas = [];
    const novas = [];

    box.innerHTML = `
      <span class="form-label d-block">Fotos</span>
      <div class="fotos"></div>
      <button type="button" class="btn btn-light" data-foto><i class="bi bi-camera"></i> Tirar foto</button>
      <input type="file" accept="image/*" capture="environment" hidden>`;
    const grade = box.querySelector('.fotos');
    const botao = box.querySelector('[data-foto]');
    const entrada = box.querySelector('input');

    const item = (f, url, nova) => {
      const fig = document.createElement('figure');
      fig.innerHTML = `
        <a target="_blank" rel="noopener" aria-label="Abrir foto"><img alt="Foto da nota"></a>
        <button type="button" class="btn btn-sm btn-light" aria-label="Remover foto"><i class="bi bi-trash"></i></button>
        ${nova ? '<figcaption>não salva</figcaption>' : ''}`;
      const poe = u => { fig.querySelector('img').src = u; fig.querySelector('a').href = u; };
      if (url) poe(url);
      fig.querySelector('button').onclick = () => {
        if (!confirm('Remover esta foto?')) return;
        if (nova) { novas.splice(novas.indexOf(f), 1); URL.revokeObjectURL(url); }
        else { mantidas = mantidas.filter(x => x !== f); removidas.push(f); }
        fig.remove();
      };
      grade.appendChild(fig);
      return poe;
    };

    mantidas.forEach(f => {
      const poe = item(f, '', false);
      arquivos().createSignedUrl(f.caminho, 3600).then(({ data }) => { if (data) poe(data.signedUrl); });
    });

    botao.onclick = () => entrada.click();
    entrada.onchange = async () => {
      const file = entrada.files[0];
      entrada.value = '';
      if (!file) return;
      botao.disabled = true;
      try {
        const blob = await reduzir(file);
        const f = { blob };
        novas.push(f);
        item(f, URL.createObjectURL(blob), true);
      } catch (e) {
        Utils.erro(e);
      } finally {
        botao.disabled = false;
      }
    };

    return {
      pendente: () => novas.length > 0,
      total: () => mantidas.length + novas.length,
      enviar: async () => {
        for (const f of novas) {
          if (f.caminho) continue;   // já enviada numa tentativa anterior
          const caminho = `${crypto.randomUUID()}.jpg`;
          const { error } = await arquivos().upload(caminho, f.blob, { contentType: 'image/jpeg' });
          if (error) throw new Error(`Não foi possível enviar a foto: ${error.message}`);
          f.caminho = caminho;
        }
        return [...mantidas, ...novas].map(({ caminho }) => ({ caminho }));
      },
      confirmar: () => apagar(removidas)
    };
  };

  return { montar, apagar };
})();
