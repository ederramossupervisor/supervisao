// Áudios de uma nota: gravar, ouvir e remover. Os arquivos ficam no Supabase Storage.
const AudioNota = (() => {
  const BUCKET = 'notas-audio';
  const MAX_SEG = 15 * 60;
  const FORMATOS = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];

  const arquivos = () => Db.client.storage.from(BUCKET);
  const relogio = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  const apagar = async lista => {
    if (!lista.length) return;
    const { error } = await arquivos().remove(lista.map(a => a.caminho));
    if (error) console.warn('Áudio não apagado:', error.message);
  };

  // Monta a área de áudios dentro de "box" e devolve os controles usados pelo formulário
  const montar = (box, salvos) => {
    let mantidos = [...salvos];
    const removidos = [];
    const novos = [];
    let gravacao = null;   // { gravador, fim }
    let pedindo = false;
    let encerrado = false;

    box.innerHTML = `
      <span class="form-label d-block">Áudios</span>
      <ul class="audios"></ul>
      <button type="button" class="btn btn-light" data-gravar></button>`;
    const lista = box.querySelector('ul');
    const botao = box.querySelector('[data-gravar]');

    const rotulo = seg => {
      botao.innerHTML = seg === undefined
        ? '<i class="bi bi-mic"></i> Gravar áudio'
        : `<i class="bi bi-stop-circle-fill"></i> Parar (${relogio(seg)})`;
      botao.classList.toggle('gravando', seg !== undefined);
    };

    const item = (a, url, novo) => {
      const li = document.createElement('li');
      li.innerHTML = `
        <audio controls preload="metadata"></audio>
        <span class="small text-secondary">${relogio(a.duracao || 0)}${novo ? ' · não salvo' : ''}</span>
        <button type="button" class="btn btn-sm btn-light" aria-label="Remover áudio"><i class="bi bi-trash"></i></button>`;
      if (url) li.querySelector('audio').src = url;
      li.querySelector('button').onclick = () => {
        if (!confirm('Remover este áudio?')) return;
        if (novo) { novos.splice(novos.indexOf(a), 1); URL.revokeObjectURL(url); }
        else { mantidos = mantidos.filter(x => x !== a); removidos.push(a); }
        li.remove();
      };
      lista.appendChild(li);
      return li;
    };

    // Áudios já salvos: o endereço temporário chega depois
    mantidos.forEach(a => {
      const li = item(a, '', false);
      arquivos().createSignedUrl(a.caminho, 3600).then(({ data, error }) => {
        if (error) li.querySelector('span').textContent = 'Não foi possível carregar';
        else li.querySelector('audio').src = data.signedUrl;
      });
    });

    const parar = async () => {
      if (!gravacao) return;
      const { gravador, fim } = gravacao;
      if (gravador.state !== 'inactive') gravador.stop();
      await fim;
    };

    const gravar = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        Utils.toast('Este navegador não grava áudio.', 'erro');
        return;
      }
      let som;
      pedindo = true;
      botao.disabled = true;
      try {
        som = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (encerrado) { som.getTracks().forEach(t => t.stop()); return; }
        const formato = FORMATOS.find(f => MediaRecorder.isTypeSupported(f));
        const gravador = new MediaRecorder(som, { ...(formato && { mimeType: formato }), audioBitsPerSecond: 32000 });
        const partes = [];
        const inicio = Date.now();
        const segundos = () => Math.round((Date.now() - inicio) / 1000);
        const timer = setInterval(() => {
          rotulo(segundos());
          if (segundos() >= MAX_SEG) parar();
        }, 500);
        const fim = new Promise(resolve => {
          gravador.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
          gravador.onstop = () => {
            clearInterval(timer);
            som.getTracks().forEach(t => t.stop());
            gravacao = null;
            rotulo();
            if (!encerrado && partes.length) {
              const mime = (gravador.mimeType || partes[0].type || 'audio/webm').split(';')[0];
              const a = { blob: new Blob(partes, { type: mime }), mime, duracao: segundos() };
              novos.push(a);
              item(a, URL.createObjectURL(a.blob), true);
            }
            resolve();
          };
        });
        gravador.start(1000);
        gravacao = { gravador, fim };
        rotulo(0);
      } catch (e) {
        som?.getTracks().forEach(t => t.stop());
        console.error(e);
        Utils.toast(e.name === 'NotAllowedError' ? 'Permita o uso do microfone para gravar.' : 'Não foi possível usar o microfone.', 'erro');
      } finally {
        pedindo = false;
        botao.disabled = false;
      }
    };

    botao.onclick = () => { if (!pedindo) (gravacao ? parar() : gravar()); };
    rotulo();

    return {
      parar,
      pendente: () => !!gravacao || novos.length > 0,
      total: () => mantidos.length + novos.length,
      // Envia os novos e devolve a lista final para gravar na nota
      enviar: async () => {
        for (const a of novos) {
          if (a.caminho) continue;   // já enviado numa tentativa anterior
          const caminho = `${crypto.randomUUID()}.${a.mime.includes('mp4') ? 'm4a' : 'webm'}`;
          const { error } = await arquivos().upload(caminho, a.blob, { contentType: a.mime });
          if (error) throw new Error(`Não foi possível enviar o áudio: ${error.message}`);
          a.caminho = caminho;
        }
        return [...mantidos, ...novos].map(({ caminho, mime, duracao }) => ({ caminho, mime, duracao }));
      },
      // Depois que a nota foi salva, apaga os arquivos removidos
      confirmar: () => apagar(removidos),
      encerrar: () => {
        encerrado = true;
        parar();
        box.querySelectorAll('audio').forEach(a => a.pause());
      }
    };
  };

  return { montar, apagar };
})();
