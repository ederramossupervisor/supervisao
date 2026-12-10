// Transcrição de voz no próprio aparelho (Whisper via Transformers.js).
// Nenhum áudio sai do navegador; o modelo é baixado uma vez e fica guardado no aparelho.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';

// Para mais precisão (e mais peso), troque por 'onnx-community/whisper-small'
const MODELO = 'onnx-community/whisper-base';

env.allowLocalModels = false;

let reconhecedor = null;

const carregar = () => {
  if (reconhecedor) return reconhecedor;
  const arquivos = {};
  reconhecedor = pipeline('automatic-speech-recognition', MODELO, {
    device: 'wasm',
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' },
    progress_callback: p => {
      if (p.status !== 'progress' || !p.total) return;
      arquivos[p.file] = { carregado: p.loaded, total: p.total };
      const lista = Object.values(arquivos);
      const total = lista.reduce((s, a) => s + a.total, 0);
      const feito = lista.reduce((s, a) => s + a.carregado, 0);
      postMessage({ tipo: 'baixando', pct: Math.min(100, Math.round((feito / total) * 100)) });
    }
  }).catch(e => { reconhecedor = null; throw e; });
  return reconhecedor;
};

onmessage = async ({ data }) => {
  try {
    const asr = await carregar();
    postMessage({ tipo: 'transcrevendo' });
    const r = await asr(data.audio, {
      language: 'portuguese',
      task: 'transcribe',
      chunk_length_s: 30,
      stride_length_s: 5
    });
    postMessage({ tipo: 'pronto', texto: (r.text || '').trim() });
  } catch (e) {
    postMessage({ tipo: 'erro', mensagem: e?.message || String(e) });
  }
};
