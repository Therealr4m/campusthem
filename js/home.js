import { supabase } from "./supabase.js";
import { verifySubscription } from "./subscription.js";

const $ = (id) => document.getElementById(id);
const form = $("learning-form");
const topicInput = $("topic-input");

/* HOMEPAGE INITIALISATION */
async function initialiseHome() {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      window.location.replace("login.html");
      return;
    }
    const allowed = await verifySubscription();
    if (!allowed) {
      $("app-loading-message").textContent = "An active subscription is required.";
      return;
    }
    $("app-shell").hidden = false;
    $("app-loading").hidden = true;
  } catch (error) {
    console.error("Homepage:", error);
    $("app-loading-message").textContent = "Unable to load Camps Coach. Please refresh and try again.";
  }
}

/* START LEARNING */
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const topic = topicInput.value.trim();
  const depth = document.querySelector('input[name="learning-depth"]:checked')?.value || "concise";
  if (!topic) return;
  const params = new URLSearchParams({ topic, depth });
  window.location.href = `new-facts.html?${params}`;
});

/* TOPIC CONTROLS */
$("clear-topic")?.addEventListener("click", () => {
  topicInput.value = "";
  topicInput.focus();
});

document.querySelectorAll("[data-topic]").forEach((button) => {
  button.addEventListener("click", () => {
    topicInput.value = button.dataset.topic;
    topicInput.focus();
  });
});

initialiseHome();
