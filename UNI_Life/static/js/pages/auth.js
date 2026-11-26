import { api } from "../lib/api.js";

const form = document.getElementById("auth-form");
const error = document.getElementById("auth-error");
const button = form.querySelector("button[type=submit]");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  error.textContent = "";
  button.classList.add("loading");
  const body = Object.fromEntries(new FormData(form));
  try {
    const res = await api.post(form.dataset.mode === "login" ? "/api/login" : "/api/signup", body);
    document.querySelector(".auth-card").classList.add("leaving");
    setTimeout(() => { location.href = res.next || "/"; }, 220);
  } catch (e) {
    error.textContent = e.message;
    form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
    button.classList.remove("loading");
  }
});
