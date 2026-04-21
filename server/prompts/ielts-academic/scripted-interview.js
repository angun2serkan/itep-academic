import { systemPrompt, toolSchema, formatFluencyBlock } from './_common.js';

export { systemPrompt, toolSchema };

export function buildUserMessage({ task, question, transcript, fluency }) {
  const partLabel = task.partLabel || task.title || 'IELTS Interview';
  const depthNote =
    task.depth === 'abstract'
      ? 'This is an IELTS Part 3 discussion question — abstract, analytical, and sociological. Expect developed answers with reasoning, hedging, speculation, and comparison. Short or factual replies should be penalized.'
      : 'This is an IELTS Part 1 introductory question — personal, conversational, about the candidate\'s own life. A natural 3–5 sentence reply is appropriate. Do not penalize the candidate for brevity if the answer is complete.';
  return [
    `Task: ${partLabel}`,
    depthNote,
    `Target speaking length: ~${task.speakSeconds}s`,
    '',
    `Examiner's question: ${question}`,
    '',
    "Candidate's response (transcript):",
    (transcript || '').trim() || '(empty)',
    '',
    formatFluencyBlock(fluency),
    '',
    'Evaluate this response by calling the provide_feedback tool.',
  ].join('\n');
}
