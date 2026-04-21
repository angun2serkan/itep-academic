import { useEffect, useRef, useState } from 'react';
import TimerRing from '../TimerRing.jsx';
import { beep } from '../beep.js';
import { transcribeAudio, requestFeedback, playTTS, usage } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import PartResult from './PartResult.jsx';

const PHASE_LABELS = {
  read: 'Reading',
  listen: 'Listen',
  prep: 'Prep',
  speak: 'Speaking',
  transition: 'Transition',
};

const HIDES_QUESTION_TEXT = new Set([
  'listen-prep-speak',
  'listen-and-repeat',
  'no-prep-interview',
]);

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function serializeQuestion(q) {
  if (typeof q === 'string') return q;
  if (q && typeof q === 'object' && q.topic && Array.isArray(q.bullets)) {
    return `${q.topic}\n\nYou should say:\n${q.bullets.map((b) => `• ${b}`).join('\n')}`;
  }
  return String(q ?? '');
}

function prepareTasks(exam) {
  const pools = {};
  for (const [name, items] of Object.entries(exam.questionPools || {})) {
    pools[name] = shuffle(items);
  }
  const consumed = {};
  return (exam.tasks || []).map((task) => {
    let raw;
    if (task.poolRef && pools[task.poolRef]?.length) {
      const pool = pools[task.poolRef];
      const idx = (consumed[task.poolRef] || 0) % pool.length;
      consumed[task.poolRef] = (consumed[task.poolRef] || 0) + 1;
      raw = pool[idx];
    } else if (task.questionPool && task.questionPool.length > 0) {
      raw = task.questionPool[Math.floor(Math.random() * task.questionPool.length)];
    } else {
      raw = task.question || '';
    }
    return { ...task, question: serializeQuestion(raw) };
  });
}

