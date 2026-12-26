/* Runs the app outside Claude: data lives in this device's storage. index.html only talks to window.claude.use(name). */
(() => {
  const P = 'income-app:', DATA = P + 'data';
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

  window.claude = { use: async n => ({ db: broken ? null : db, downloads })[n] ?? null };
  window.incomeLocal = {
    all: () => clone(store),
    replace(next) { broken = null; save(clone(next)); },
    saved: () => { try { return localStorage.getItem(P + 'backup-at') || ''; } catch { return ''; } },
    markSaved: d => { try { localStorage.setItem(P + 'backup-at', d); } catch {} }
  };
  try { localStorage.removeItem(P + 'api-key'); } catch {} /* an early version could store one */
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
