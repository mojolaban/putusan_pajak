import { extract } from './extract.js';

self.onmessage = async (e) => {
  const { files } = e.data;
  let batch = [];
  for (let i = 0; i < files.length; i++) {
    const { file, sig } = files[i];
    try {
      batch.push(extract(file.name, await file.text(), sig));
    } catch (err) {
      batch.push({ f: file.name, sig, out: 'lain', th: {}, regs: {}, terms: [], pas: [], tpm: [], amar: '', err: String(err) });
    }
    if (batch.length >= 20 || i === files.length - 1) { self.postMessage({ recs: batch }); batch = []; }
  }
  self.postMessage({ done: true });
};
