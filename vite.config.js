import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

function apiProxy(env) {
  return {
    name: 'betvision-api-proxy',
    configureServer(server) {
      server.middlewares.use('/api/football', async (req, res) => {
        const target = new URL(req.url ?? '/', 'https://v3.football.api-sports.io');
        await pipeJson(target, res, {
          'x-apisports-key': env.APISPORTS_KEY ?? '',
        });
      });

      server.middlewares.use('/api/odds', async (req, res) => {
        const target = new URL(req.url ?? '/', 'https://api.the-odds-api.com');
        if (!target.searchParams.has('apiKey')) {
          target.searchParams.set('apiKey', env.ODDS_API_KEY ?? '');
        }
        await pipeJson(target, res);
      });

      server.middlewares.use('/api/sportmonks', async (req, res) => {
        const target = new URL(req.url ?? '/', 'https://api.sportmonks.com');
        if (!target.searchParams.has('api_token') && env.SPORTMONKS_API_TOKEN) {
          target.searchParams.set('api_token', env.SPORTMONKS_API_TOKEN);
        }
        await pipeJson(target, res);
      });
    },
  };
}

async function pipeJson(target, res, headers = {}) {
  try {
    const response = await fetch(target, { headers });
    const body = await response.text();
    res.statusCode = response.status;
    res.setHeader('content-type', response.headers.get('content-type') ?? 'application/json');
    res.end(body);
  } catch (error) {
    res.statusCode = 502;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: 'proxy_error', message: error.message }));
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [apiProxy(env), react()],
  };
});
