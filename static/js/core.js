"use strict";
// Shared by every page: small helpers, the shared state, talking to the server, toasts.

// ---------------------------------------------------------------- helpers
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const peso = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

const PAGES = {
  dashboard: { title: "Dashboard", sub: "Summary of enrollment for the selected term" },
  students: { title: "Student", sub: "Add, edit, and remove student profiles" },
  courses: { title: "Courses", sub: "" },   // the college name is filled in by showPage()
  records: { title: "Student Records", sub: "Enrollment records, grades, and tuition for each term" },
  settings: { title: "Settings", sub: "Your account and password" },
};
const SEMESTERS = { 1: "1st semester", 2: "2nd semester", 3: "Summer" };

const state = {
  user: null, schoolName: "", collegeName: "", collegeShort: "", programs: [], maxUnits: 24, configLoaded: false,
  page: "dashboard",
  terms: [], termId: null,            // the term the Dashboard and Student Records pages show
  courses: [],
  group: "program", dash: null,       // dashboard grouping + last response
  students: [], s: { q: "", program: "", year: "", status: "", sortBy: "name", order: "asc" },
  c: { q: "", program: "", year: "", sem: "", sortBy: "curriculum" },
  records: [], r: { q: "", program: "", year: "", status: "", has: "", sortBy: "name", order: "asc" },
  slip: null, slipId: null,           // the student whose record is open in the editor
};

function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// An icon from templates/layout/icons.html
const icon = (name) => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// Round avatar with the student's initials; the color comes from the name so it stays the same.
function avatar(first, last, large = false) {
  let h = 0;
  for (const ch of `${last}${first}`) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const letters = ((first || "?")[0] + (last || "")[0]).toUpperCase();
  return `<span class="av${large ? " lg" : ""}" style="--h:${h}" aria-hidden="true">${esc(letters)}</span>`;
}

async function api(path, { method = "GET", body } = {}) {
  const res = await fetch("/api" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/login") {
    showLogin();
    throw new Error(data.error || "Please sign in.");
  }
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

const termQuery = () => (state.termId ? `term_id=${state.termId}` : "");

let toastTimer;
function toast(message, isError = false) {
  const el = $("#toast");
  el.textContent = message;
  el.className = "show" + (isError ? " error" : "");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ""), 3600);
}

// A load that fails leaves a visible message in the table, not only a toast that disappears.
function inlineError(tbodySelector, columns, err) {
  $(tbodySelector).innerHTML = `<tr><td colspan="${columns}" class="empty error">Could not load this list: ${esc(err.message)}</td></tr>`;
}

// ---------------------------------------------------------------- college and programs (from the server's config.py)
function applyConfig(cfg) {
  state.schoolName = cfg.school_name || state.schoolName;
  state.collegeName = cfg.college_name || state.collegeName;
  state.collegeShort = cfg.college_short || state.collegeShort;
  state.programs = cfg.programs || state.programs;
  state.maxUnits = cfg.max_units || state.maxUnits;
  $("#login-college").textContent = state.collegeName;
  const options = state.programs.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
  const all = `<option value="">All programs</option>`;
  const lists = {
    "filter": all + options,                                                  // Student and Record filters
    "course-filter": all + options + `<option value="ALL">Common courses only</option>`,
    "course": options,                                                        // course form: BSCS and BSIT only
    "form": options,                                                          // student form
  };
  $$("select[data-programs]").forEach((sel) => {
    const keep = sel.value;
    sel.innerHTML = lists[sel.dataset.programs];
    if (keep) sel.value = keep;
  });
}

// ---------------------------------------------------------------- sort label (used by the Student and Student Records lists)
function orderLabel(sortBy, order) {
  if (sortBy === "added") return order === "asc" ? "Oldest first" : "Newest first";
  const textual = ["name", "student_no", "program", "department", "status"].includes(sortBy);
  if (textual) return order === "asc" ? "A to Z" : "Z to A";
  return order === "asc" ? "Low to high" : "High to low";
}
function syncOrder(buttonSelector, sortBy, order) { $(`${buttonSelector} span`).textContent = orderLabel(sortBy, order); }

// ---------------------------------------------------------------- show / hide password
function setSecretsVisible(form, visible) {
  $$("input[data-secret]", form).forEach((input) => (input.type = visible ? "text" : "password"));
}
$$("input[data-show-password]").forEach((box) =>
  box.addEventListener("change", () => setSecretsVisible(box.closest("form"), box.checked)));
$$("form").forEach((form) =>
  form.addEventListener("reset", () => setTimeout(() => setSecretsVisible(form, false), 0)));   // hide again after a reset

// ---------------------------------------------------------------- dialogs: close buttons
$$("dialog [data-close]").forEach((btn) => btn.addEventListener("click", () => btn.closest("dialog").close()));
// Clicking the dimmed area outside a dialog closes it too.
$$("dialog").forEach((dlg) => dlg.addEventListener("mousedown", (e) => { if (e.target === dlg) dlg.close(); }));
