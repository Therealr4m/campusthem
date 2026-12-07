
import {
  RETENTION_CONFIG,
  LEARNING_STATES,
  createRetentionSession,
  formatTime,
  startRemembranceTimer
} from "./retention.js";

/* PAGE CONFIGURATION */
const TOPIC_TARGET = 5;
const STORAGE_KEY = "camps-coach-preview-knowledge";
const STATES = LEARNING_STATES;
const params = new URLSearchParams(window.location.search);

const topic = params.get("topic")?.trim() || "Audi";
const depth = params.get("depth") === "detailed" ? "detailed" : "concise";
const topicKey = topic.toLowerCase();

/* TEMPORARY DEMONSTRATION KNOWLEDGE */
const demoFacts = [
  {
    id: "audi-001",
    content: "Audi got its name because its founder, August Horch, couldn't use his surname for his new car company. So he translated Horch into Latin, which is Audi.",
    expanded: "August Horch established a second car company in 1909. Following a legal dispute, he couldn't use the Horch name again. Horch means 'listen' in German, and its Latin equivalent is Audi. The Audi name was adopted in 1910."
  },
  {
    id: "audi-002",
    content: "Audi's four rings represent four car companies that joined together in 1932. Those companies were Audi, DKW, Horch and Wanderer.",
    expanded: "The four companies formed Auto Union in 1932. Each ring represented one of the original companies. Audi still uses the four rings today as a reminder of that history."
  },
  {
    id: "audi-003",
    content: "Audi's founder, August Horch, started his first car company in 1899, but after leaving that business, he started another one in 1909, which eventually became Audi.",
    expanded: "Horch was an automotive engineer who established his original company in 1899. Disagreements with the company's management led to his departure and the creation of a new business in 1909."
  },
  {
    id: "audi-004",
    content: "Audi's famous slogan, Vorsprung durch Technik, is German for 'progress through technology'. Audi began using it in 1971.",
    expanded: "The slogan reflects Audi's emphasis on engineering and technological development. It became one of the company's most recognisable brand expressions."
  },
  {
    id: "audi-005",
    content: "Audi helped change rally racing in the 1980s by introducing its Quattro four-wheel-drive system, which gave its cars better traction on difficult surfaces.",
    expanded: "The Audi Quattro was introduced in 1980. Its permanent four-wheel-drive system became particularly influential in rally racing, where traction on gravel, snow and other loose surfaces is extremely important."
  }
];

/* PAGE STATE */
let currentFact = null;
let session = null;
let cancelTimer = null;
let seenFacts = new Set();
let savedKnowledge = readKnowledge();

/* ELEMENT HELPERS */
const $ = id => document.getElementById(id);

function show(id) {
  $(id).hidden = false;
}

function hide(id) {
  $(id).hidden = true;
}

function setText(id, text) {
  $(id).textContent = text;
}

function showStatus(message, type = "") {
  const element = $("learning-status");
  element.textContent = message;
  element.className = `form-status ${type ? `is-${type}` : ""}`;
  element.hidden = !message;
}

function clearStatus() {
  showStatus("");
}

/* TEMPORARY KNOWLEDGE STORAGE */
function readKnowledge() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function getTopicKnowledge() {
  const entry = savedKnowledge[topicKey];
  return Array.isArray(entry?.facts) ? entry.facts : [];
}

function writeKnowledge(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    savedKnowledge = data;
    return true;
  } catch {
    showStatus("Your knowledge couldn't be saved. Please try again.", "error");
    return false;
  }
}

function saveCurrentFact() {
  if (!currentFact || !session) return false;

  const facts = getTopicKnowledge();

  if (facts.some(fact => fact.id === currentFact.id)) {
    return true;
  }

  const record = {
    ...currentFact,
    topic,
    learnedAt: new Date().toISOString(),
    recallAnswer: session.recallAnswer,
    recallResult: session.independentRecall,
    recallMethod: "self_assessed",
    attempts: session.attempts,
    initialRepetitions: session.initialRepetitions,
    correctiveRepetitions: session.correctiveRepetitions,
    remembranceSeconds: session.remembranceSeconds
  };

  const updatedKnowledge = {
    ...savedKnowledge,
    [topicKey]: {
      topic,
      facts: [...facts, record]
    }
  };

  if (!writeKnowledge(updatedKnowledge)) return false;

  updateProgress();
  return true;
}

