import { systemPrompt, toolSchema, formatFluencyBlock } from './_common.js';

export { systemPrompt, toolSchema };

export function buildUserMessage({ task, question, transcript, fluency }) {
  return [
    `Task: ${task.title || 'Part 1'} — personal / experiential question`,
    `Target speaking length: ${task.speakSeconds ?? 45}s`,
    'Test conditions: the question was shown on screen. The speaker had time to read it and prepare notes before speaking.',
    '',
    `Question: ${question}`,
    '',
    'Transcript:',
    (transcript || '').trim() || '(empty)',
    '',
    formatFluencyBlock(fluency),
    '',
    'Evaluate this response by calling the provide_feedback tool.',
  ].join('\n');
}
