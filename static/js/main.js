"use strict";
// Start-up. Loaded last: signs in (or shows the sign-in page) and opens the first page.

// ---------------------------------------------------------------- start
async function refreshAll() {
  await loadTerms();
  await loadDepartmentList();
  await loadPage(state.page);
}

async function startApp(me) {
  state.user = me.user;
  applyConfig(me);
  state.configLoaded = true;
  $("#whoami").textContent = me.user;
  $("#login-screen").hidden = true;
  $("#app").hidden = false;
  try {
    await loadTerms();
    await loadDepartmentList();
  } catch (err) { toast(err.message, true); }
  const wanted = location.hash.slice(1);
  await showPage(PAGES[wanted] ? wanted : "dashboard");
}

// Quick actions on the Dashboard banner: go to a page and open its form.
document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-goto]");
  if (!btn) return;
  await showPage(btn.dataset.goto);
  if (btn.dataset.open === "new-student") openStudentDialog();
  if (btn.dataset.open === "new-record") openNewRecord();
});

(async function init() {
  syncOrder("#s-order", state.s.sortBy, state.s.order);
  syncOrder("#r-order", state.r.sortBy, state.r.order);
  try {
    await startApp(await api("/me"));
  } catch (err) {
    showLogin();   // not signed in yet
  }
})();