function removeCurrentFact() {
  if (!currentFact) return;

  const facts = getTopicKnowledge().filter(fact => fact.id !== currentFact.id);
  const updatedKnowledge = {
    ...savedKnowledge,
    [topicKey]: { topic, facts }
  };

  if (!facts.length) {
    delete updatedKnowledge[topicKey];
  }

  if (!writeKnowledge(updatedKnowledge)) return;

  updateProgress();
  setText("completion-message", "This fact has been removed from your preview knowledge.");
  hide("remove-saved-fact");
}

/* TOPIC PROGRESS */
function updateProgress() {
  const learned = getTopicKnowledge().length;
  const percentage = Math.min(100, learned / TOPIC_TARGET * 100);

  setText(
    "topic-progress-text",
    learned >= TOPIC_TARGET
      ? `${learned} facts learned`
      : `${learned} of ${TOPIC_TARGET} facts learned`
  );

  $("topic-progress-fill").style.width = `${percentage}%`;
  $("topic-progress-bar").setAttribute("aria-valuenow", Math.min(learned, TOPIC_TARGET));
  $("topic-progress-bar").setAttribute("aria-valuetext", `${learned} facts learned`);
}

/* TOPIC HEADING */
function renderTopic() {
  const heading = $("learning-topic");
  const accent = document.createElement("span");

  accent.textContent = ".";
  heading.replaceChildren(document.createTextNode(topic), accent);

  setText("next-fact", `Next ${topic} Fact →`);
  setText("continue-learning", `Next ${topic} Fact →`);
  document.title = `${topic} | Camps Coach`;
}

/* PAGE VIEWS */
function setView(view) {
  ["fact-loading", "fact-section", "retention-section", "fact-complete"].forEach(hide);
  show(view);
}

function stopTimer() {
  if (cancelTimer) {
    cancelTimer();
    cancelTimer = null;
  }
}

/* FACT GENERATION — PREVIEW */
function loadNextFact() {
  stopTimer();
  clearStatus();
  session = null;

  if (topicKey !== "audi") {
    currentFact = null;
    setView("fact-section");
    setText("fact-content", "Live knowledge generation hasn't been connected yet. Use Audi to test the learning experience.");
    $("start-retention").disabled = true;
    $("next-fact").disabled = true;
    $("expand-fact").disabled = true;
    $("discard-fact").disabled = true;
    return;
  }

  const learnedIds = new Set(getTopicKnowledge().map(fact => fact.id));

  currentFact = demoFacts.find(fact =>
    !seenFacts.has(fact.id) && !learnedIds.has(fact.id)
  );

  if (!currentFact) {
    setView("fact-section");
    setText("fact-number", "Topic complete");
    setText("fact-content", "You've explored all the available preview facts for Audi.");
    $("start-retention").disabled = true;
    $("next-fact").disabled = true;
    $("expand-fact").disabled = true;
    $("discard-fact").disabled = true;
    hide("expanded-content");
    $("expand-fact").setAttribute("aria-expanded", "false");
    $("expand-fact").lastElementChild.textContent = "+";
    return;
  }

  seenFacts.add(currentFact.id);
  renderFact();
}

/* FACT PRESENTATION */
function renderFact() {
  setView("fact-section");

  const number = getTopicKnowledge().length + 1;
  setText("fact-number", `Fact ${String(number).padStart(2, "0")}`);
  setText("fact-content", currentFact.content);
  setText("expanded-content", currentFact.expanded);

  $("start-retention").disabled = false;
  $("next-fact").disabled = false;
  $("expand-fact").disabled = false;
  $("discard-fact").disabled = false;

  const expanded = depth === "detailed";

  $("expanded-content").hidden = !expanded;
  $("expand-fact").setAttribute("aria-expanded", String(expanded));
  $("expand-fact").lastElementChild.textContent = expanded ? "−" : "+";

  hide("fact-sources");
}

/* EXPAND KNOWLEDGE */
function toggleExpansion() {
  if (!currentFact) return;

  const expanded = $("expand-fact").getAttribute("aria-expanded") === "true";

  $("expanded-content").hidden = expanded;
  $("expand-fact").setAttribute("aria-expanded", String(!expanded));
  $("expand-fact").lastElementChild.textContent = expanded ? "+" : "−";
}

