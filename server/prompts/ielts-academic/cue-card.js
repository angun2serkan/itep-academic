import { systemPrompt, toolSchema, formatFluencyBlock } from './_common.js';

export { systemPrompt, toolSchema };

export function buildUserMessage({ task, question, transcript, fluency }) {
  return [
    `Task: ${task.title || 'IELTS Part 2 — Long Turn'}`,
    'This is IELTS Part 2 (the Cue Card). Test conditions: the candidate received a topic card with 3–4 bullet prompts, had 60 seconds to prepare and take written notes, then produced an uninterrupted monologue. There was no interaction with the examiner during the response.',
    `Target speaking length: ~${task.speakSeconds}s (a 2-minute monologue).`,
    '',
    'Cue card shown to the candidate:',
    question,
    '',
    "Candidate's monologue (transcript):",
    (transcript || '').trim() || '(empty)',
    '',
    formatFluencyBlock(fluency),
    '',
    'Expectations for Part 2 specifically: chronological / narrative organization, storytelling pacing, use of discourse markers to manage the long turn, elaboration on each bullet. Brief responses (under 60 seconds or under 120 words) should be penalized on Fluency/Coherence.',
    '',
    'Evaluate this monologue by calling the provide_feedback tool.',
  ].join('\n');
}
