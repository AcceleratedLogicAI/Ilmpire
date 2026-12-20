import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const V43_ENTRY = path.join(__dirname, 'ilmpire-v43-web-client.html');
const V31_ENTRY = path.join(__dirname, 'Ilmpire_V31_Home_Arena.html');

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', entry: 'ilmpire-v43-web-client.html' });
});

app.get(['/', '/index.html', '/v43', '/ilmpire-v43-web-client.html'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(V43_ENTRY);
});

app.get(['/v31', '/Ilmpire_V31_Home_Arena.html'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(V31_ENTRY);
});

app.use((req, res) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(V43_ENTRY);
  }
  return res.status(404).json({ error: 'Not found' });
});

app.listen(PORT, HOST, () => {
  console.log(`Ilmpire server listening on http://${HOST}:${PORT}`);
});