export default function ExamRunner({ examId, onBack, onNavigate, onOpenAuth }) {
  const { user, setCredits, refresh } = useAuth();
  const [exam, setExam] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [startGate, setStartGate] = useState(null);

  const [running, setRunning] = useState(false);
  const [currentTaskIndex, setCurrentTaskIndex] = useState(null);
  const [phase, setPhase] = useState(null);
  const [question, setQuestion] = useState(null);
  const [remaining, setRemaining] = useState(0);
  const [total, setTotal] = useState(0);
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState(
    'Press Start to begin. Questions will be drawn at random.'
  );
  const [taskResults, setTaskResults] = useState({});
  const [activeRecordingIdx, setActiveRecordingIdx] = useState(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [preparedTasks, setPreparedTasks] = useState([]);
  const ttsAbortRef = useRef(null);

  const runTokenRef = useRef(0);
  const tickRef = useRef(null);
  const notesRef = useRef(null);
  const streamRef = useRef(null);
  const activeRecorderRef = useRef(null);
  const taskResultsRef = useRef(taskResults);
  taskResultsRef.current = taskResults;

  useEffect(() => {
    let cancelled = false;
    fetch(`/exams/${examId}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (!cancelled) setExam(data);
      })
      .catch((err) => {
        if (!cancelled) setLoadError('Failed to load exam: ' + err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [examId]);

  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      if (tickRef.current) clearInterval(tickRef.current);
      stopActiveRecorder();
      closeMic();
      abortTTS();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function abortTTS() {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
  }

  function pickMimeType() {
    if (typeof MediaRecorder === 'undefined') return { type: '', ext: 'webm' };
    const candidates = [
      { type: 'audio/webm;codecs=opus', ext: 'webm' },
      { type: 'audio/webm', ext: 'webm' },
      { type: 'audio/mp4', ext: 'm4a' },
      { type: 'audio/ogg;codecs=opus', ext: 'ogg' },
    ];
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.type)) return c;
    }
    return { type: '', ext: 'webm' };
  }

  async function initMic() {
    if (streamRef.current) return { ok: true };
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      return { ok: false, reason: 'This browser does not support microphone recording.' };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: 'Microphone permission denied: ' + err.message };
    }
  }

  function closeMic() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  function startTaskRecording(taskIndex, task, questionText) {
    const stream = streamRef.current;
    if (!stream) return null;
    const picked = pickMimeType();
    const recorder = picked.type
      ? new MediaRecorder(stream, { mimeType: picked.type })
      : new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: picked.type || 'audio/webm' });
      const url = URL.createObjectURL(blob);
      setTaskResults((prev) => ({
        ...prev,
        [taskIndex]: {
          ...(prev[taskIndex] || {}),
          task,
          question: questionText,
          blob,
          url,
          ext: picked.ext,
          transcribing: true,
          transcription: null,
          error: null,
          feedback: null,
          feedbackLoading: false,
          feedbackError: null,
        },
      }));
      runTranscriptionFor(taskIndex, blob, picked.ext);
    };
    recorder.start(1000);
    activeRecorderRef.current = recorder;
    setActiveRecordingIdx(taskIndex);
    return recorder;
  }

  function stopActiveRecorder() {
    const rec = activeRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {}
    }
    activeRecorderRef.current = null;
    setActiveRecordingIdx(null);
  }

  async function runTranscriptionFor(taskIndex, blob, ext) {
    if (!blob || blob.size === 0) {
      setTaskResults((prev) => ({
        ...prev,
        [taskIndex]: { ...prev[taskIndex], transcribing: false, error: 'Recording is empty' },
      }));
      return;
    }
    try {
      const result = await transcribeAudio(blob, `recording.${ext || 'webm'}`);
      setTaskResults((prev) => ({
        ...prev,
        [taskIndex]: {
          ...prev[taskIndex],
          transcription: result,
          transcribing: false,
          feedbackLoading: true,
          feedbackError: null,
          feedback: null,
        },
      }));
      runFeedbackFor(taskIndex, result);
    } catch (err) {
      setTaskResults((prev) => ({
        ...prev,
        [taskIndex]: {
          ...prev[taskIndex],
          error: err.message || 'Transcription failed',
          transcribing: false,
        },
      }));
    }
  }

  async function runFeedbackFor(taskIndex, transcription) {
    const slot = taskResultsRef.current[taskIndex];
    const task = slot?.task;
    const questionText = slot?.question;
    if (!task || !questionText || !transcription?.text) {
      setTaskResults((prev) => ({
        ...prev,
        [taskIndex]: {
          ...prev[taskIndex],
          feedbackLoading: false,
          feedbackError: 'Missing task context for feedback',
        },
      }));
      return;
    }
    try {
      const result = await requestFeedback({
        examId,
        taskType: task.type,
        task,
        question: questionText,
        transcript: transcription.text,
        fluency: transcription.fluency,
      });
      setTaskResults((prev) => ({
        ...prev,
        [taskIndex]: { ...prev[taskIndex], feedback: result, feedbackLoading: false },
      }));
    } catch (err) {
      setTaskResults((prev) => ({
        ...prev,
        [taskIndex]: {
          ...prev[taskIndex],
          feedbackError: err.message || 'Feedback generation failed',
          feedbackLoading: false,
        },
      }));
    }
  }

  function retryTranscription(taskIndex) {
    const slot = taskResultsRef.current[taskIndex];
    if (!slot?.blob) return;
    setTaskResults((prev) => ({
      ...prev,
      [taskIndex]: {
        ...prev[taskIndex],
        transcribing: true,
        error: null,
        feedback: null,
        feedbackError: null,
        feedbackLoading: false,
      },
    }));
    runTranscriptionFor(taskIndex, slot.blob, slot.ext);
  }

  function retryFeedback(taskIndex) {
    const slot = taskResultsRef.current[taskIndex];
    if (!slot?.transcription) return;
    setTaskResults((prev) => ({
      ...prev,
      [taskIndex]: { ...prev[taskIndex], feedbackLoading: true, feedbackError: null },
    }));
    runFeedbackFor(taskIndex, slot.transcription);
  }

  function sleep(ms, token) {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(), ms);
      const check = setInterval(() => {
        if (runTokenRef.current !== token) {
          clearTimeout(t);
          clearInterval(check);
          resolve();
        }
      }, 100);
    });
  }

  function runCountdown(seconds, token) {
    return new Promise((resolve) => {
      let left = seconds;
      setTotal(seconds);
      setRemaining(left);

      if (tickRef.current) clearInterval(tickRef.current);
      tickRef.current = setInterval(() => {
        if (runTokenRef.current !== token) {
          clearInterval(tickRef.current);
          tickRef.current = null;
          resolve();
          return;
        }
        left -= 1;
        setRemaining(left);
        if (left > 0 && left <= 3) beep(880, 120);
        if (left <= 0) {
          clearInterval(tickRef.current);
          tickRef.current = null;
          beep(520, 400);
          resolve();
        }
      }, 1000);
    });
  }

  async function runPrepAndSpeak(taskIndex, task, token) {
    const questionText = task.question || '';
    beep(660, 200);
    setCurrentTaskIndex(taskIndex);
    setQuestion(questionText);
    setNotes('');

    if (task.readSeconds && task.readSeconds > 0) {
      setPhase('read');
      await runCountdown(task.readSeconds, token);
      if (runTokenRef.current !== token) return;
    }

    if (task.prepSeconds && task.prepSeconds > 0) {
      setPhase('prep');
      if (notesRef.current) notesRef.current.focus();
      await runCountdown(task.prepSeconds, token);
      if (runTokenRef.current !== token) return;
    }

    setPhase('speak');
    startTaskRecording(taskIndex, task, questionText);
    await runCountdown(task.speakSeconds, token);
    stopActiveRecorder();
  }

  async function runListenPrepSpeak(taskIndex, task, token) {
    const questionText = task.question || '';
    beep(660, 200);
    setCurrentTaskIndex(taskIndex);
    setQuestion(questionText);
    setShowTranscript(false);
    setNotes('');

    setPhase('listen');
    setRemaining(0);
    setTotal(0);
    try {
      const ac = new AbortController();
      ttsAbortRef.current = ac;
      await playTTS(questionText, {}, { signal: ac.signal });
    } catch (err) {
      console.warn('[listen-prep-speak] TTS failed:', err);
    } finally {
      ttsAbortRef.current = null;
    }
    if (runTokenRef.current !== token) return;

    if (task.prepSeconds && task.prepSeconds > 0) {
      setPhase('prep');
      if (notesRef.current) notesRef.current.focus();
      await runCountdown(task.prepSeconds, token);
      if (runTokenRef.current !== token) return;
    }

    setPhase('speak');
    startTaskRecording(taskIndex, task, questionText);
    await runCountdown(task.speakSeconds, token);
    stopActiveRecorder();
  }

  async function runListenAndRepeat(taskIndex, task, token) {
    const questionText = task.question || '';
    beep(660, 200);
    setCurrentTaskIndex(taskIndex);
    setQuestion(questionText);
    setShowTranscript(false);

    setPhase('listen');
    setRemaining(0);
    setTotal(0);
    try {
      const ac = new AbortController();
      ttsAbortRef.current = ac;
      await playTTS(questionText, {}, { signal: ac.signal });
    } catch (err) {
      console.warn('[listen-and-repeat] TTS failed:', err);
    } finally {
      ttsAbortRef.current = null;
    }
    if (runTokenRef.current !== token) return;

    if (task.preRecordDelayMs) await sleep(task.preRecordDelayMs, token);
    if (runTokenRef.current !== token) return;

    setPhase('speak');
    startTaskRecording(taskIndex, task, questionText);
    await runCountdown(task.speakSeconds || 10, token);
    stopActiveRecorder();
  }

  async function runNoPrepInterview(taskIndex, task, token) {
    const questionText = task.question || '';
    beep(660, 200);
    setCurrentTaskIndex(taskIndex);
    setQuestion(questionText);
    setShowTranscript(false);
    setNotes('');

    setPhase('listen');
    setRemaining(0);
    setTotal(0);
    try {
      const ac = new AbortController();
      ttsAbortRef.current = ac;
      await playTTS(questionText, {}, { signal: ac.signal });
    } catch (err) {
      console.warn('[no-prep-interview] TTS failed:', err);
    } finally {
      ttsAbortRef.current = null;
    }
    if (runTokenRef.current !== token) return;

    setPhase('speak');
    startTaskRecording(taskIndex, task, questionText);
    await runCountdown(task.speakSeconds || 45, token);
    stopActiveRecorder();
  }

  async function runScriptedInterview(taskIndex, task, token) {
    const questionText = task.question || '';
    beep(660, 200);
    setCurrentTaskIndex(taskIndex);
    setQuestion(questionText);

    setPhase('listen');
    setRemaining(0);
    setTotal(0);
    try {
      const ac = new AbortController();
      ttsAbortRef.current = ac;
      await playTTS(questionText, {}, { signal: ac.signal });
    } catch (err) {
      console.warn('[scripted-interview] TTS failed:', err);
    } finally {
      ttsAbortRef.current = null;
    }
    if (runTokenRef.current !== token) return;

    if (task.prepSeconds && task.prepSeconds > 0) {
      setPhase('prep');
      await runCountdown(task.prepSeconds, token);
      if (runTokenRef.current !== token) return;
    }

    setPhase('speak');
    startTaskRecording(taskIndex, task, questionText);
    await runCountdown(task.speakSeconds || 30, token);
    stopActiveRecorder();
  }

  async function runCueCard(taskIndex, task, token) {
    const questionText = task.question || '';
    beep(660, 200);
    setCurrentTaskIndex(taskIndex);
    setQuestion(questionText);
    setNotes('');

    setPhase('prep');
    if (notesRef.current) notesRef.current.focus();
    await runCountdown(task.prepSeconds || 60, token);
    if (runTokenRef.current !== token) return;

    setPhase('speak');
    startTaskRecording(taskIndex, task, questionText);
    await runCountdown(task.speakSeconds || 120, token);
    stopActiveRecorder();
  }

  async function runTask(taskIndex, task, token) {
    if (runTokenRef.current !== token) return;
    switch (task.type) {
      case 'prep-and-speak':
        await runPrepAndSpeak(taskIndex, task, token);
        break;
      case 'listen-prep-speak':
        await runListenPrepSpeak(taskIndex, task, token);
        break;
      case 'listen-and-repeat':
        await runListenAndRepeat(taskIndex, task, token);
        break;
      case 'no-prep-interview':
        await runNoPrepInterview(taskIndex, task, token);
        break;
      case 'scripted-interview':
        await runScriptedInterview(taskIndex, task, token);
        break;
      case 'cue-card':
        await runCueCard(taskIndex, task, token);
        break;
      default:
        console.warn(`[ExamRunner] Unsupported task type: ${task.type}`);
    }
  }

  function resetResults() {
    setTaskResults((prev) => {
      Object.values(prev).forEach((r) => {
        if (r?.url) URL.revokeObjectURL(r.url);
      });
      return {};
    });
  }

  async function handleStart() {
    if (!exam) return;
    setStartGate(null);

    try {
      const res = await usage.startExam(examId);
      if (res?.mode === 'user' && typeof res.credits === 'number') {
        setCredits(res.credits);
      }
    } catch (err) {
      setStartGate({
        code: err.code || 'error',
        message: err.message || 'Unable to start exam',
      });
      return;
    }

    resetResults();

    const prepared = prepareTasks(exam);
    setPreparedTasks(prepared);

    const micResult = await initMic();

    runTokenRef.current += 1;
    const token = runTokenRef.current;
    setRunning(true);
    setMessage(micResult.ok ? '' : micResult.reason);

    for (let i = 0; i < prepared.length; i++) {
      if (runTokenRef.current !== token) return;

      if (i > 0) {
        setCurrentTaskIndex(null);
        setPhase(null);
        setQuestion(`${prepared[i].title} starting… Get ready.`);
        setRemaining(0);
        setTotal(0);
        await sleep(2000, token);
        if (runTokenRef.current !== token) return;
      }

      await runTask(i, prepared[i], token);
      if (runTokenRef.current !== token) return;
    }

    finishRun('Exam complete! Press Start to try again.');
  }

  function handleStop() {
    runTokenRef.current += 1;
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
    abortTTS();
    finishRun('Exam stopped.');
  }

  function finishRun(msg) {
    stopActiveRecorder();
    closeMic();
    abortTTS();
    setRunning(false);
    setCurrentTaskIndex(null);
    setPhase(null);
    setQuestion(null);
    setRemaining(0);
    setTotal(0);
    setMessage(msg);
  }

  if (loadError) {
    return (
      <div className="runner">
        <div className="runner-error">
          <p>{loadError}</p>
          <button className="btn ghost" onClick={onBack}>
            ← Back to exams
          </button>
        </div>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="runner">
        <div className="runner-loading">
          <span className="spinner" /> Loading exam…
        </div>
      </div>
    );
  }

  const currentTask =
    currentTaskIndex != null
      ? preparedTasks[currentTaskIndex] || exam.tasks[currentTaskIndex]
      : null;
  const currentTaskTitle = currentTask?.title || 'Ready';
  const hideQuestionText =
    running &&
    currentTask &&
    HIDES_QUESTION_TEXT.has(currentTask.type) &&
    !showTranscript;
  const hasResults = Object.keys(taskResults).length > 0;
  const resultEntries = Object.entries(taskResults).sort(
    ([a], [b]) => Number(a) - Number(b)
  );
  const scoreMax = exam.scoreScale?.max ?? 6;

  return (
    <div className="runner" data-exam={exam.id}>
      <header className="app-header">
        <div className="header-left">
          <button
            className="btn ghost small"
            onClick={onBack}
            disabled={running}
            title="Back to exam picker"
          >
            ← Exams
          </button>
          <div className="runner-title">
            <span className="runner-short-name">{exam.shortName}</span>
            <h1>{exam.name}</h1>
          </div>
        </div>
      </header>

      <main className="app-main">
        <section className="question-panel">
          <div className="status-bar">
            <span className="part-label">{currentTaskTitle}</span>
            <span className="status-right">
              {activeRecordingIdx != null && (
                <span className="rec-indicator" title="Recording">
                  <span className="rec-dot" /> REC
                </span>
              )}
              <span className={`phase-label ${phase ?? ''}`}>
                {phase ? PHASE_LABELS[phase] : ''}
              </span>
            </span>
          </div>

          <div className="question-box">
            {hideQuestionText ? (
              <p className="placeholder">🎧 Audio only — listen and take notes.</p>
            ) : question ? (
              <p lang="en" translate="no">{question}</p>
            ) : (
              <p className="placeholder">{message}</p>
            )}
          </div>

          {running && currentTask && HIDES_QUESTION_TEXT.has(currentTask.type) && (
            <button
              className="btn ghost small transcript-toggle"
              onClick={() => setShowTranscript((v) => !v)}
            >
              {showTranscript ? 'Hide text (practice mode)' : 'Show text'}
            </button>
          )}

          <div className="timer-wrap">
            {phase === 'listen' ? (
              <div className="listen-indicator">
                <span className="spinner" />
                <span>Playing question…</span>
              </div>
            ) : (
              <TimerRing remaining={remaining} total={total} phase={phase} />
            )}
          </div>

          {startGate && (
            <StartGate
              gate={startGate}
              user={user}
              onDismiss={() => setStartGate(null)}
              onOpenAuth={onOpenAuth}
              onNavigate={onNavigate}
              onRefresh={refresh}
            />
          )}

          <div className="controls">
            <button
              className="btn primary"
              onClick={handleStart}
              disabled={running}
            >
              Start
            </button>
            <button className="btn secondary" onClick={handleStop} disabled={!running}>
              Stop
            </button>
          </div>

          {hasResults && !running && (
            <div className="results-stack">
              {resultEntries.map(([idx, data]) => (
                <PartResult
                  key={idx}
                  title={data.task?.title || `Task ${Number(idx) + 1}`}
                  data={data}
                  scoreMax={scoreMax}
                  examName={exam.shortName || exam.name}
                  onRetryTranscription={() => retryTranscription(Number(idx))}
                  onRetryFeedback={() => retryFeedback(Number(idx))}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="notes-panel">
          <h2>Notes</h2>
          <p className="hint">
            Take notes during prep time. Notes reset for each question.
          </p>
          <textarea
            ref={notesRef}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opening sentence, examples, key words..."
          />
          <button className="btn ghost" onClick={() => setNotes('')}>
            Clear notes
          </button>
        </aside>
      </main>

      {exam.footerHint && <footer className="app-footer">{exam.footerHint}</footer>}
    </div>
  );
}

function StartGate({ gate, user, onDismiss, onOpenAuth, onNavigate, onRefresh }) {
  const { code, message } = gate;
  let title = 'Cannot start exam';
  let body = message;
  const actions = [];

  if (code === 'anon_limit_reached') {
    title = 'Free trial used';
    body = 'This IP has used its free session. Sign up to unlock 2 more free sessions — then pick a credit pack if you want to keep going.';
    actions.push({ label: 'Sign up', kind: 'primary', onClick: () => onOpenAuth('signup') });
    actions.push({ label: 'Log in', kind: 'ghost', onClick: () => onOpenAuth('login') });
  } else if (code === 'no_credits') {
    title = 'You\'re out of credits';
    body = 'Pick a credit pack to keep practicing. One credit = one full practice session.';
    actions.push({ label: 'Buy credits', kind: 'primary', onClick: () => onNavigate?.('pricing') });
  } else if (code === 'email_not_verified') {
    title = 'Verify your email first';
    body = 'Check your inbox for the verification link. Once you click it, your 2 free sessions are unlocked.';
    actions.push({ label: 'Refresh', kind: 'ghost', onClick: () => { onRefresh?.(); onDismiss(); } });
  } else if (code === 'Auth required' || gate.status === 401) {
    title = 'Log in to continue';
    body = 'Your session expired. Log in again to continue.';
    actions.push({ label: 'Log in', kind: 'primary', onClick: () => onOpenAuth('login') });
  }

  return (
    <div className="start-gate">
      <div className="start-gate-body">
        <h4>{title}</h4>
        <p>{body}</p>
      </div>
      <div className="start-gate-actions">
        {actions.map((a, i) => (
          <button key={i} className={`btn ${a.kind} small`} onClick={a.onClick}>{a.label}</button>
        ))}
        <button className="btn ghost small" onClick={onDismiss}>Close</button>
      </div>
    </div>
  );
}
