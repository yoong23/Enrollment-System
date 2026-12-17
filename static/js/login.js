"use strict";
// Sign-in page: log in, log out, and the sign-in screen.

// ---------------------------------------------------------------- sign in / out
const loginForm = $("#login-form");

async function showLogin() {
  $("#app").hidden = true;
  $("#login-screen").hidden = false;
  document.body.classList.remove("nav-open");
  if (!state.configLoaded) {
    try {
      applyConfig(await (await fetch("/api/config")).json());
      state.configLoaded = true;
    } catch (e) { /* the page still works without the school name */ }
  }
}

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const error = $(".form-error", loginForm);
  error.textContent = "";
  try {
    const me = await api("/login", { method: "POST", body: Object.fromEntries(new FormData(loginForm)) });
    loginForm.reset();
    await startApp(me);
  } catch (err) {
    error.textContent = err.message;
  }
});

$("#logout").addEventListener("click", async () => {
  try { await api("/logout", { method: "POST" }); } catch (err) { /* already signed out */ }
  state.user = null; state.slip = null; state.slipId = null; state.dash = null;
  $$("main tbody, main tfoot").forEach((el) => (el.innerHTML = ""));
  ["#kpis", "#status-body", "#year-body", "#top-body", "#recent-body"].forEach((s) => ($(s).innerHTML = ""));
  $$("dialog[open]").forEach((d) => d.close());
  showLogin();
});
