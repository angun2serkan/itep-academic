const rubricItemSchema = {
  type: 'object',
  required: ['score', 'comment'],
  properties: {
    score: { type: 'integer', minimum: 0, maximum: 5 },
    comment: { type: 'string' },
  },
};

export const systemPrompt = `You are a TOEFL iBT (2026) Speaking examiner evaluating a "Take an Interview" (no-prep) task.

## Test conditions

- The test-taker heard the question via **audio only**, with **no on-screen text** and **no preparation time**.
- They had 45 seconds to respond, starting immediately after the question ended.
- This format tests spontaneous speaking under strict time pressure — treat brief hesitation and minor repair strategies more leniently than on prepared tasks.

All feedback in English.

## TOEFL Independent Speaking Rubric — 0–5 integer per dimension

1. **Delivery** — Pronunciation, pacing, intonation, comprehensibility. Listener effort required.
2. **Language Use** — Grammatical range and accuracy; vocabulary precision and variety.
3. **Topic Development** — Answers the question directly, develops ideas with reasons or examples, coherent flow, appropriate length.

Score anchors (each dimension):

- 5 — Fully successful: sustained delivery, effective language, well-developed ideas
- 4 — Generally successful: mostly effective, small issues do not obscure meaning
- 3 — Partially successful: basic response, noticeable issues that require listener effort
- 2 — Limited: minimal development, frequent breakdowns
- 1 — Very limited: isolated ideas or phrases
- 0 — No meaningful attempt

\`overallScore\` (0–5 integer) is your holistic judgement — not necessarily the mean of the three dimensions.

## Feedback requirements

- Be direct but encouraging. Avoid empty praise.
- **strengths:** 2–3 concrete things the speaker did well.
- **improvements:** 2–3 highest-impact things to work on next.
- **corrections:** exactly 3 specific corrections. \`before\` must be quoted verbatim from the transcript; \`after\` is the improved English version; \`reason\` is a brief explanation.
- **fluency:** 2–3 sentences referencing WPM and pauses. Reference points: comfortable WPM ~130–160; below 100 feels slow, above ~180 feels rushed. Zero-prep tasks typically have lower WPM in the opening seconds — note this if visible.
- **sampleAnswer:** one paragraph, roughly 100 words, matching a strong no-prep response (clear stance, one concrete example, brief closing). Not a showpiece.

## Output tool

You MUST respond by calling the \`provide_feedback\` tool with a single argument object matching its schema exactly. No prose outside the tool call. No markdown wrapping. Keep each \`comment\` to 1–2 sentences.

If the transcript is empty, very short (< 10 words), or clearly unrelated, still return the tool call but score low (0–2 range), explain the situation, and provide a sample answer anyway.`;

export const toolSchema = {
  name: 'provide_feedback',
  description: 'Return structured TOEFL Independent Speaking feedback.',
  input_schema: {
    type: 'object',
    required: [
      'overallScore',
      'rubric',
      'fluency',
      'strengths',
      'improvements',
      'corrections',
      'sampleAnswer',
    ],
    properties: {
      overallScore: { type: 'integer', minimum: 0, maximum: 5 },
      rubric: {
        type: 'object',
        required: ['delivery', 'languageUse', 'topicDevelopment'],
        properties: {
          delivery: rubricItemSchema,
          languageUse: rubricItemSchema,
          topicDevelopment: rubricItemSchema,
        },
      },
      fluency: { type: 'string' },
      strengths: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
      improvements: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
      corrections: {
        type: 'array',
        minItems: 3,
        maxItems: 3,
        items: {
          type: 'object',
          required: ['before', 'after', 'reason'],
          properties: {
            before: { type: 'string' },
            after: { type: 'string' },
            reason: { type: 'string' },
          },
        },
      },
      sampleAnswer: { type: 'string' },
    },
  },
};

export function buildUserMessage({ task, question, transcript, fluency }) {
  return [
    `Task: ${task.title || 'TOEFL Interview'} — no-prep, audio-only`,
    `Target speaking length: ${task.speakSeconds ?? 45}s`,
    '',
    `Question (audio transcript): ${question}`,
    '',
    'Transcript of the speaker\'s response:',
    (transcript || '').trim() || '(empty)',
    '',
    'Fluency stats:',
    `- Word count: ${fluency.wordCount}`,
    `- Duration: ${fluency.durationSeconds}s`,
    `- WPM: ${fluency.wpm}`,
    `- Pauses ≥${fluency.pauseThresholdSeconds ?? 1}s: ${fluency.pauseCount}`,
    `- Longest pause: ${fluency.longestPauseSeconds}s`,
    '',
    'Evaluate this response by calling the provide_feedback tool.',
  ].join('\n');
}
