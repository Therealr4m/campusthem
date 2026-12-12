import { supabase } from "./supabase.js";

const form = document.getElementById("login-form");
const button = document.getElementById("login-button");
const status = document.getElementById("login-status");

function showError(message) {
  status.textContent = message;
  status.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.hidden = true;
  button.disabled = true;
  button.textContent = "Logging in...";
  try {
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      showError("Unable to log in. Please check your email and password.");
      return;
    }
    window.location.replace("index.html");
  } catch {
    showError("Unable to connect. Please try again.");
  } finally {
    button.disabled = false;
    button.textContent = "Log in";
  }
});