/* RETENTION CONTROLS */
function addAction(label, handler, primary = true, disabled = false) {
  const button = document.createElement("button");

  button.type = "button";
  button.className = `btn ${primary ? "btn-primary" : "btn-outline"} btn-full`;
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener("click", handler);

  $("retention-actions").appendChild(button);
  return button;
}

function resetRetentionView() {
  [
    "retention-knowledge",
    "retention-repetitions",
    "retention-hidden",
    "retention-timer",
    "recall-input-group",
    "recall-feedback"
  ].forEach(hide);

  $("retention-actions").replaceChildren();
  $("retention-repetitions").replaceChildren();
  $("recall-feedback").replaceChildren();
  $("recall-feedback").className = "recall-feedback";
  $("recall-answer").value = "";
}

function setStage(state, label, title, instructions) {
  session.state = state;
  resetRetentionView();
  setView("retention-section");

  setText("retention-stage", label);
  setText("retention-title", title);
  setText("retention-instructions", instructions);
}

function showKnowledge() {
  setText("retention-knowledge", currentFact.content);
  show("retention-knowledge");
}

/* REPETITION SELECTION */
function renderRepetitions(values, onSelect) {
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
    button.setAttribute("aria-pressed", "false");

    button.addEventListener("click", () => {
      options.querySelectorAll("button").forEach(item => {
        const selected = Number(item.textContent) === value;
        item.classList.toggle("is-selected", selected);
        item.setAttribute("aria-pressed", String(selected));
      });

      onSelect(value);
    });

    options.appendChild(button);
  });

  container.replaceChildren(label, options);
  show("retention-repetitions");
}

/* STAGE 1 — CONSCIOUS LEARNING */
function startRetention() {
  if (!currentFact) return;

  clearStatus();
  session = createRetentionSession();

  setStage(
    STATES.LEARNING,
    "Conscious learning",
    "Learn the fact.",
    "Read the fact slowly between one and five times. Be fully present with what you're learning."
  );

  showKnowledge();

  const next = addAction("Hide fact & recall", immediateRecall, true, true);

  renderRepetitions(RETENTION_CONFIG.initialRepetitions, value => {
    session.initialRepetitions = value;
    next.disabled = false;
  });
}

/* STAGE 2 — IMMEDIATE RECALL */
function immediateRecall() {
  setStage(
    STATES.IMMEDIATE_RECALL,
    "Immediate recall",
    "What do you remember?",
    "Without looking, recite the fact aloud in your own words."
  );

  show("retention-hidden");
  addAction("Reveal fact", reviewKnowledge);
}

/* STAGE 3 — APPROVE OR IMPROVE */
function reviewKnowledge() {
  setStage(
    STATES.REVIEW,
    "Approve or improve",
    "Check your knowledge.",
    "Compare what you remembered with the original fact."
  );

  showKnowledge();

  addAction("Approve — I remembered it", () => {
    session.immediateRecall = "correct";
    prepareRemembrance();
  });

  addAction("Improve — I missed something", () => {
    session.immediateRecall = "incorrect";
    correctiveLearning();
  }, false);
}

/* STAGE 4 — CORRECTIVE LEARNING */
function correctiveLearning() {
  setStage(
    STATES.CORRECTIVE_LEARNING,
    "Corrective learning",
    "Strengthen your knowledge.",
    "Go over the fact slowly and attentively another one or two times."
  );

  showKnowledge();

  const next = addAction("Continue", prepareRemembrance, true, true);

  renderRepetitions(RETENTION_CONFIG.correctiveRepetitions, value => {
    session.correctiveRepetitions = value;
    next.disabled = false;
  });
}

