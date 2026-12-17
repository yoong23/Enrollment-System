"use strict";
// Courses page: the course offerings of the college (CCIS). Search, filter, sort, add, edit, delete.

const programLabel = (p) => (p === "ALL" ? `<span class="chip common">All programs</span>` : `<span class="chip">${esc(p)}</span>`);

function visibleCourses() {
  const { q, program, year, sem, sortBy } = state.c;
  const needle = q.trim().toLowerCase();
  const rows = state.courses.filter((c) =>
    (!needle || `${c.code} ${c.title}`.toLowerCase().includes(needle)) &&
    (!program || (program === "ALL" ? c.program === "ALL" : c.program === program || c.program === "ALL")) &&
    (!year || String(c.year_level) === year) &&
    (!sem || String(c.semester) === sem));
  const last = (n) => n ?? 99;   // courses with no year or semester go to the end
  const rank = (c) => (c.program === "ALL" ? -1 : state.programs.indexOf(c.program));
  const by = {
    curriculum: (a, b) => rank(a) - rank(b) || last(a.year_level) - last(b.year_level) || last(a.semester) - last(b.semester) || a.code.localeCompare(b.code),
    code: (a, b) => a.code.localeCompare(b.code),
    title: (a, b) => a.title.localeCompare(b.title),
    units: (a, b) => b.units - a.units || a.code.localeCompare(b.code),
  };
  return rows.sort(by[sortBy]);
}

function renderCourseStats() {
  const all = state.courses;
  const stat = (n, label) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`;
  $("#course-stats").innerHTML =
    stat(all.length, "Course offerings") +
    stat(all.reduce((sum, c) => sum + c.units, 0), "Total units") +
    stat(all.filter((c) => c.program === "ALL").length, "Common to all programs") +
    state.programs.map((p) => stat(all.filter((c) => c.program === p).length, `${esc(p)} only`)).join("");
}

function renderCourses() {
  const rows = visibleCourses();
  $("#course-table tbody").innerHTML = rows.length
    ? rows.map((c) => `
      <tr>
        <td class="code">${esc(c.code)}</td>
        <td>${esc(c.title)}</td>
        <td>${programLabel(c.program)}</td>
        <td>${c.year_level ? "Year " + c.year_level : `<span class="muted">Not set</span>`}</td>
        <td>${c.semester ? SEMESTERS[c.semester] : `<span class="muted">Not set</span>`}</td>
        <td class="num">${c.units}</td>
        <td class="num acts">
          <button type="button" class="icon-btn" data-act="edit-course" data-id="${c.id}" title="Edit course" aria-label="Edit ${esc(c.code)}">${icon("edit")}</button>
          <button type="button" class="icon-btn danger" data-act="delete-course" data-id="${c.id}" title="Delete course" aria-label="Delete ${esc(c.code)}">${icon("trash")}</button>
        </td>
      </tr>`).join("")
    : `<tr><td colspan="7" class="empty">${state.courses.length ? "No courses match these filters." : "No courses yet. Add the first course offering."}</td></tr>`;
  $("#course-count").textContent = `${rows.length} of ${state.courses.length} course${state.courses.length === 1 ? "" : "s"} shown`;
}

async function loadCourses() {
  try { state.courses = await api("/courses"); } catch (err) { return inlineError("#course-table tbody", 7, err); }
  renderCourseStats();
  renderCourses();
}

let courseSearchTimer;
$("#c-search").addEventListener("input", (e) => {
  clearTimeout(courseSearchTimer);
  courseSearchTimer = setTimeout(() => { state.c.q = e.target.value; renderCourses(); }, 150);
});
[["#c-program", "program"], ["#c-year", "year"], ["#c-sem", "sem"], ["#c-sort", "sortBy"]].forEach(([sel, key]) =>
  $(sel).addEventListener("change", (e) => { state.c[key] = e.target.value; renderCourses(); }));

// ---------------------------------------------------------------- course form (add + edit)
const courseDialog = $("#course-dialog");
const courseForm = $("#course-form");
let editingCourseId = null;

function openCourseDialog(course = null) {
  editingCourseId = course ? course.id : null;
  $("#course-dialog-title").textContent = course ? "Edit course" : "New course";
  courseForm.reset();
  $(".form-error", courseForm).textContent = "";
  const programSelect = courseForm.elements.program;
  if (course && course.program === "ALL" && !$("option[value='ALL']", programSelect)) {
    programSelect.insertAdjacentHTML("afterbegin", `<option value="ALL">All programs (older course)</option>`);
  } else if (!course || course.program !== "ALL") {
    $$("option[value='ALL']", programSelect).forEach((o) => o.remove());
  }
  if (course) {
    courseForm.elements.code.value = course.code;
    courseForm.elements.title.value = course.title;
    courseForm.elements.units.value = course.units;
    courseForm.elements.program.value = course.program;
    courseForm.elements.year_level.value = course.year_level ?? "";
    courseForm.elements.semester.value = course.semester ?? "";
  }
  courseDialog.showModal();
}
$("#new-course").addEventListener("click", () => openCourseDialog());

courseForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(courseForm));
  try {
    if (editingCourseId) await api(`/courses/${editingCourseId}`, { method: "PUT", body });
    else await api("/courses", { method: "POST", body });
    toast(editingCourseId ? "Course updated." : "Course added.");
    courseDialog.close();
    await loadCourses();
  } catch (err) {
    $(".form-error", courseForm).textContent = err.message;
  }
});

$("#course-table tbody").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const course = state.courses.find((c) => c.id === Number(btn.dataset.id));
  if (btn.dataset.act === "edit-course") return openCourseDialog(course);
  if (!confirm(`Delete ${course.code}? Students enrolled in it will lose it from their records in every term.`)) return;
  try {
    await api(`/courses/${course.id}`, { method: "DELETE" });
    toast("Course deleted.");
    await loadCourses();
  } catch (err) { toast(err.message, true); }
});
