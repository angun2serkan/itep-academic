export default function FeedbackPanel({ feedback, scoreMax = 6, examName, onDownload }) {
  if (!feedback) return null;
  const {
    overallScore,
    cefrLevel,
    rubric,
    fluency,
    strengths,
    improvements,
    corrections,
    sampleAnswer,
  } = feedback;

  return (
    <div className="feedback-panel" lang="en" translate="no">
      <div className="feedback-header">
        <h3>
          Feedback
          {examName && <span className="feedback-exam-badge">{examName}</span>}
        </h3>
        <div className="feedback-score">
          <span className="feedback-score-value">{formatScore(overallScore)}</span>
          <span className="feedback-score-label">/ {scoreMax}</span>
          {cefrLevel && <span className="feedback-cefr">{cefrLevel}</span>}
        </div>
        {onDownload && (
          <button className="btn ghost small" onClick={onDownload}>
            Download PDF
          </button>
        )}
      </div>

      {rubric && (
        <div className="rubric-grid">
          {Object.entries(rubric).map(([key, item]) => (
            <div key={key} className="rubric-item">
              <div className="rubric-head">
                <span className="rubric-label">{humanize(key)}</span>
                <span className={`rubric-score ${scoreBucket(item.score, scoreMax)}`}>
                  {formatScore(item.score)} / {scoreMax}
                </span>
              </div>
              <p className="rubric-comment">{item.comment}</p>
            </div>
          ))}
        </div>
      )}

      {fluency && (
        <div className="feedback-section">
          <h4>Fluency</h4>
          <p>{fluency}</p>
        </div>
      )}

      {Array.isArray(strengths) && strengths.length > 0 && (
        <div className="feedback-section">
          <h4>Strengths</h4>
          <ul>
            {strengths.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {Array.isArray(improvements) && improvements.length > 0 && (
        <div className="feedback-section">
          <h4>Improvements</h4>
          <ul>
            {improvements.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {Array.isArray(corrections) && corrections.length > 0 && (
        <div className="feedback-section">
          <h4>Corrections</h4>
          <ol className="corrections-list">
            {corrections.map((c, i) => (
              <li key={i}>
                <div className="correction-before">
                  <span className="correction-tag">before</span>
                  <span>{c.before}</span>
                </div>
                <div className="correction-after">
                  <span className="correction-tag">after</span>
                  <span>{c.after}</span>
                </div>
                <div className="correction-reason">{c.reason}</div>
              </li>
            ))}
          </ol>
        </div>
      )}

      {sampleAnswer && (
        <div className="feedback-section">
          <h4>Sample answer</h4>
          <p className="sample-answer">{sampleAnswer}</p>
        </div>
      )}
    </div>
  );
}

function formatScore(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function scoreBucket(score, max) {
  if (typeof score !== 'number') return 'rubric-score-mid';
  const ratio = score / max;
  if (ratio >= 0.85) return 'rubric-score-high';
  if (ratio >= 0.65) return 'rubric-score-good';
  if (ratio >= 0.4) return 'rubric-score-mid';
  return 'rubric-score-low';
}

function humanize(s) {
  return s
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}
