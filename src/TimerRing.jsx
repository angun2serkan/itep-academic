const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function TimerRing({ remaining, total, phase }) {
  const ratio = total > 0 ? Math.max(0, remaining) / total : 0;
  const offset = CIRCUMFERENCE * (1 - ratio);
  const phaseClass = phase || '';

  return (
    <div className="timer-ring">
      <svg viewBox="0 0 120 120">
        <circle className="ring-bg" cx="60" cy="60" r={RADIUS} />
        <circle
          className={`ring-progress ${phaseClass}`}
          cx="60"
          cy="60"
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={phase ? offset : 0}
        />
      </svg>
      <div className="timer-text">{phase ? remaining : '--'}</div>
    </div>
  );
}
