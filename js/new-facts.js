
/* CAMPS COACH — NEW FACTS */

import { supabase } from "./supabase.js";
import {
  RETENTION_CONFIG,
  LEARNING_STATES,
  formatTime,
  startRemembranceTimer,
  getRecallRecommendation
} from "./retention.js";

/* CONFIGURATION */
const STATES = LEARNING_STATES;
const TOPIC_TARGET = 5;
const params = new URLSearchParams(window.location.search);
const topicName = params.get("topic")?.trim() || "";
const learningDepth = params.get("depth") === "detailed" ? "detailed" : "concise";

/* INTERFACE STATE */
let user = null;
let topic = null;
let currentSession = null;
let learnedFacts = [];
let cancelTimer = null;
let busy = false;

/* ELEMENT HELPERS */
const $ = id => document.getElementById(id);
const show = id => $(id).hidden = false;
const hide = id => $(id).hidden = true;
const setText = (id, value) => $(id).textContent = value ?? "";

function setStatus(message = "", type = "") {
  const element = $("learning-status");
  element.textContent = message;
  element.className = `form-status ${type ? `is-${type}` : ""}`;
  element.hidden = !message;
}

function setView(view) {
  ["fact-section", "fact-loading", "retention-section", "fact-complete"].forEach(hide);
  show(view);
}

/* REQUEST MANAGEMENT */
async function runTask(task) {
  if (busy) return;
  busy = true;
  setStatus();
  try {
    await task();
  } catch (error) {
    console.error("Camps Coach:", error);
    setStatus(error.message || "Something went wrong. Please try again.", "error");
  } finally {
    busy = false;
  }
}

/* SUPABASE BACKEND */
async function learningEngine(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke("learning-engine", {
    body: { action, ...payload }
  });
  if (error) throw new Error("Unable to connect to the learning engine.");
  if (!data || data.error) throw new Error(data?.error || "Invalid learning engine response.");
  return data;
}

/* AUTHENTICATION */
async function authenticateUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    window.location.replace("login.html");
    return false;
  }
  user = data.user;
  return true;
}

/* SUBSCRIPTION ACCESS */
async function verifyAccess() {
  const data = await learningEngine("check_access");
  if (!data.allowed) {
    window.location.replace("account.html");
    return false;
  }
  return true;
}

/* TOPIC MANAGEMENT */
async function initialiseTopic() {
  const data = await learningEngine("get_or_create_topic", { name: topicName });
  topic = data.topic;
  if (!topic?.id) throw new Error("Unable to retrieve your learning topic.");
  renderTopic();
}

function renderTopic() {
  const accent = document.createElement("span");
  accent.textContent = ".";
  $("learning-topic").replaceChildren(document.createTextNode(topic.name), accent);
  setText("next-fact", `Next ${topic.name} Fact →`);
  setText("continue-learning", `Next ${topic.name} Fact →`);
  document.title = `${topic.name} | Camps Coach`;
}

/* RETRIEVE SAVED KNOWLEDGE */
async function loadLearnedFacts() {
  const { data, error } = await supabase
    .from("facts")
    .select("id, content, learned_at, last_recalled_at, next_recall_at")
    .eq("user_id", user.id)
    .eq("topic_id", topic.id)
    .order("learned_at", { ascending: true });
  if (error) throw error;
  learnedFacts = data || [];
  updateProgress();
}

/* TOPIC PROGRESS */
function updateProgress() {
  const count = learnedFacts.length;
  const percentage = Math.min(100, count / TOPIC_TARGET * 100);
  setText("topic-progress-text", count >= TOPIC_TARGET
    ? `${count} facts learned`
    : `${count} of ${TOPIC_TARGET} facts learned`);
  $("topic-progress-fill").style.width = `${percentage}%`;
  $("topic-progress-bar").setAttribute("aria-valuenow", Math.min(count, TOPIC_TARGET));
  $("topic-progress-bar").setAttribute("aria-valuetext", `${count} facts learned`);
}

