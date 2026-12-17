"use strict";
// Terms (semesters). The Dashboard has one Term box: type a term, or pick one from the suggestions.
// The newest term is chosen automatically. The "New term" button on Student Records creates a term.

const termInput = $("#term-input");

function currentTerm() { return state.terms.find((t) => t.id === state.termId) || null; }

function showCurrentTerm() {
  const term = currentTerm();
  termInput.value = term ? term.label : "";
  termInput.placeholder = state.terms.length ? "Type a term, e.g. 1st Semester 2026-2027" : "No terms yet. Add one in Student Records";
  updatePageSub();
}

async function loadTerms() {
  state.terms = await api("/terms");
  if (!state.terms.some((t) => t.id === state.termId)) {
    state.termId = state.terms.length ? state.terms[state.terms.length - 1].id : null;   // newest
  }
  $("#term-list").innerHTML = state.terms.map((t) => `<option value="${esc(t.label)}"></option>`).join("");
  showCurrentTerm();
}

// What was typed -> a term. Exact name first, then a part of a name (only when it matches one term).
function findTerm(text) {
  const norm = (v) => v.toLowerCase().replace(/\s+/g, " ").trim();
  const wanted = norm(text);
  if (!wanted) return null;
  const exact = state.terms.find((t) => norm(t.label) === wanted);
  if (exact) return exact;
  const partial = state.terms.filter((t) => norm(t.label).includes(wanted));
  return partial.length === 1 ? partial[0] : null;
}

// Clicking the box clears it so every created term shows in the list; leaving it empty brings the old one back.
termInput.addEventListener("focus", () => {
  const term = currentTerm();
  if (term) termInput.placeholder = term.label;
  termInput.value = "";
});
termInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); termInput.blur(); } });
termInput.addEventListener("change", async () => {
  const typed = termInput.value.trim();
  if (!typed) return;
  const term = findTerm(typed);
  if (!term) {
    toast(`No term matches "${typed}". Pick one from the list, or add it with New term in Student Records.`, true);
    return showCurrentTerm();
  }
  state.termId = term.id;
  showCurrentTerm();
  try { await loadPage(state.page); } catch (err) { toast(err.message, true); }
});
termInput.addEventListener("blur", () => setTimeout(showCurrentTerm, 0));

// ---------------------------------------------------------------- New term (Student Records)
const termDialog = $("#term-dialog");
const termForm = $("#term-form");

function defaultSchoolYear() {
  const now = new Date();
  const start = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;   // a school year starts around June
  return start;
}

function termPreview() {
  const { semester, school_year } = Object.fromEntries(new FormData(termForm));
  $("#term-preview").textContent = `The term will be named: ${semester} ${school_year}`;
}

$("#new-term").addEventListener("click", () => {
  const start = defaultSchoolYear();
  const years = [];
  for (let y = start - 3; y <= start + 3; y++) years.push(`${y}-${y + 1}`);
  $("#term-year").innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
  termForm.reset();
  $("#term-year").value = `${start}-${start + 1}`;
  $(".form-error", termForm).textContent = "";
  termPreview();
  termDialog.showModal();
});
termForm.addEventListener("change", termPreview);

termForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const created = await api("/terms", { method: "POST", body: Object.fromEntries(new FormData(termForm)) });
    state.termId = created.id;
    termDialog.close();
    toast("Term added.");
    await refreshAll();
  } catch (err) {
    $(".form-error", termForm).textContent = err.message;
  }
});
