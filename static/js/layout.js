"use strict";
// Layout: dark / light switch, sidebar navigation, which page is showing.

// ---------------------------------------------------------------- dark / light switch
function applyTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("#theme-switch").setAttribute("aria-checked", String(dark));
  try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch (e) { /* storage blocked: still works for this visit */ }
}
$("#theme-switch").addEventListener("click", () => applyTheme(document.documentElement.dataset.theme !== "dark"));
$("#theme-switch").setAttribute("aria-checked", String(document.documentElement.dataset.theme === "dark"));

// ---------------------------------------------------------------- navigation
async function showPage(name, updateHash = true) {
  if (!PAGES[name]) name = "dashboard";
  state.page = name;
  Object.keys(PAGES).forEach((p) => ($(`#page-${p}`).hidden = p !== name));
  $$(".nav button[data-page]").forEach((b) => b.classList.toggle("on", b.dataset.page === name));
  $("#page-title").textContent = PAGES[name].title;
  updatePageSub();
  document.body.classList.remove("nav-open");
  if (updateHash) history.replaceState(null, "", "#" + name);
  try { await loadPage(name); } catch (err) { toast(err.message, true); }
}

// The line under the page title. Student Records also says which term it is showing.
function updatePageSub() {
  const term = currentTerm();
  let sub = PAGES[state.page].sub;
  if (state.page === "courses") sub = `Course offerings of the ${state.collegeName}`;
  if (state.page === "records") sub += term ? ` | ${term.label}` : " | No term yet";
  $("#page-sub").textContent = sub;
}

async function loadPage(name) {
  if (name === "dashboard") return loadDashboard();
  if (name === "students") return loadStudents();
  if (name === "courses") return loadCourses();
  if (name === "records") {
    state.courses = await api("/courses").catch(() => state.courses);
    return loadRecords();
  }
  if (name === "settings") $("#profile-form").elements.username.value = state.user || "";
}

$(".nav").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-page]");
  if (btn) showPage(btn.dataset.page);
});
$("#profile").addEventListener("click", () => showPage("settings"));
$("#menu-btn").addEventListener("click", () => document.body.classList.toggle("nav-open"));
$("#scrim").addEventListener("click", () => document.body.classList.remove("nav-open"));