/* RESUME UNFINISHED SESSION */
async function resumeSession() {
  const { data, error } = await supabase
    .from("learning_sessions")
    .select("*")
    .eq("user_id", user.id)
    .eq("topic_id", topic.id)
    .eq("status", "in_progress")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  currentSession = data;
  return Boolean(data);
}

/* GENERATE FACT */
async function generateFact() {
  stopTimer();
  setView("fact-loading");
  try {
    const data = await learningEngine("generate_fact", {
      topic_id: topic.id,
      learning_depth: learningDepth
    });
    currentSession = data.session;
    if (!currentSession?.id) throw new Error("Unable to generate a new fact.");
    renderFact();
  } catch (error) {
    setView("fact-section");
    setText("fact-content", "Your next fact could not be loaded.");
    hide("expanded-content");
    hide("fact-sources");
    $("start-retention").disabled = true;
    $("expand-fact").disabled = true;
    $("discard-fact").disabled = true;
    $("next-fact").disabled = false;
    setText("next-fact", "Try again");
    throw error;
  }
}

/* DISPLAY FACT */
function renderFact() {
  setView("fact-section");
  setText("fact-number", `Fact ${String(learnedFacts.length + 1).padStart(2, "0")}`);
  setText("fact-content", currentSession.fact_content);
  setText("expanded-content", currentSession.expanded_content);
  setText("next-fact", `Next ${topic.name} Fact →`);
  ["start-retention", "expand-fact", "discard-fact", "next-fact"].forEach(id => {
    $(id).disabled = false;
  });
  const expanded = currentSession.learning_depth === "detailed" && Boolean(currentSession.expanded_content);
  $("expanded-content").hidden = !expanded;
  $("expand-fact").setAttribute("aria-expanded", String(expanded));
  $("expand-fact").lastElementChild.textContent = expanded ? "−" : "+";
  renderSources();
}

/* KNOWLEDGE SOURCES */
function renderSources() {
  const list = $("fact-source-list");
  list.replaceChildren();
  (currentSession.sources || []).forEach(source => {
    const item = document.createElement("li");
    const title = source.title || source.url || "Reference";
    try {
      const url = new URL(source.url);
      if (!["https:", "http:"].includes(url.protocol)) return;
      const link = document.createElement("a");
      link.href = url.href;
      link.textContent = title;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.appendChild(link);
    } catch {
      item.textContent = title;
    }
    list.appendChild(item);
  });
  $("fact-sources").hidden = !list.children.length;
}

/* EXPAND KNOWLEDGE */
async function expandKnowledge() {
  if (!currentSession) return;
  const button = $("expand-fact");
  const expanded = button.getAttribute("aria-expanded") === "true";
  if (expanded) {
    hide("expanded-content");
    button.setAttribute("aria-expanded", "false");
    button.lastElementChild.textContent = "+";
    return;
  }
  if (!currentSession.expanded_content) {
    const data = await learningEngine("expand_fact", {
      session_id: currentSession.id
    });
    currentSession = data.session;
  }
  setText("expanded-content", currentSession.expanded_content);
  show("expanded-content");
  button.setAttribute("aria-expanded", "true");
  button.lastElementChild.textContent = "−";
  renderSources();
}

/* DISCARD FACT */
async function discardFact() {
  if (currentSession?.status === "in_progress") {
    await learningEngine("discard_session", {
      session_id: currentSession.id
    });
  }
  currentSession = null;
  await generateFact();
}

/* SAVE SESSION STATE */
async function updateSession(changes) {
  const data = await learningEngine("update_session", {
    session_id: currentSession.id,
    changes
  });
  if (!data.session) throw new Error("Unable to update your learning session.");
  currentSession = data.session;
}

/* RETENTION INTERFACE */
function resetRetentionView() {
  [
    "retention-knowledge", "retention-repetitions",
    "retention-hidden", "retention-timer",
    "recall-input-group", "recall-feedback"
  ].forEach(hide);
  $("retention-actions").replaceChildren();
  $("retention-repetitions").replaceChildren();
  $("recall-feedback").replaceChildren();
  $("recall-feedback").className = "recall-feedback";
  $("recall-answer").value = "";
}

