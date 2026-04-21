import FluencyStats from './FluencyStats.jsx';
import TranscriptPanel from './TranscriptPanel.jsx';
import FeedbackPanel from './FeedbackPanel.jsx';
import ListenRepeatFeedbackPanel from './ListenRepeatFeedbackPanel.jsx';

export default function PartResult({
  title,
  data,
  scoreMax = 6,
  examName,
  onRetryTranscription,
  onRetryFeedback,
}) {
  if (!data) return null;
  const {
    url,
    ext,
    transcribing,
    transcription,
    error,
    feedback,
    feedbackLoading,
    feedbackError,
    question,
    task,
  } = data;

  const taskType = task?.type;
  const isListenRepeat = taskType === 'listen-and-repeat';

  const slug = title.toLowerCase().replace(/\s+/g, '-');

  function download(filename, blob) {
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(u);
  }

  function downloadTranscript() {
    if (!transcription?.text) return;
    download(
      `itep-${slug}-transcript-${Date.now()}.txt`,
      new Blob([transcription.text], { type: 'text/plain;charset=utf-8' })
    );
  }

  function downloadFeedback() {
    if (!feedback) return;
    printFeedbackPDF(title, data, { scoreMax, examName });
  }

  const audioFilename = `itep-${slug}-${Date.now()}.${ext || 'webm'}`;

  return (
    <div className="part-result">
      <div className="part-result-header">
        <h3>{title}</h3>
      </div>

      {question && (
        <p className="part-result-question" lang="en" translate="no">
          {question}
        </p>
      )}

      {url && (
        <div className="part-result-audio">
          <audio controls src={url} />
          <a className="btn ghost small" href={url} download={audioFilename}>
            Download Recording
          </a>
        </div>
      )}

      {transcribing && (
        <div className="transcribing-state">
          <span className="spinner" /> Transcribing…
        </div>
      )}

      {error && (
        <div className="transcription-error">
          <span>Error: {error}</span>
          <button className="btn ghost small" onClick={onRetryTranscription}>
            Retry
          </button>
        </div>
      )}

      {transcription && !transcribing && (
        <>
          <FluencyStats fluency={transcription.fluency} />
          <TranscriptPanel
            text={transcription.text}
            onDownload={downloadTranscript}
          />

          {feedbackLoading && (
            <div className="transcribing-state">
              <span className="spinner" /> Generating feedback…
            </div>
          )}

          {feedbackError && (
            <div className="transcription-error">
              <span>Feedback error: {feedbackError}</span>
              <button className="btn ghost small" onClick={onRetryFeedback}>
                Retry
              </button>
            </div>
          )}

          {feedback && !feedbackLoading && (
            isListenRepeat ? (
              <ListenRepeatFeedbackPanel
                feedback={feedback}
                target={question}
                transcript={transcription?.text}
                scoreMax={scoreMax}
                examName={examName}
                onDownload={downloadFeedback}
              />
            ) : (
              <FeedbackPanel
                feedback={feedback}
                scoreMax={scoreMax}
                examName={examName}
                onDownload={downloadFeedback}
              />
            )
          )}
        </>
      )}
    </div>
  );
}

function printFeedbackPDF(title, data, opts) {
  const html = renderFeedbackHTML(title, data, opts);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  Object.assign(iframe.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '0',
    height: '0',
    border: '0',
    visibility: 'hidden',
  });
  iframe.srcdoc = html;
  iframe.onload = () => {
    const w = iframe.contentWindow;
    if (!w) return;
    const cleanup = () => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };
    w.onafterprint = cleanup;
    try {
      w.focus();
      w.print();
    } catch {
      cleanup();
    }
    setTimeout(cleanup, 60000);
  };
  document.body.appendChild(iframe);
}

