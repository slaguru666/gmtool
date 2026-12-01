import { describe, it, expect } from 'vitest';
import { createOllamaClient, OLLAMA_DEFAULTS } from '../../src/llm/ollama.js';

function recFetch(replies) {
  const calls = [];
  const f = async (url, opts) => {
    calls.push({ url, body: JSON.parse(opts.body) });
    const r = replies[Math.min(calls.length - 1, replies.length - 1)];
    return { ok: r.status === 200, status: r.status, json: async () => r.json };
  };
  f.calls = calls;
  return f;
}
const ok = (content) => ({ status: 200, json: { message: { role: 'assistant', content } } });
const msgs = [{ role: 'user', content: 'hi' }];

describe('createOllamaClient', () => {
  it('defaults to the same-origin proxy and the Inkling cloud model', () => {
    expect(OLLAMA_DEFAULTS.baseUrl).toBe('/ollama');
    expect(OLLAMA_DEFAULTS.model).toBe('inkling-2-small:cloud');
  });

  it('posts a non-streaming, non-thinking chat with the tuned options', async () => {
    const f = recFetch([ok('hello')]);
    const c = createOllamaClient({ fetchImpl: f, navigatorRef: { onLine: true } });
    expect(c.ready()).toBe(true);
    expect(await c.chat(msgs)).toBe('hello');
    expect(f.calls[0].url).toBe('/ollama/api/chat');
    expect(f.calls[0].body).toEqual({
      model: 'inkling-2-small:cloud', messages: msgs, stream: false, think: false,
      options: { temperature: 1, top_p: 1, num_predict: 400 },
    });
    expect(f.calls[0].body.format).toBeUndefined(); // cloud has no structured outputs
  });

  it('trims trailing slashes from the base URL', async () => {
    const f = recFetch([ok('x')]);
    await createOllamaClient({ baseUrl: 'http://box:11434//', fetchImpl: f }).chat(msgs);
    expect(f.calls[0].url).toBe('http://box:11434/api/chat');
  });

  it('retries once without the :cloud suffix on a 404', async () => {
    const f = recFetch([{ status: 404, json: {} }, ok('bare')]);
    const c = createOllamaClient({ fetchImpl: f });
    expect(await c.chat(msgs)).toBe('bare');
    expect(f.calls.map((x) => x.body.model)).toEqual(['inkling-2-small:cloud', 'inkling-2-small']);
  });

  it('refuses when offline and is not ready', async () => {
    const c = createOllamaClient({ fetchImpl: recFetch([ok('x')]), navigatorRef: { onLine: false } });
    expect(c.ready()).toBe(false);
    await expect(c.chat(msgs)).rejects.toThrow(/offline/);
  });

  it('surfaces clear errors: unreachable, non-ok, empty, timeout', async () => {
    const boom = async () => { throw new TypeError('net'); };
    await expect(createOllamaClient({ fetchImpl: boom }).chat(msgs)).rejects.toThrow(/could not reach Ollama/);
    await expect(createOllamaClient({ fetchImpl: recFetch([{ status: 502, json: {} }]) }).chat(msgs)).rejects.toThrow(/Ollama error \(502\)/);
    await expect(createOllamaClient({ fetchImpl: recFetch([ok('  ')]) }).chat(msgs)).rejects.toThrow(/returned nothing/);
    const hang = (url, opts) => new Promise((_, rej) => {
      opts.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    });
    await expect(createOllamaClient({ fetchImpl: hang, timeoutMs: 5 }).chat(msgs)).rejects.toThrow(/too long/);
  });
});
