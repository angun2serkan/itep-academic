import { Router } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROMPTS_ROOT = path.join(__dirname, '../prompts');

const router = Router();

const promptCache = new Map();

async function loadPromptModule(examId, taskType) {
  const key = `${examId}/${taskType}`;
  if (promptCache.has(key)) return promptCache.get(key);

  if (!/^[a-z0-9-]+$/i.test(examId) || !/^[a-z0-9-]+$/i.test(taskType)) {
    throw Object.assign(new Error('Invalid examId or taskType'), { status: 400 });
  }

  const modulePath = path.join(PROMPTS_ROOT, examId, `${taskType}.js`);
  if (!fs.existsSync(modulePath)) {
    throw Object.assign(
      new Error(`No feedback prompt configured for ${examId}/${taskType}`),
      { status: 404 }
    );
  }

  const mod = await import(pathToFileURL(modulePath).href);
  if (!mod.systemPrompt || !mod.toolSchema || !mod.buildUserMessage) {
    throw Object.assign(
      new Error(`Prompt module ${key} is missing required exports`),
      { status: 500 }
    );
  }
  promptCache.set(key, mod);
  return mod;
}

router.post('/feedback', async (req, res) => {
  const { examId, taskType, task, question, transcript, fluency } = req.body || {};

  if (typeof examId !== 'string' || !examId.trim()) {
    return res.status(400).json({ error: 'examId is required' });
  }
  if (typeof taskType !== 'string' || !taskType.trim()) {
    return res.status(400).json({ error: 'taskType is required' });
  }
  if (!task || typeof task !== 'object') {
    return res.status(400).json({ error: 'task is required' });
  }
  if (typeof question !== 'string' || !question.trim()) {
    return res.status(400).json({ error: 'question is required' });
  }
  if (typeof transcript !== 'string') {
    return res.status(400).json({ error: 'transcript is required' });
  }
  if (!fluency || typeof fluency !== 'object') {
    return res.status(400).json({ error: 'fluency stats are required' });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY missing on server' });
  }

  let promptModule;
  try {
    promptModule = await loadPromptModule(examId, taskType);
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const userMessage = promptModule.buildUserMessage({ task, question, transcript, fluency });

  try {
    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2000,
      system: promptModule.systemPrompt,
      tools: [promptModule.toolSchema],
      tool_choice: { type: 'tool', name: promptModule.toolSchema.name },
      messages: [{ role: 'user', content: userMessage }],
    });

    const toolUse = (response.content || []).find((b) => b.type === 'tool_use');
    if (!toolUse) {
      return res
        .status(502)
        .json({ error: 'Model did not return the expected tool call' });
    }
    return res.json(toolUse.input);
  } catch (err) {
    console.error('[feedback]', err);
    return res.status(err.status || 502).json({
      error: err.message || 'Feedback generation failed',
    });
  }
});

export default router;
