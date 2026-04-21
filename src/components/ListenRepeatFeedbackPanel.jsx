export default function ListenRepeatFeedbackPanel({ feedback, target, transcript, scoreMax = 5, examName, onDownload }) {
  if (!feedback) return null;
  const { accuracyScore, overallComment, diff, deliveryNote } = feedback;
  const hasDiff =
    diff &&
    ((diff.missed && diff.missed.length > 0) ||
      (diff.added && diff.added.length > 0) ||
      (diff.substituted && diff.substituted.length > 0));

  return (
    <div className="feedback-panel" lang="en" translate="no">
      <div className="feedback-header">
        <h3>
          Accuracy
          {examName && <span className="feedback-exam-badge">{examName}</span>}
        </h3>
        <div className="feedback-score">
          <span className="feedback-score-value">{accuracyScore}</span>
          <span className="feedback-score-label">/ {scoreMax}</span>
        </div>
        {onDownload && (
          <button className="btn ghost small" onClick={onDownload}>
            Download PDF
          </button>
        )}
      </div>

      {target && (
        <div className="feedback-section">
          <h4>Target</h4>
          <p className="sample-answer">{target}</p>
        </div>
      )}

      {transcript && (
        <div className="feedback-section">
          <h4>You said</h4>
          <p className="sample-answer">{transcript}</p>
        </div>
      )}

      {overallComment && (
        <div className="feedback-section">
          <h4>Overall</h4>
          <p>{overallComment}</p>
        </div>
      )}

      {hasDiff && (
        <div className="feedback-section">
          <h4>Word-level diff</h4>
          <div className="diff-lists">
            {diff.missed && diff.missed.length > 0 && (
              <div className="diff-block">
                <span className="diff-label diff-missed">Missed</span>
                <span className="diff-items">
                  {diff.missed.map((w, i) => (
                    <span key={i} className="diff-word">{w}</span>
                  ))}
                </span>
              </div>
            )}
            {diff.added && diff.added.length > 0 && (
              <div className="diff-block">
                <span className="diff-label diff-added">Added</span>
                <span className="diff-items">
                  {diff.added.map((w, i) => (
                    <span key={i} className="diff-word">{w}</span>
                  ))}
                </span>
              </div>
            )}
            {diff.substituted && diff.substituted.length > 0 && (
              <div className="diff-block full-width">
                <span className="diff-label diff-sub">Substituted</span>
                <ul className="diff-subs">
                  {diff.substituted.map((s, i) => (
                    <li key={i}>
                      <span className="diff-target">{s.target}</span>
                      <span className="diff-arrow">→</span>
                      <span className="diff-said">{s.said}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {!hasDiff && diff && (
        <div className="feedback-section">
          <p className="diff-perfect">✓ Exact match — no omissions, substitutions, or additions.</p>
        </div>
      )}

      {deliveryNote && (
        <div className="feedback-section">
          <h4>Delivery</h4>
          <p>{deliveryNote}</p>
        </div>
      )}
    </div>
  );
}
