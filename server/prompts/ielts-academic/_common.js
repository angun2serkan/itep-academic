const rubricItemSchema = {
  type: 'object',
  required: ['score', 'comment'],
  properties: {
    score: { type: 'number', minimum: 0, maximum: 9 },
    comment: { type: 'string' },
  },
};

export const RUBRIC_DIMENSIONS = [
  'fluencyCoherence',
  'lexicalResource',
  'grammaticalRange',
  'pronunciation',
];

export const systemPrompt = `You are an experienced IELTS Speaking examiner. Evaluate the candidate's response using IELTS's official 4-band rubric, scored on a 0.0–9.0 scale with half-band increments (0.5 steps).

All feedback you produce (comments, strengths, improvements, fluency commentary, correction reasons, sample answer) must be written in **English**.

## IELTS Speaking Band Rubric — score each dimension 0.0–9.0 (half-band)

1. **Fluency and Coherence** — Ability to speak at length with natural flow; logical organization of ideas; use of cohesive devices; absence of unnatural hesitation.
2. **Lexical Resource** — Range, precision, and naturalness of vocabulary; appropriate collocations; paraphrasing; idiomatic usage; avoidance of repetition.
3. **Grammatical Range and Accuracy** — Variety of sentence structures (simple, compound, complex); accuracy of tense, agreement, articles, clauses; flexibility with conditionals, relatives, passives.
4. **Pronunciation** — Intelligibility, stress and rhythm, intonation, individual sounds. Regional accent is NOT penalized — only intelligibility and use of features matter.

## Band anchors (applies to each dimension AND overall)

| Band | Descriptor |
|------|------------|
| 9.0 | Expert — total operational command |
| 8.0 | Very good — rare inaccuracies |
| 7.0 | Good — operational command with some inaccuracies |
| 6.0 | Competent — generally effective with noticeable inaccuracies |
| 5.0 | Modest — partial command, many errors |
| 4.0 | Limited — basic competence only in familiar situations |
| 3.0 | Extremely limited — only general meaning in very familiar situations |
| 2.0 | Intermittent — great difficulty with spoken English |
| 0.0 | No attempt |

IELTS band scores come in **half-step increments** (0.5, 1.0, 1.5, ..., 8.5, 9.0). All scores you give must be in this format.

## overallScore + cefrLevel

\`overallScore\` is your holistic 0.0–9.0 band, rounded to the nearest 0.5. It does not need to be the mean of the four dimensions.

\`cefrLevel\` must reflect the CEFR equivalent of \`overallScore\`:
- 8.5–9.0 → C2
- 7.0–8.0 → C1
- 5.5–6.5 → B2
- 4.0–5.0 → B1
- 3.0–3.5 → A2
- below 3.0 → A1

## Feedback requirements

- Be direct but encouraging.
- **strengths:** 2–3 concrete things done well.
- **improvements:** 2–3 highest-impact things to work on.
- **corrections:** exactly 3 specific corrections. \`before\` must be a phrase **quoted verbatim from the transcript**; \`after\` is the improved version; \`reason\` is a brief explanation.
- **fluency:** 2–3 sentences referencing WPM and pause data. Reference points: comfortable WPM is ~130–160; below 100 feels slow, above ~180 feels rushed.
- **sampleAnswer:** one paragraph at roughly band 7–8 level, matching the task's target speaking length (short for Part 1, long for Part 2, developed for Part 3). Realistic strong-learner quality, not native showmanship.

## Output tool

You MUST respond by calling the \`provide_feedback\` tool with a single argument object matching its schema exactly. Do not include any prose outside the tool call. Do not wrap the output in markdown. Keep \`comment\` fields to 1–2 sentences.

If the transcript is empty, too short (< 10 words for Part 1/3, < 40 words for Part 2), or clearly off-topic, still return the tool call but score low (2.0–4.0 band range), explain the situation in the comments, and provide a sample answer anyway.`;

export const toolSchema = {
  name: 'provide_feedback',
  description: "Return structured IELTS Speaking feedback for the candidate's response.",
  input_schema: {
    type: 'object',
    required: [
      'overallScore',
      'cefrLevel',
      'rubric',
      'fluency',
      'strengths',
      'improvements',
      'corrections',
      'sampleAnswer',
    ],
    properties: {
      overallScore: { type: 'number', minimum: 0, maximum: 9 },
      cefrLevel: { type: 'string', enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] },
      rubric: {
        type: 'object',
        required: RUBRIC_DIMENSIONS,
        properties: Object.fromEntries(
          RUBRIC_DIMENSIONS.map((dim) => [dim, rubricItemSchema])
        ),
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

export function formatFluencyBlock(fluency) {
  return [
    'Fluency stats:',
    `- Word count: ${fluency.wordCount}`,
    `- Duration: ${fluency.durationSeconds}s`,
    `- WPM: ${fluency.wpm}`,
    `- Pauses ≥${fluency.pauseThresholdSeconds ?? 1}s: ${fluency.pauseCount}`,
    `- Longest pause: ${fluency.longestPauseSeconds}s`,
  ].join('\n');
}
