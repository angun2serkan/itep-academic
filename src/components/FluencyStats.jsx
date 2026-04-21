export default function FluencyStats({ fluency }) {
  if (!fluency) return null;
  const { wordCount, durationSeconds, wpm, pauseCount, longestPauseSeconds } = fluency;
  return (
    <div className="fluency-stats">
      <Stat label="Words" value={wordCount} />
      <Stat label="Duration" value={`${durationSeconds}s`} />
      <Stat label="WPM" value={wpm} hint="words/min" />
      <Stat label="Pauses" value={pauseCount} hint="≥1s" />
      <Stat label="Longest" value={`${longestPauseSeconds}s`} />
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="fluency-stat">
      <div className="fluency-stat-value">{value}</div>
      <div className="fluency-stat-label">
        {label}
        {hint && <span className="fluency-stat-hint"> · {hint}</span>}
      </div>
    </div>
  );
}
