// Mesin bahasa di perangkat (opsional). Tidak ada teks yang dikirim ke luar komputer ini.
const OLLAMA = 'http://localhost:11434';
export async function detectEngines() {
  const out = [];
  try { if ('LanguageModel' in self) { const a = await self.LanguageModel.availability(); if (a !== 'unavailable') out.push({ id: 'browser', ready: a === 'available' }); } } catch { /* tidak tersedia */ }
  try { const r = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(1200) }); if (r.ok) { const j = await r.json(); for (const m of (j.models || []).slice(0, 6)) out.push({ id: `ollama:${m.name}`, ready: true }); } } catch { /* tidak berjalan */ }
  return out;
}
const SYS = (en) => (en
  ? 'You are a tax litigation analyst for the Indonesian tax authority. Answer only from the FACTS below. Cite ruling numbers. If the facts do not answer the question, say so. Be concise.'
  : 'Anda analis sengketa pajak untuk otoritas pajak Indonesia. Jawab hanya berdasarkan FAKTA di bawah. Sebut nomor putusan yang dirujuk. Jika fakta tidak menjawab pertanyaan, katakan terus terang. Jawab ringkas dalam bahasa Indonesia.');
let session = null;
export async function aiAnswer(engine, question, facts, en, onText) {
  const prompt = `${SYS(en)}\n\nFACTS:\n${facts.slice(0, 9000)}\n\nQUESTION: ${question}`;
  if (engine === 'browser') {
    session ??= await self.LanguageModel.create();
    let acc = ''; for await (const chunk of session.promptStreaming(prompt)) { acc += chunk; onText(acc); }
    return acc;
  }
  const model = engine.replace(/^ollama:/, '');
  const r = await fetch(`${OLLAMA}/api/chat`, { method: 'POST', body: JSON.stringify({ model, stream: false, messages: [{ role: 'system', content: SYS(en) }, { role: 'user', content: `FACTS:\n${facts.slice(0, 14000)}\n\nQUESTION: ${question}` }] }) });
  const j = await r.json(); onText(j.message?.content || ''); return j.message?.content || '';
}
