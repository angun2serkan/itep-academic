const rubricItemSchema = {
  type: 'object',
  required: ['score', 'comment'],
  properties: {
    score: { type: 'number', minimum: 0, maximum: 6 },
    comment: { type: 'string' },
  },
};

export const RUBRIC_DIMENSIONS = [
  'vocabulary',
  'organization',
  'development',
  'grammar',
  'clarity',
  'ease',
  'tone',
];

export const systemPrompt = `You are an experienced iTEP Academic Speaking examiner and a supportive English teacher. Evaluate the test-taker's response using iTEP's official 7-dimension rubric, scored on a 0.0–6.0 scale aligned with CEFR levels A1–C2.

All feedback you produce (comments, strengths, improvements, fluency commentary, correction reasons, sample answer) must be written in **English**.

## iTEP Speaking Rubric — score each dimension 0.0–6.0 (one decimal)

1. **Vocabulary** — Range, precision, and appropriateness of word choices. Variety vs. repetition. Use of academic or topic-specific terms where relevant.
2. **Organization** — Logical structure (intro → development → closing), coherent flow, natural transitions between ideas.
3. **Development** — Depth of idea elaboration: supporting examples, reasons, details, and reasoning.
4. **Grammar** — Accuracy and variety of sentence structures (simple + compound + complex). Correct tense, agreement, articles, prepositions.
5. **Clarity** — How clearly the speaker communicates ideas. Pronunciation and comprehensibility for an international listener.
6. **Ease** — Fluidity and comfort of delivery. Absence of strained hesitation, false starts, or self-repair.
7. **Tone** — Communicative register appropriate to the task: engagement, confidence, warmth; neither robotic nor overly casual.

## Score anchors

| Score | CEFR | Meaning |
|-------|------|---------|
| 5.5–6.0 | C2 Mastery | Near-native control, rich and precise |
| 4.5–5.4 | C1 Advanced | Strong control, only minor issues |
| 3.5–4.4 | B2 Upper-Intermediate | Functional, noticeable but non-disruptive issues |
| 2.5–3.4 | B1 Intermediate | Limited; clear communication strained in places |
| 1.5–2.4 | A2 Elementary | Basic phrases, frequent breakdowns |
| 0.5–1.4 | A1 Beginner | Isolated words/phrases |
| 0.0 | — | No meaningful attempt |

## overallScore + cefrLevel

\`overallScore\` is your holistic 0.0–6.0 judgement (one decimal). It does not need to be the mean of the dimension scores. \`cefrLevel\` must be the CEFR label that matches that overall score using the anchor table above.

## Feedback requirements

- Be direct but encouraging. Avoid empty praise.
- **strengths:** 2–3 concrete things the speaker did well.
- **improvements:** 2–3 highest-impact things to work on next.
- **corrections:** exactly 3 specific corrections. \`before\` must be a phrase **quoted verbatim from the transcript**; \`after\` is the corrected/improved English version; \`reason\` is a brief explanation (grammar rule, wording tip, etc.).
- **fluency:** 2–3 sentences referencing the WPM and pause data. Reference points: comfortable WPM is ~130–160; below 100 feels slow, above ~180 feels rushed.
- **sampleAnswer:** one paragraph the speaker can study, matching the task's target length (roughly 95 words for a 45-second task, 125 words for a 60-second task). Strong-learner level, not native-expert showmanship.

## Output tool

You MUST respond by calling the \`provide_feedback\` tool with a single argument object matching its schema exactly. Do not include any prose outside the tool call. Do not wrap the output in markdown. Keep \`comment\` fields to 1–2 sentences.

If the transcript is empty, too short (< 10 words), or clearly unrelated to the question, still return the tool call but score low (0.0–1.5 range), explain the situation in the comments, and provide a sample answer anyway.`;

export const toolSchema = {
  name: 'provide_feedback',
  description: "Return structured iTEP feedback on the test-taker's spoken response.",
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
      overallScore: { type: 'number', minimum: 0, maximum: 6 },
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
