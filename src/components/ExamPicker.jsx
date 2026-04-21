import { useEffect, useMemo, useState } from 'react';

export default function ExamPicker({ onSelect }) {
  const [exams, setExams] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch('/exams/index.json')
      .then((r) => r.json())
      .then((data) => setExams(data.exams || []))
      .catch((err) => setError('Failed to load exam list: ' + err.message));
  }, []);

  const totals = useMemo(() => {
    const avail = exams.filter((e) => e.status === 'available');
    return {
      exams: avail.length,
      questions: avail.reduce((s, e) => s + (e.stats?.questions || 0), 0),
      tasks: avail.reduce((s, e) => s + (e.stats?.tasks || 0), 0),
    };
  }, [exams]);

  return (
    <div className="landing">
      <section className="landing-hero">
        <p className="landing-eyebrow">Speaking Practice</p>
        <h1>Practice English speaking like the real tests.</h1>
        <p className="landing-lede">
          Record your responses in the exact format of <strong>IELTS</strong>, <strong>TOEFL iBT</strong>, and <strong>iTEP</strong>.
          Get instant transcripts and rubric-aligned feedback so you know exactly what to work on.
        </p>

        {totals.exams > 0 && (
          <div className="landing-stats">
            <Stat value={totals.exams} label="exams" />
            <Stat value={totals.tasks} label="task formats" />
            <Stat value={totals.questions + '+'} label="curated questions" />
          </div>
        )}
      </section>

      {error && <p className="picker-error">{error}</p>}

      <section className="landing-section">
        <h2>Choose your test</h2>
        <p className="landing-section-lede">Each exam has its own question bank, timing, and rubric.</p>
        <div className="exam-grid">
          {exams.map((exam) => {
            const available = exam.status === 'available';
            return (
              <button
                key={exam.id}
                data-exam={exam.id}
                className={`exam-card ${available ? '' : 'exam-card-disabled'}`}
                disabled={!available}
                onClick={() => available && onSelect(exam.id)}
              >
                <div className="exam-card-header">
                  <span className="exam-card-short">{exam.shortName}</span>
                  {!available && <span className="exam-card-badge">Coming soon</span>}
                </div>
                <h3>{exam.name}</h3>
                <p className="exam-card-tagline">{exam.tagline}</p>
                <p className="exam-card-summary">{exam.summary}</p>

                {exam.stats && (
                  <div className="exam-card-stats">
                    <div className="exam-card-stat">
                      <span className="exam-card-stat-value">{exam.stats.tasks}</span>
                      <span className="exam-card-stat-label">tasks</span>
                    </div>
                    <div className="exam-card-stat">
                      <span className="exam-card-stat-value">{exam.stats.questions}</span>
                      <span className="exam-card-stat-label">questions</span>
                    </div>
                    <div className="exam-card-stat">
                      <span className="exam-card-stat-value">{exam.stats.rubricDims}</span>
                      <span className="exam-card-stat-label">rubric dims</span>
                    </div>
                  </div>
                )}

                <div className="exam-card-meta">
                  <span>⏱ {exam.durationLabel}</span>
                  <span>📊 {exam.rubricLabel}</span>
                </div>

                {Array.isArray(exam.taskTypes) && (
                  <div className="exam-card-chips">
                    {exam.taskTypes.map((t) => (
                      <span key={t} className="exam-card-chip">{t}</span>
                    ))}
                  </div>
                )}

                {available && <span className="exam-card-cta">Start practice →</span>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="landing-section">
        <h2>How it works</h2>
        <ol className="how-steps">
          <li>
            <span className="how-step-num">1</span>
            <h3>Pick a test</h3>
            <p>Each card above simulates the real format — same timing, same question styles, same flow.</p>
          </li>
          <li>
            <span className="how-step-num">2</span>
            <h3>Speak into your mic</h3>
            <p>Follow the timer. Your answers are recorded locally in the browser. No sign-up, no tracking.</p>
          </li>
          <li>
            <span className="how-step-num">3</span>
            <h3>Get rubric feedback</h3>
            <p>Transcripts via Whisper, then a teacher-style review aligned with each exam's official scoring rubric.</p>
          </li>
        </ol>
      </section>

      <section className="landing-section landing-features">
        <div className="feature">
          <h4>Exam-specific rubrics</h4>
          <p>iTEP's 7-dimension CEFR scale, TOEFL's 3-dim delivery model, IELTS half-band 0–9. Same engine, each exam scored on its own terms.</p>
        </div>
        <div className="feature">
          <h4>Real audio conditions</h4>
          <p>Questions are played aloud where the real test does it. Cue cards display like the printed prompt. Part 2 of iTEP is audio-only.</p>
        </div>
        <div className="feature">
          <h4>Download and review</h4>
          <p>Every recording is downloadable. Every transcript and feedback report can be exported as text or Markdown.</p>
        </div>
      </section>

      <footer className="landing-footer">
        Built for speaking practice — your recordings stay in your browser except when sent to the transcription and feedback APIs.
      </footer>
    </div>
  );
}

function Stat({ value, label }) {
  return (
    <div className="landing-stat">
      <span className="landing-stat-value">{value}</span>
      <span className="landing-stat-label">{label}</span>
    </div>
  );
}
