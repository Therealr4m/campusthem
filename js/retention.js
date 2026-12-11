export const RETENTION_CONFIG = Object.freeze({
  factBatchSize: 1,
  vocabularyBatchSize: 4,
  initialRepetitions: [1, 2, 3, 4, 5],
  correctiveRepetitions: [1, 2],
  remembranceDurations: [60, 120]
});

export const LEARNING_STATES = Object.freeze({
  LEARNING: "learning",
  IMMEDIATE_RECALL: "immediate_recall",
  REVIEW: "review",
  CORRECTIVE_LEARNING: "corrective_learning",
  REMEMBRANCE_PERIOD: "remembrance_period",
  INDEPENDENT_RECALL: "independent_recall",
  ASSESSMENT: "assessment",
  COMPLETE: "complete"
});

export function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export function startRemembranceTimer(endsAt, onTick, onComplete) {
  const endTime = new Date(endsAt).getTime();
  if (!Number.isFinite(endTime)) throw new Error("Invalid remembrance timer.");
  let interval;
  let cancelled = false;

  function tick() {
    if (cancelled) return;
    const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    onTick(remaining);
    if (remaining === 0) {
      clearInterval(interval);
      cancelled = true;
      onComplete();
    }
  }

  interval = setInterval(tick, 250);
  tick();

  return () => {
    cancelled = true;
    clearInterval(interval);
  };
}

export function getRecommendedRecallDate(from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() + 1);
  return date.toISOString();
}

export function getRecallRecommendation() {
  return "We recommend revisiting your knowledge within the next day or two. You can practise whenever you want.";
}
