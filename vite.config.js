import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Mirror the production Caddy gateway in dev: /ollama → OLLAMA_UPSTREAM (see .env.example).
  const env = loadEnv(mode, process.cwd(), 'OLLAMA_');
  const key = env.OLLAMA_API_KEY;
  return {
    server: {
      proxy: {
        '/ollama': {
          target: env.OLLAMA_UPSTREAM || 'http://localhost:11434',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/ollama/, ''),
          configure: (proxy) => proxy.on('proxyReq', (req) => {
            req.removeHeader('origin');
            if (key) req.setHeader('authorization', `Bearer ${key}`);
          }),
        },
      },
    },
    test: {
      environment: 'jsdom',
      include: ['tests/**/*.test.js'],
      setupFiles: ['tests/setup.js'],
    },
  };
});
