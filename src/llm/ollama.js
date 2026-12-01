// Ollama chat client for the optional "polish" pass. Tuned for the cloud-hosted
// `inkling-2-small:cloud` model, but any Ollama chat model works.
//
// Defaults and why:
//  - baseUrl '/ollama'   same-origin proxy (Caddy in prod, Vite in dev) — no CORS,
//                        no mixed content, and any API key stays server-side.
//  - think: false        a polish must land in a couple of seconds at the table;
//                        reasoning adds latency for no gain on a 5-line rewrite.
//  - temperature 1 / top_p 1   the sampling Inkling 2 is evaluated at.
//  - num_predict 400     hard cap so a runaway reply can't stall the table.
//  - no `format` schema  Ollama's cloud does not support structured outputs, so
//                        callers ask for JSON in the prompt and parse leniently.
// Degrades gracefully: offline / unreachable / slow → throws a short message and
// the caller keeps its offline result. The network is never load-bearing.
export const OLLAMA_DEFAULTS = Object.freeze({
  baseUrl: '/ollama',
  model: 'inkling-2-small:cloud',
  think: false,
  timeoutMs: 20000,
  options: Object.freeze({ temperature: 1, top_p: 1, num_predict: 400 }),
});

export function createOllamaClient({
  baseUrl = OLLAMA_DEFAULTS.baseUrl,
  model = OLLAMA_DEFAULTS.model,
  think = OLLAMA_DEFAULTS.think,
  timeoutMs = OLLAMA_DEFAULTS.timeoutMs,
  options = OLLAMA_DEFAULTS.options,
  fetchImpl,
  navigatorRef,
} = {}) {
  const nav = navigatorRef ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  const doFetch = fetchImpl ?? (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : undefined);
  const base = String(baseUrl || '').trim().replace(/\/+$/, '');
  const configured = !!base && !!model;

  function online() { return !nav || nav.onLine !== false; }

  async function post(modelName, messages) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      return await doFetch(`${base}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ model: modelName, messages, stream: false, think, options }),
        signal: ctrl?.signal,
      });
    } catch (e) {
      throw new Error(e?.name === 'AbortError' ? 'the model took too long' : 'could not reach Ollama');
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    configured,
    online,
    ready: () => configured && online() && !!doFetch,
    // messages: [{ role: 'system' | 'user' | 'assistant', content }] → reply text
    async chat(messages) {
      if (!configured) throw new Error('no Ollama endpoint configured');
      if (!doFetch) throw new Error('fetch unavailable');
      if (!online()) throw new Error('offline — connect to polish');

      let res = await post(model, messages);
      // A local Ollama names the hosted model `<name>:cloud`; the direct
      // ollama.com API may list it without the suffix. Retry once bare.
      if (res.status === 404 && /:cloud$/.test(model)) {
        res = await post(model.replace(/:cloud$/, ''), messages);
      }
      if (!res.ok) throw new Error(`Ollama error (${res.status})`);
      const data = await res.json();
      const text = data?.message?.content;
      if (typeof text !== 'string' || !text.trim()) throw new Error('the model returned nothing');
      return text;
    },
  };
}