function setStage(label, title, instructions) {
  resetRetentionView();
  setView("retention-section");
  setText("retention-stage", label);
  setText("retention-title", title);
  setText("retention-instructions", instructions);
}

function showKnowledge() {
  setText("retention-knowledge", currentSession.fact_content);
  show("retention-knowledge");
}

/* DYNAMIC ACTIONS */
function addAction(label, handler, primary = true, disabled = false) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `btn ${primary ? "btn-primary" : "btn-outline"} btn-full`;
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener("click", () => runTask(handler));
  $("retention-actions").appendChild(button);
  return button;
}

/* REPETITION OPTIONS */
function renderRepetitions(values, selected, onSelect) {
  const container = $("retention-repetitions");
  const label = document.createElement("span");
  const options = document.createElement("div");
  label.textContent = "Repetitions completed";
  options.className = "repetition-options";
  values.forEach(value => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "repetition-button";
    button.textContent = value;
    button.setAttribute("aria-pressed", String(value === selected));
    button.addEventListener("click", () => {
      if (busy) return;
      options.querySelectorAll("button").forEach(item => {
        item.setAttribute("aria-pressed", String(item === button));
      });
      onSelect(value);
    });
    options.appendChild(button);
  });
  container.replaceChildren(label, options);
  show("retention-repetitions");
}

/* STAGE 1 — CONSCIOUS LEARNING */
function renderInitialLearning() {
  let repetitions = currentSession.initial_repetitions || 0;
  setStage(
    "Conscious learning",
    "Learn the fact.",
    "Write the fact down. Read it slowly and attentively between one and five times. Focus on understanding what you are learning."
  );
  showKnowledge();
  const next = addAction("Hide fact & recall", async () => {
    await updateSession({
      initial_repetitions: repetitions,
      current_stage: STATES.IMMEDIATE_RECALL
    });
    renderImmediateRecall();
  }, true, !repetitions);
  renderRepetitions(RETENTION_CONFIG.initialRepetitions, repetitions, value => {
    repetitions = value;
    next.disabled = false;
  });
}

/* STAGE 2 — IMMEDIATE RECALL */
function renderImmediateRecall() {
  setStage(
    "Immediate recall",
    "What do you remember?",
    "Hide your written notes. Without looking, recite the fact aloud in your own words."
  );
  show("retention-hidden");
  addAction("Reveal fact", async () => {
    await updateSession({ current_stage: STATES.REVIEW });
    renderReview();
  });
}

/* STAGE 3 — APPROVE OR IMPROVE */
function renderReview() {
  setStage(
    "Approve or improve",
    "Check your knowledge.",
    "Compare what you remembered with the original fact."
  );
  showKnowledge();
  addAction("Approve — I remembered it", async () => {
    await recordImmediateRecall("correct");
    renderRemembrancePreparation();
  });
  addAction("Improve — I missed something", async () => {
    await recordImmediateRecall("incorrect");
    renderCorrectiveLearning();
  }, false);
}

async function recordImmediateRecall(result) {
  const data = await learningEngine("record_immediate_recall", {
    session_id: currentSession.id,
    result
  });
  currentSession = data.session;
}

/* STAGE 4 — CORRECTIVE LEARNING */
function renderCorrectiveLearning() {
  let repetitions = 0;
  setStage(
    "Corrective learning",
    "Strengthen your knowledge.",
    "Read the fact slowly and attentively another one or two times."
  );
  showKnowledge();
  const next = addAction("Continue", async () => {
    await updateSession({
      corrective_repetitions: repetitions,
      current_stage: STATES.REMEMBRANCE_PERIOD,
      remembrance_ends_at: null
    });
    renderRemembrancePreparation();
  }, true, true);
  renderRepetitions(RETENTION_CONFIG.correctiveRepetitions, repetitions, value => {
    repetitions = value;
    next.disabled = false;
  });
}

