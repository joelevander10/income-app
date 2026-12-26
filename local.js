/* Runs the app outside Claude: data lives in this device's storage, and the Claude tab calls the
   Anthropic API with the user's own key. index.html only talks to window.claude.use(name). */
(() => {
  const P = 'income-app:', KEY = P + 'api-key', DATA = P + 'data', MODEL = 'claude-sonnet-5-6';
  const clone = v => JSON.parse(JSON.stringify(v)), subs = new Set();
  const read = () => { const t = localStorage.getItem(DATA); return t ? JSON.parse(t) : {}; };
  let store = {}, broken = null;
  try { store = read(); } catch (e) { broken = e; }
  const save = next => {
    if (broken) throw { code: 'unavailable' };
    try { localStorage.setItem(DATA, JSON.stringify(next)); }
    catch (e) { throw { code: e?.name === 'QuotaExceededError' ? 'quota_exceeded' : 'unavailable' }; }
    store = next; for (const f of subs) f();
  };
  /* another open window of the app changed the data */
  addEventListener('storage', e => { if (e.key === DATA || e.key === null) { try { store = read(); for (const f of subs) f(); } catch {} } });
  /* read fresh before each write, so two open windows can't overwrite each other */
  const change = f => { const next = broken ? {} : read(); f(next); save(next); };
  const isO = v => v && typeof v === 'object' && !Array.isArray(v);
  const merge = (a, b) => { const o = { ...(isO(a) ? a : {}) }; for (const k in b) o[k] = isO(b[k]) ? merge(o[k], b[k]) : b[k]; return o; };
  const snap = p => ({ id: p.split('/').pop(), exists: p in store, data: () => p in store ? clone(store[p]) : undefined, metadata: { fromCache: false } });
  const listen = f => { subs.add(f); queueMicrotask(f); return () => subs.delete(f); };
  const db = {
    doc: p => ({
      get: async () => snap(p),
      set: async v => change(s => { s[p] = clone(v); }),
      update: async v => change(s => { if (!(p in s)) throw { code: 'invalid_argument' }; s[p] = merge(s[p], clone(v)); }),
      delete: async () => change(s => { delete s[p]; }),
      onSnapshot: f => listen(() => f(snap(p)))
    }),
    collection: c => ({ onSnapshot: f => listen(() => f({ docs: Object.keys(store).filter(k => k.startsWith(c + '/')).sort().map(snap), metadata: { fromCache: false } })) })
  };

  const downloads = {
    async save({ filename, data }) {
      const ext = filename.split('.').pop(), type = ext === 'json' ? 'application/json' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const file = new File([data], filename, { type });
      /* iPhone: the share sheet has "Save to Files" */
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return { status: 'saved' }; }
        catch (e) { if (e.name === 'AbortError') throw { code: 'declined' }; }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000); return { status: 'saved' };
    }
  };

  const key = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  async function post(body, signal) {
    let r;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', 'x-api-key': key(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify(body)
      });
    } catch (e) { throw { code: signal?.aborted ? 'cancelled' : 'offline' }; }
    const j = await r.json().catch(() => null);
    if (r.ok && j) return j;
    if (signal?.aborted) throw { code: 'cancelled' };
    const m = j?.error?.message || '';
    throw { code: r.status === 401 || r.status === 403 ? 'bad_key' : /credit balance|billing/i.test(m) || r.status === 402 ? 'no_credit' : r.status === 429 ? 'rate_limited' : r.status === 404 ? 'no_model' : 'upstream_error', message: m };
  }
  async function sample(input, { tools = [], signal, onText } = {}) {
    if (!key()) throw { code: 'no_key' };
    const [first, ...rest] = input; while (rest.length && rest[0].role !== 'user') rest.shift();
    const messages = rest.map(m => ({ role: m.role, content: m.content })), said = [];
    const show = () => { const text = said.join('\n\n'); if (text) onText?.({ text }); return text; };
    const partial = e => { const text = said.join('\n\n'); throw text ? { ...e, text } : e; };
    for (let round = 0; round < 8; round++) {
      const res = await post({
        model: MODEL, max_tokens: 8000, system: first.content, messages,
        ...(tools.length ? { tools: tools.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema || { type: 'object' } })), ...(round === 7 ? { tool_choice: { type: 'none' } } : {}) } : {})
      }, signal).catch(partial);
      if (res.stop_reason === 'refusal') throw { code: 'refused' };
      const t = res.content.filter(b => b.type === 'text').map(b => b.text).join('').trim(); if (t) said.push(t);
      const text = show(), calls = res.content.filter(b => b.type === 'tool_use');
      if (res.stop_reason !== 'tool_use' || !calls.length) { if (!text) throw { code: 'empty_completion' }; return { text, truncated: res.stop_reason === 'max_tokens' }; }
      messages.push({ role: 'assistant', content: res.content });
      const results = [];
      for (const c of calls) {
        let out, bad = false;
        try { const tool = tools.find(t => t.name === c.name); if (!tool) throw new Error('unknown tool'); out = await tool.execute(c.input || {}, { signal }); }
        catch (e) { out = 'Error: ' + (e?.message || 'failed'); bad = true; }
        results.push({ type: 'tool_result', tool_use_id: c.id, content: typeof out === 'string' ? out : JSON.stringify(out), ...(bad ? { is_error: true } : {}) });
      }
      messages.push({ role: 'user', content: results });
    }
    partial({ code: 'upstream_error' });
  }
  sample.limits = async () => ({ tools: { maxCount: 20 } });

  window.claude = { use: async n => ({ db: broken ? null : db, downloads, sample })[n] ?? null };
  window.incomeLocal = {
    hasKey: () => !!key(),
    setKey(k) { if (k) localStorage.setItem(KEY, k); else localStorage.removeItem(KEY); },
    all: () => clone(store),
    replace(next) { broken = null; save(clone(next)); },
    saved: () => { try { return localStorage.getItem(P + 'backup-at') || ''; } catch { return ''; } },
    markSaved: d => { try { localStorage.setItem(P + 'backup-at', d); } catch {} }
  };
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
