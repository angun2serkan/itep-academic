import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { fileURLToPath } from 'node:url';
import { dirname, resolve as pathResolve } from 'node:path';
import transcribeRouter from './routes/transcribe.js';
import feedbackRouter from './routes/feedback.js';
import ttsRouter from './routes/tts.js';
import authRouter from './routes/auth.js';
import creditsRouter from './routes/credits.js';
import checkoutRouter from './routes/checkout.js';
import adminRouter from './routes/admin.js';
import { attachUser } from './middleware/auth.js';
import { bootstrapAdmin } from './lib/bootstrap.js';

const app = express();
const PORT = Number(process.env.PORT) || 5200;

app.set('trust proxy', 1);
app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);
app.use(attachUser);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
    anthropicConfigured: Boolean(process.env.ANTHROPIC_API_KEY),
    resendConfigured: Boolean(process.env.RESEND_API_KEY),
    nowpaymentsConfigured: Boolean(process.env.NOWPAYMENTS_API_KEY),
    ipnSecretConfigured: Boolean(process.env.NOWPAYMENTS_IPN_SECRET),
    time: new Date().toISOString(),
  });
});

app.use('/api', authRouter);
app.use('/api', creditsRouter);
app.use('/api', checkoutRouter);
app.use('/api', adminRouter);
app.use('/api', transcribeRouter);
app.use('/api', feedbackRouter);
app.use('/api', ttsRouter);

if (process.env.NODE_ENV === 'production') {
  const here = dirname(fileURLToPath(import.meta.url));
  const distPath = pathResolve(here, '../dist');
  app.use(express.static(distPath));
  app.get(/^\/(?!api\/).*/, (_req, res) => {
    res.sendFile(pathResolve(distPath, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[server error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal error' });
});

await bootstrapAdmin();

app.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY) console.warn('[server] OPENAI_API_KEY missing');
  if (!process.env.ANTHROPIC_API_KEY) console.warn('[server] ANTHROPIC_API_KEY missing');
  if (!process.env.RESEND_API_KEY) console.warn('[server] RESEND_API_KEY missing — verification emails go to console');
  if (!process.env.NOWPAYMENTS_API_KEY) console.warn('[server] NOWPAYMENTS_API_KEY missing — checkout runs in stub mode');
  else if (!process.env.NOWPAYMENTS_IPN_SECRET) console.warn('[server] NOWPAYMENTS_IPN_SECRET missing — webhooks will be rejected');
});
