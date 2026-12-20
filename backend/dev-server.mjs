// Stand-in for API Gateway (local runs, Render, any Node host): turns HTTP requests into the same event shape
// the Lambda receives, so the exact production handler runs on your machine.
import http from 'node:http';
import { handler } from './src/handler.mjs';
import { refreshDistricts } from './src/coldwave.mjs';

const PORT = Number(process.env.PORT ?? 8787);

http
  .createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'content-type, x-demo-role, x-demo-pin, x-demo-agent, x-lang');
    res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, OPTIONS');
    if (req.method === 'OPTIONS') return res.writeHead(204).end();

    const chunks = [];
    for await (const c of req) chunks.push(c);
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const event = {
      rawPath: url.pathname,
      queryStringParameters: Object.fromEntries(url.searchParams),
      headers: req.headers,
      body: Buffer.concat(chunks).toString() || undefined,
      requestContext: { http: { method: req.method } },
    };
    const r = await handler(event);
    res.writeHead(r.statusCode, r.headers).end(r.body);
    console.log(`${req.method} ${url.pathname} -> ${r.statusCode}`);
  })
  .listen(PORT, () => console.log(`PramanSetu API on http://localhost:${PORT}`));

// On AWS an EventBridge schedule refreshes the weather; on other hosts the server does it
// itself: shortly after start, then every 3 hours, so the scores use live district weather.
const refreshWeather = () =>
  refreshDistricts()
    .then((r) => console.log(`weather refresh: ${r.filter((x) => x.ok).length}/${r.length} districts live`))
    .catch((e) => console.log('weather refresh failed:', e.message));
if (process.env.WEATHER_AUTO !== 'off') {
  setTimeout(refreshWeather, 5000);
  setInterval(refreshWeather, 3 * 3600_000).unref();
}