/* STAGE 5 — REMEMBRANCE PREPARATION */
function prepareRemembrance() {
  setStage(
    STATES.REMEMBRANCE_PERIOD,
    "Remembrance period",
    "Exercise your remembrance.",
    "Choose how long to wait before testing yourself independently."
  );

  show("retention-timer");
  setText("timer-value", formatTime(session.remembranceSeconds));

  const options = document.createElement("div");
  options.className = "timer-options";

  RETENTION_CONFIG.remembranceDurations.forEach(seconds => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "timer-option";
    button.textContent = `${seconds / 60} minute${seconds === 60 ? "" : "s"}`;
    button.setAttribute("aria-pressed", String(seconds === session.remembranceSeconds));

    button.addEventListener("click", () => {
      session.remembranceSeconds = seconds;
      setText("timer-value", formatTime(seconds));

      options.querySelectorAll("button").forEach(item => {
        item.setAttribute("aria-pressed", String(item === button));
      });
    });

    options.appendChild(button);
  });

  $("retention-actions").appendChild(options);
  addAction("Begin remembrance period", beginRemembrance);
}

/* WORKING COUNTDOWN */
function beginRemembrance() {
  stopTimer();

  setStage(
    STATES.REMEMBRANCE_PERIOD,
    "Remembrance period",
    "Allow time to pass.",
    "Keep the knowledge hidden. You'll test yourself when the countdown finishes."
  );

  show("retention-timer");

  cancelTimer = startRemembranceTimer(
    session.remembranceSeconds,
    remaining => setText("timer-value", formatTime(remaining)),
    () => {
      cancelTimer = null;
      independentRecall();
    }
  );
}

/* STAGE 6 — INDEPENDENT RECALL */
function independentRecall() {
  session.attempts += 1;

  setStage(
    STATES.INDEPENDENT_RECALL,
    "Independent recall",
    "What can you remember?",
    "Write the fact in your own words without looking at the original knowledge."
  );

  show("recall-input-group");

  addAction("Check my remembrance", () => {
    const answer = $("recall-answer").value.trim();

    if (!answer) {
      showStatus("Write what you remember before continuing.", "error");
      return;
    }

    clearStatus();
    session.recallAnswer = answer;
    assessRecall();
  });

  addAction("I couldn't remember", () => {
    session.recallAnswer = "";
    session.independentRecall = "incorrect";
    correctiveLearning();
  }, false);
}

/* STAGE 7 — RECALL ASSESSMENT */
function assessRecall() {
  setStage(
    STATES.ASSESSMENT,
    "Recall assessment",
    "How well did you remember?",
    "Compare your answer with the original fact. You don't need to remember it word for word, but the essential information must be correct."
  );

  showKnowledge();

  const feedback = $("recall-feedback");
  const heading = document.createElement("strong");
  const answer = document.createElement("p");

  heading.textContent = "Your answer";
  answer.textContent = session.recallAnswer;

  feedback.replaceChildren(heading, answer);
  show("recall-feedback");

  addAction("I remembered it correctly", () => {
    session.independentRecall = "correct";
    completeFact();
  });

  addAction("I partially remembered it", () => {
    session.independentRecall = "partial";
    correctiveLearning();
  }, false);

  addAction("I remembered it incorrectly", () => {
    session.independentRecall = "incorrect";
    correctiveLearning();
  }, false);
}

/* STAGE 8 — COMPLETION */
function completeFact() {
  session.state = STATES.COMPLETE;
  session.completedAt = new Date().toISOString();

  if (!saveCurrentFact()) {
    addAction("Retry saving", completeFact, false);
    return;
  }

  clearStatus();
  setView("fact-complete");
  show("remove-saved-fact");

  setText(
    "completion-message",
    `Your ${topic} fact has been saved in this browser's preview knowledge.`
  );
}

/* EXIT RETENTION */
function exitRetention() {
  if (!window.confirm("Leave this learning session? Your unfinished fact won't be saved.")) {
    return;
  }

  stopTimer();
  clearStatus();
  session = null;
  renderFact();
}

/* EVENT LISTENERS */
function bindEvents() {
  $("expand-fact").addEventListener("click", toggleExpansion);
  $("start-retention").addEventListener("click", startRetention);
  $("next-fact").addEventListener("click", loadNextFact);
  $("discard-fact").addEventListener("click", loadNextFact);
  $("continue-learning").addEventListener("click", loadNextFact);
  $("remove-saved-fact").addEventListener("click", removeCurrentFact);
  $("exit-retention").addEventListener("click", exitRetention);
  window.addEventListener("pagehide", stopTimer);
}

/* INITIALISE PAGE */
function initialise() {
  renderTopic();
  updateProgress();
  bindEvents();
  loadNextFact();
}

initialise();