/* STAGE 5 — REMEMBRANCE PREPARATION */
function renderRemembrancePreparation() {
  let duration = currentSession.remembrance_seconds || 120;
  setStage(
    "Remembrance period",
    "Exercise your remembrance.",
    "Choose one or two minutes before independently recalling the fact."
  );
  show("retention-timer");
  setText("timer-value", formatTime(duration));
  const options = document.createElement("div");
  options.className = "timer-options";
  RETENTION_CONFIG.remembranceDurations.forEach(seconds => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "timer-option";
    button.textContent = `${seconds / 60} minute${seconds === 60 ? "" : "s"}`;
    button.setAttribute("aria-pressed", String(seconds === duration));
    button.addEventListener("click", () => {
      if (busy) return;
      duration = seconds;
      setText("timer-value", formatTime(duration));
      options.querySelectorAll("button").forEach(item => {
        item.setAttribute("aria-pressed", String(item === button));
      });
    });
    options.appendChild(button);
  });
  $("retention-actions").appendChild(options);
  addAction("Begin remembrance period", async () => {
    const data = await learningEngine("start_remembrance", {
      session_id: currentSession.id,
      seconds: duration
    });
    currentSession = data.session;
    renderCountdown();
  });
}

/* REMEMBRANCE COUNTDOWN */
function stopTimer() {
  if (cancelTimer) {
    cancelTimer();
    cancelTimer = null;
  }
}

function renderCountdown() {
  stopTimer();
  setStage(
    "Remembrance period",
    "Allow time to pass.",
    "Keep the knowledge and your written notes hidden until the countdown finishes."
  );
  show("retention-timer");
  if (!currentSession.remembrance_ends_at) {
    renderRemembrancePreparation();
    return;
  }
  cancelTimer = startRemembranceTimer(
    currentSession.remembrance_ends_at,
    remaining => setText("timer-value", formatTime(remaining)),
    () => {
      $("retention-actions").replaceChildren();
      addAction("Begin independent recall", async () => {
        await updateSession({ current_stage: STATES.INDEPENDENT_RECALL });
        renderIndependentRecall();
      });
    }
  );
}

/* STAGE 6 — INDEPENDENT RECALL */
function renderIndependentRecall() {
  setStage(
    "Independent recall",
    "What can you remember?",
    "Write the fact in your own words without looking at the original knowledge."
  );
  show("recall-input-group");
  $("recall-answer").value = currentSession.recall_answer || "";
  addAction("Check my remembrance", async () => {
    const answer = $("recall-answer").value.trim();
    if (!answer) {
      setStatus("Write what you remember before continuing.", "error");
      return;
    }
    await assessRecall(answer);
  });
  addAction("I couldn't remember", async () => {
    await assessRecall("");
  }, false);
}

/* STAGE 7 — AI ASSESSMENT */
async function assessRecall(answer) {
  const data = await learningEngine("assess_recall", {
    session_id: currentSession.id,
    answer
  });
  currentSession = data.session;
  renderAssessment(data.assessment);
}

function renderAssessment(assessment) {
  setStage(
    "Recall assessment",
    "Your remembrance.",
    "Review how accurately you remembered the essential information."
  );
  showKnowledge();
  const feedback = $("recall-feedback");
  const heading = document.createElement("strong");
  const description = document.createElement("p");
  const answer = document.createElement("p");
  heading.textContent = {
    correct: "Correct. Good job.",
    partial: "Partially remembered.",
    incorrect: "More practice needed."
  }[assessment.result] || "Recall assessment";
  description.textContent = assessment.feedback || "";
  answer.textContent = `Your answer: ${currentSession.recall_answer || "No answer provided."}`;
  feedback.className = `recall-feedback is-${assessment.result}`;
  feedback.replaceChildren(heading, answer, description);
  show("recall-feedback");
  if (assessment.result === "correct") {
    addAction("Complete learning", completeFact);
  } else {
    addAction("Strengthen my knowledge", async () => {
      await updateSession({
        current_stage: STATES.CORRECTIVE_LEARNING,
        corrective_repetitions: 0,
        remembrance_ends_at: null,
        recall_answer: null
      });
      renderCorrectiveLearning();
    });
  }
}

