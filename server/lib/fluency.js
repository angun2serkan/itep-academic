const PAUSE_THRESHOLD_SECONDS = 1.0;

export function computeFluency({ words = [], duration = 0 } = {}) {
  const wordCount = words.length;
  const wpm = duration > 0 ? Math.round((wordCount / duration) * 60) : 0;

  let pauseCount = 0;
  let longestPause = 0;
  for (let i = 1; i < words.length; i++) {
    const gap = (words[i].start ?? 0) - (words[i - 1].end ?? 0);
    if (gap >= PAUSE_THRESHOLD_SECONDS) pauseCount++;
    if (gap > longestPause) longestPause = gap;
  }

  return {
    wordCount,
    durationSeconds: Math.round(duration * 10) / 10,
    wpm,
    pauseCount,
    longestPauseSeconds: Math.round(longestPause * 10) / 10,
    pauseThresholdSeconds: PAUSE_THRESHOLD_SECONDS,
  };
}
