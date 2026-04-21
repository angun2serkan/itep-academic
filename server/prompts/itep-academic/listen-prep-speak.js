import { systemPrompt, toolSchema, formatFluencyBlock } from './_common.js';

export { systemPrompt, toolSchema };

export function buildUserMessage({ task, question, transcript, fluency }) {
  return [
    `Task: ${task.title || 'Part 2'} — academic / opinion question`,
    `Target speaking length: ${task.speakSeconds ?? 60}s`,
    'Test conditions: the question was only played as audio (no text on screen). The speaker heard it once, could take notes while listening, then had prep time before speaking. Treat minor factual or reference slips about the stimulus charitably, since the speaker relied on memory.',
    '',
    `Question (audio transcript): ${question}`,
    '',
    'Transcript of the speaker\'s response:',
    (transcript || '').trim() || '(empty)',
    '',
    formatFluencyBlock(fluency),
    '',
    'Evaluate this response by calling the provide_feedback tool.',
  ].join('\n');
}
