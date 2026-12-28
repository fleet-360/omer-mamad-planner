// The Express app, shared by the local server (server/index.js) and the Vercel function (api/index.js).
import express from 'express';
import { config } from './config.js';
import { attachUser } from './auth.js';
import { router } from './routes.js';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(attachUser);

app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }); // a customer's plans do not stay in the browser of a shared computer
app.use('/api', router);
app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error('[api]', err);
  // err.type: refused by the body reader, whose English text speaks of our internals
  const text = err.type ? (err.status === 413 ? 'הקובץ גדול מדי' : 'הבקשה לא תקינה') : err.expose ? err.message : config.env === 'production' || process.env.VERCEL ? 'שגיאת שרת' : err.message;
  res.status(err.status || 500).json({ error: text });
});
