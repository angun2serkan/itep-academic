import { Router } from 'express';
import multer from 'multer';
import OpenAI, { toFile } from 'openai';
import { computeFluency } from '../lib/fluency.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

router.post('/transcribe', upload.single('audio'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'audio dosyası eksik' });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'Sunucuda OPENAI_API_KEY tanımlı değil' });
  }

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const filename = req.file.originalname || 'audio.webm';
    const file = await toFile(req.file.buffer, filename, {
      type: req.file.mimetype || 'audio/webm',
    });

    const result = await openai.audio.transcriptions.create({
      file,
      model: 'whisper-1',
      language: 'en',
      response_format: 'verbose_json',
      timestamp_granularities: ['word'],
    });

    const words = result.words || [];
    const duration = result.duration || 0;
    const fluency = computeFluency({ words, duration });

    res.json({
      text: result.text || '',
      language: result.language || null,
      duration,
      words,
      fluency,
    });
  } catch (err) {
    const status = err.status || 502;
    console.error('[transcribe]', err);
    res.status(status).json({
      error: err.message || 'Transkripsiyon başarısız',
    });
  }
});

export default router;
