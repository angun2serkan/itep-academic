import { Router } from 'express';
import OpenAI from 'openai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, '../cache/tts');

const ALLOWED_VOICES = new Set(['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer']);
const MODEL = 'tts-1';

fs.mkdirSync(CACHE_DIR, { recursive: true });

const router = Router();

router.post('/tts', async (req, res) => {
  const { text, voice = 'alloy', speed = 1.0 } = req.body || {};

  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'text is required' });
  }
  if (text.length > 4000) {
    return res.status(400).json({ error: 'text exceeds 4000 characters' });
  }
  if (!ALLOWED_VOICES.has(voice)) {
    return res.status(400).json({ error: `voice must be one of ${[...ALLOWED_VOICES].join(', ')}` });
  }
  const speedNum = Number(speed);
  if (!Number.isFinite(speedNum) || speedNum < 0.25 || speedNum > 4) {
    return res.status(400).json({ error: 'speed must be between 0.25 and 4' });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'OPENAI_API_KEY missing on server' });
  }

  const cacheKey = crypto
    .createHash('sha256')
    .update(`${MODEL}|${voice}|${speedNum}|${text}`)
    .digest('hex');
  const cachePath = path.join(CACHE_DIR, `${cacheKey}.mp3`);

  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('X-TTS-Cache', fs.existsSync(cachePath) ? 'hit' : 'miss');

  if (fs.existsSync(cachePath)) {
    return fs.createReadStream(cachePath).pipe(res);
  }

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const speech = await openai.audio.speech.create({
      model: MODEL,
      voice,
      speed: speedNum,
      input: text,
      response_format: 'mp3',
    });
    const buffer = Buffer.from(await speech.arrayBuffer());
    fs.writeFileSync(cachePath, buffer);
    return res.send(buffer);
  } catch (err) {
    console.error('[tts]', err);
    res.removeHeader('Content-Type');
    return res.status(err.status || 502).json({
      error: err.message || 'TTS generation failed',
    });
  }
});

export default router;