function renderFeedbackHTML(title, data, { scoreMax = 6, examName } = {}) {
  const { transcription, feedback, question, task } = data;
  const isListenRepeat = task?.type === 'listen-and-repeat';
  const max = isListenRepeat ? 5 : scoreMax;
  const score = isListenRepeat ? feedback.accuracyScore : feedback.overallScore;
  const cefr = !isListenRepeat && feedback.cefrLevel ? feedback.cefrLevel : '';
  const date = new Date().toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  });

  const body = isListenRepeat
    ? renderListenRepeatBody(feedback, question, transcription)
    : renderStandardBody(feedback, transcription, max);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(title)} — Feedback</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #0f172a; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif;
    font-size: 10.5pt;
    line-height: 1.55;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet { max-width: 760px; margin: 0 auto; padding: 4mm 0; }
  .head {
    display: flex; justify-content: space-between; align-items: flex-start;
    gap: 24px; padding-bottom: 16px; border-bottom: 1px solid #e5e7eb; margin-bottom: 24px;
  }
  .head .eyebrow {
    font-size: 8.5pt; letter-spacing: 0.14em; text-transform: uppercase;
    color: #94a3b8; margin-bottom: 6px;
  }
  .head h1 {
    margin: 0; font-size: 20pt; font-weight: 600; letter-spacing: -0.01em; color: #0f172a;
  }
  .exam-tag {
    display: inline-block; margin-top: 8px; padding: 2px 9px;
    font-size: 8.5pt; font-weight: 600; letter-spacing: 0.06em;
    color: #0369a1; background: #e0f2fe; border-radius: 4px; text-transform: uppercase;
  }
  .score { text-align: right; min-width: 120px; }
  .score .n { display: block; font-size: 30pt; font-weight: 600; line-height: 1; color: #0f172a; }
  .score .d { font-size: 8.5pt; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; }
  .score .cefr {
    display: inline-block; margin-top: 8px; padding: 2px 10px;
    font-size: 9pt; font-weight: 600; color: #fff; background: #0ea5e9; border-radius: 4px;
  }
  section { margin-bottom: 20px; break-inside: avoid; page-break-inside: avoid; }
  section h2 {
    margin: 0 0 10px; font-size: 9.5pt; font-weight: 600;
    color: #0ea5e9; text-transform: uppercase; letter-spacing: 0.1em;
  }
  section p { margin: 0 0 6px; }
  section p:last-child { margin-bottom: 0; }
  ul, ol { margin: 0; padding-left: 20px; }
  li { margin-bottom: 4px; }
  .rubric { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .rubric .item {
    border: 1px solid #e5e7eb; border-radius: 6px; padding: 10px 12px;
    break-inside: avoid; page-break-inside: avoid;
  }
  .rubric .head-row {
    display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 4px;
    padding: 0; border: 0;
  }
  .rubric .label { font-weight: 600; color: #0f172a; font-size: 10pt; }
  .rubric .sc { font-size: 9.5pt; font-weight: 600; color: #475569; }
  .rubric .comment { margin: 0; font-size: 9.5pt; color: #334155; }
  .corrections { list-style: decimal; padding-left: 20px; }
  .corrections li { margin-bottom: 10px; }
  .corrections .ba { display: block; margin-bottom: 3px; font-size: 10pt; }
  .corrections .tag {
    display: inline-block; padding: 1px 7px; border-radius: 3px;
    font-size: 8pt; font-weight: 600; margin-right: 6px; text-transform: uppercase; letter-spacing: 0.06em;
  }
  .corrections .tag.before { background: #fef2f2; color: #991b1b; }
  .corrections .tag.after { background: #f0fdf4; color: #166534; }
  .corrections .reason {
    display: block; margin-top: 3px; font-size: 9.5pt; color: #64748b; font-style: italic;
  }
  .quote {
    padding: 10px 14px; background: #f8fafc; border-left: 3px solid #0ea5e9;
    color: #334155; margin: 0;
  }
  .diff-row { margin-bottom: 8px; }
  .diff-label {
    display: inline-block; font-size: 8pt; font-weight: 600; padding: 2px 8px;
    border-radius: 4px; margin-right: 8px; text-transform: uppercase; letter-spacing: 0.06em;
  }
  .diff-missed { background: #fef2f2; color: #991b1b; }
  .diff-added  { background: #f0fdf4; color: #166534; }
  .diff-sub    { background: #eff6ff; color: #1d4ed8; }
  .diff-word {
    display: inline-block; padding: 1px 8px; margin: 0 4px 4px 0;
    background: #f1f5f9; border-radius: 3px; font-size: 9.5pt;
  }
  .diff-subs { list-style: none; padding: 0; margin: 4px 0 0; }
  .diff-subs li { margin-bottom: 3px; font-size: 10pt; }
  .diff-subs .arrow { margin: 0 6px; color: #94a3b8; }
  .diff-perfect { color: #166534; font-weight: 500; }
  footer {
    margin-top: 28px; padding-top: 12px; border-top: 1px solid #e5e7eb;
    font-size: 8.5pt; color: #94a3b8; display: flex; justify-content: space-between;
  }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head">
      <div>
        <div class="eyebrow">Feedback Report</div>
        <h1>${esc(title)}</h1>
        ${examName ? `<span class="exam-tag">${esc(examName)}</span>` : ''}
      </div>
      <div class="score">
        <span class="n">${esc(formatScore(score))}</span>
        <span class="d">/ ${esc(max)}</span>
        ${cefr ? `<div><span class="cefr">${esc(cefr)}</span></div>` : ''}
      </div>
    </div>
    ${body}
    <footer>
      <span>iTEP Academic Speaking</span>
      <span>${esc(date)}</span>
    </footer>
  </div>
</body>
</html>`;
}

function renderStandardBody(feedback, transcription, max) {
  const parts = [];
  const rubric = feedback.rubric || {};
  if (Object.keys(rubric).length) {
    parts.push(`<section>
      <h2>Rubric</h2>
      <div class="rubric">
        ${Object.entries(rubric).map(([key, item]) => `
          <div class="item">
            <div class="head-row">
              <span class="label">${esc(humanize(key))}</span>
              <span class="sc">${esc(formatScore(item.score))} / ${esc(max)}</span>
            </div>
            <p class="comment">${esc(item.comment)}</p>
          </div>
        `).join('')}
      </div>
    </section>`);
  }
  if (feedback.fluency) {
    parts.push(`<section><h2>Fluency</h2><p>${esc(feedback.fluency)}</p></section>`);
  }
  if (Array.isArray(feedback.strengths) && feedback.strengths.length) {
    parts.push(`<section><h2>Strengths</h2><ul>${
      feedback.strengths.map((s) => `<li>${esc(s)}</li>`).join('')
    }</ul></section>`);
  }
  if (Array.isArray(feedback.improvements) && feedback.improvements.length) {
    parts.push(`<section><h2>Improvements</h2><ul>${
      feedback.improvements.map((s) => `<li>${esc(s)}</li>`).join('')
    }</ul></section>`);
  }
  if (Array.isArray(feedback.corrections) && feedback.corrections.length) {
    parts.push(`<section><h2>Corrections</h2><ol class="corrections">${
      feedback.corrections.map((c) => `
        <li>
          <span class="ba"><span class="tag before">before</span>${esc(c.before)}</span>
          <span class="ba"><span class="tag after">after</span>${esc(c.after)}</span>
          <span class="reason">${esc(c.reason)}</span>
        </li>
      `).join('')
    }</ol></section>`);
  }
  if (feedback.sampleAnswer) {
    parts.push(`<section><h2>Sample answer</h2><p class="quote">${esc(feedback.sampleAnswer)}</p></section>`);
  }
  if (transcription?.text) {
    parts.push(`<section><h2>Transcript</h2><p>${esc(transcription.text)}</p></section>`);
  }
  return parts.join('\n');
}

function renderListenRepeatBody(feedback, target, transcription) {
  const parts = [];
  if (target) {
    parts.push(`<section><h2>Target</h2><p class="quote">${esc(target)}</p></section>`);
  }
  if (transcription?.text) {
    parts.push(`<section><h2>You said</h2><p class="quote">${esc(transcription.text)}</p></section>`);
  }
  if (feedback.overallComment) {
    parts.push(`<section><h2>Overall</h2><p>${esc(feedback.overallComment)}</p></section>`);
  }
  const d = feedback.diff || {};
  const hasDiff = (d.missed?.length) || (d.added?.length) || (d.substituted?.length);
  if (hasDiff) {
    const rows = [];
    if (d.missed?.length) {
      rows.push(`<div class="diff-row">
        <span class="diff-label diff-missed">Missed</span>
        ${d.missed.map((w) => `<span class="diff-word">${esc(w)}</span>`).join('')}
      </div>`);
    }
    if (d.added?.length) {
      rows.push(`<div class="diff-row">
        <span class="diff-label diff-added">Added</span>
        ${d.added.map((w) => `<span class="diff-word">${esc(w)}</span>`).join('')}
      </div>`);
    }
    if (d.substituted?.length) {
      rows.push(`<div class="diff-row">
        <span class="diff-label diff-sub">Substituted</span>
        <ul class="diff-subs">${
          d.substituted.map((s) => `<li>${esc(s.target)}<span class="arrow">→</span>${esc(s.said)}</li>`).join('')
        }</ul>
      </div>`);
    }
    parts.push(`<section><h2>Word-level diff</h2>${rows.join('')}</section>`);
  } else if (feedback.diff) {
    parts.push(`<section><p class="diff-perfect">✓ Exact match — no omissions, substitutions, or additions.</p></section>`);
  }
  if (feedback.deliveryNote) {
    parts.push(`<section><h2>Delivery</h2><p>${esc(feedback.deliveryNote)}</p></section>`);
  }
  return parts.join('\n');
}

function humanize(s) {
  return s
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function formatScore(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