/* STAGE 8 — SAVE TO MY KNOWLEDGE */
async function completeFact() {
  const data = await learningEngine("complete_session", {
    session_id: currentSession.id
  });
  currentSession = data.session;
  if (!currentSession?.fact_id || currentSession.status !== "completed") {
    throw new Error("Your fact could not be saved. Please try again.");
  }
  await loadLearnedFacts();
  renderCompletion();
}

/* COMPLETION */
function renderCompletion() {
  setView("fact-complete");
  show("remove-saved-fact");
  setText("completion-message",
    `Your ${topic.name} fact has been saved to My Knowledge. ${getRecallRecommendation()}`
  );
}

/* REMOVE SAVED FACT */
async function removeSavedFact() {
  if (!currentSession?.fact_id) return;
  if (!window.confirm("Remove this fact from My Knowledge?")) return;
  await learningEngine("remove_fact", {
    fact_id: currentSession.fact_id
  });
  currentSession = null;
  await loadLearnedFacts();
  setText("completion-message", "This fact has been removed from My Knowledge.");
  hide("remove-saved-fact");
}

/* RESTORE SAVED LEARNING STAGE */
async function restoreLearningStage() {
  switch (currentSession.current_stage) {
    case STATES.LEARNING:
      renderFact();
      break;
    case STATES.IMMEDIATE_RECALL:
      renderImmediateRecall();
      break;
    case STATES.REVIEW:
      renderReview();
      break;
    case STATES.CORRECTIVE_LEARNING:
      renderCorrectiveLearning();
      break;
    case STATES.REMEMBRANCE_PERIOD:
      if (currentSession.remembrance_ends_at) renderCountdown();
      else renderRemembrancePreparation();
      break;
    case STATES.INDEPENDENT_RECALL:
      renderIndependentRecall();
      break;
    case STATES.ASSESSMENT: {
      const data = await learningEngine("get_assessment", {
        session_id: currentSession.id
      });
      renderAssessment(data.assessment);
      break;
    }
    case STATES.COMPLETE:
      renderCompletion();
      break;
    default:
      renderFact();
  }
}

/* EXIT SESSION */
async function exitRetention() {
  if (!window.confirm("Leave this session? Your saved learning progress will be available when you return.")) return;
  if (currentSession.current_stage === STATES.INDEPENDENT_RECALL) {
    await updateSession({ recall_answer: $("recall-answer").value });
  }
  stopTimer();
  window.location.href = "index.html";
}

/* EVENT LISTENERS */
function bindEvents() {
  $("expand-fact").addEventListener("click", () => runTask(expandKnowledge));
  $("start-retention").addEventListener("click", () => {
    if (!busy && currentSession) renderInitialLearning();
  });
  $("next-fact").addEventListener("click", () => runTask(discardFact));
  $("discard-fact").addEventListener("click", () => runTask(discardFact));
  $("continue-learning").addEventListener("click", () => runTask(generateFact));
  $("remove-saved-fact").addEventListener("click", () => runTask(removeSavedFact));
  $("exit-retention").addEventListener("click", () => runTask(exitRetention));
  window.addEventListener("pagehide", stopTimer);
  window.addEventListener("pageshow", event => {
    if (event.persisted &&
        currentSession?.current_stage === STATES.REMEMBRANCE_PERIOD &&
        currentSession.remembrance_ends_at) {
      renderCountdown();
    }
  });
}

/* INITIALISE PAGE */
async function initialise() {
  hide("app-shell");
  show("app-loading");
  try {
    if (!await authenticateUser()) return;
    if (!await verifyAccess()) return;
    if (!topicName || topicName.length > 250) {
      window.location.replace("index.html");
      return;
    }
    await initialiseTopic();
    await loadLearnedFacts();
    bindEvents();
    hide("app-loading");
    show("app-shell");
    if (await resumeSession()) {
      await restoreLearningStage();
    } else {
      await runTask(generateFact);
    }
  } catch (error) {
    console.error("Initialisation failed:", error);
    setText("app-loading-message", "Unable to load your learning environment. Please refresh and try again.");
    hide("app-shell");
    show("app-loading");
  }
}

initialise();

