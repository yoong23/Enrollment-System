"use strict";
// Student page: the student list (search, filter, sort), the profile sheet, and the add / edit / delete form.

// ---------------------------------------------------------------- list
async function loadStudents() {
  const f = state.s;
  const params = new URLSearchParams({ q: f.q, program: f.program, year: f.year, status: f.status, sort_by: f.sortBy, order: f.order });
  let rows;
  try { rows = await api("/students?" + params); } catch (err) { return inlineError("#student-table tbody", 5, err); }
  state.students = rows;
  $("#student-table tbody").innerHTML = rows.length
    ? rows.map((r) => `
      <tr data-id="${r.id}" tabindex="0">
        <td><div class="who">${avatar(r.first_name, r.last_name)}<div><strong>${esc(r.last_name)}, ${esc(r.first_name)}</strong><span class="sub">${esc(r.student_no)}</span></div></div></td>
        <td><span class="chip">${esc(r.program)}</span> <span class="sub" style="display:inline">Year ${r.year_level}</span></td>
        <td><span class="badge ${esc(r.status.toLowerCase())}">${esc(r.status)}</span></td>
        <td>${r.email ? esc(r.email) : `<span class="muted">Not set</span>`}</td>
        <td class="num acts">
          <button type="button" class="icon-btn" data-act="view" title="View profile" aria-label="View ${esc(r.first_name)} ${esc(r.last_name)}">${icon("eye")}</button>
          <button type="button" class="icon-btn" data-act="edit" title="Edit student" aria-label="Edit ${esc(r.first_name)} ${esc(r.last_name)}">${icon("edit")}</button>
          <button type="button" class="icon-btn danger" data-act="delete" title="Delete student" aria-label="Delete ${esc(r.first_name)} ${esc(r.last_name)}">${icon("trash")}</button>
        </td>
      </tr>`).join("")
    : `<tr><td colspan="5" class="empty">No students match. Clear the search or add a new student.</td></tr>`;
  $("#student-count").textContent = `${rows.length} student${rows.length === 1 ? "" : "s"} shown`;
}

let searchTimer;
$("#s-search").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { state.s.q = e.target.value; loadStudents(); }, 200);
});
[["#s-program", "program"], ["#s-year", "year"], ["#s-status", "status"]].forEach(([sel, key]) =>
  $(sel).addEventListener("change", (e) => { state.s[key] = e.target.value; loadStudents(); }));
$("#s-sort").addEventListener("change", (e) => { state.s.sortBy = e.target.value; syncOrder("#s-order", state.s.sortBy, state.s.order); loadStudents(); });
$("#s-order").addEventListener("click", () => {
  state.s.order = state.s.order === "asc" ? "desc" : "asc";
  syncOrder("#s-order", state.s.sortBy, state.s.order);
  loadStudents();
});

$("#student-table tbody").addEventListener("click", (e) => {
  const row = e.target.closest("tr[data-id]");
  if (!row) return;
  const student = state.students.find((s) => s.id === Number(row.dataset.id));
  const act = e.target.closest("button[data-act]")?.dataset.act;
  if (act === "edit") return openStudentDialog(student);
  if (act === "delete") return deleteStudent(student);
  openProfile(student.id);
});
$("#student-table tbody").addEventListener("keydown", (e) => {
  const row = e.target.closest("tr[data-id]");
  if (row && e.target === row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openProfile(Number(row.dataset.id)); }
});

async function deleteStudent(s) {
  if (!confirm(`Delete ${s.first_name} ${s.last_name} and all of their records in every term?`)) return false;
  try {
    await api(`/students/${s.id}`, { method: "DELETE" });
    toast("Student deleted.");
    await loadStudents();
    return true;
  } catch (err) { toast(err.message, true); return false; }
}

// ---------------------------------------------------------------- profile sheet
const profileDialog = $("#profile-dialog");

async function openProfile(id) {
  let data;
  try { data = await api(`/students/${id}?${termQuery()}`); } catch (err) { return toast(err.message, true); }
  const { student: s, history, cumulative: c, term } = data;
  $("#profile-body").innerHTML = `
    <div class="sheet-head">
      <button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon("x")}</button>
      ${avatar(s.first_name, s.last_name, true)}
      <h2>${esc(s.last_name)}, ${esc(s.first_name)}</h2>
      <p>${esc(s.student_no)}</p>
      <div class="tags"><span class="chip">${esc(s.program)}</span><span class="chip">Year ${s.year_level}</span><span class="chip">${esc(s.status)}</span></div>
    </div>
    <div class="sheet-body">
      <dl class="facts">
        <div><dt>Department</dt><dd>${s.department ? esc(s.department) : "Not set"}</dd></div>
        <div><dt>Email</dt><dd>${s.email ? esc(s.email) : "Not set"}</dd></div>
      </dl>
      <div class="trio">
        <div class="stat"><b>${c.gwa ?? "n/a"}</b><span>Cumulative GWA</span></div>
        <div class="stat"><b>${c.units_earned}</b><span>Units earned</span></div>
        <div class="stat"><b>${c.units_taken}</b><span>Units taken</span></div>
      </div>
      <h3>Terms</h3>
      ${history.length ? `
      <table>
        <thead><tr><th>Term</th><th class="num">Units</th><th class="num">GWA</th></tr></thead>
        <tbody>${history.map((h) => `<tr><td>${esc(h.label)}</td><td class="num">${h.units}</td><td class="num">${h.gwa ?? "n/a"}</td></tr>`).join("")}</tbody>
      </table>` : `<p class="empty-note">No records yet. Open the record to enroll this student in courses.</p>`}
    </div>
    <div class="sheet-foot">
      <button type="button" class="btn ghost" data-act="edit">${icon("edit")}Edit</button>
      <button type="button" class="btn ghost danger" data-act="delete">${icon("trash")}Delete</button>
      <button type="button" class="btn primary" data-act="record">${icon("records")}Open record${term ? "" : ""}</button>
    </div>`;
  profileDialog.dataset.id = s.id;
  profileDialog.dataset.json = JSON.stringify(s);
  if (!profileDialog.open) profileDialog.showModal();
}

profileDialog.addEventListener("click", async (e) => {
  const act = e.target.closest("button[data-act]")?.dataset.act;
  if (!act) return;
  const s = JSON.parse(profileDialog.dataset.json);
  if (act === "close") return profileDialog.close();
  if (act === "edit") { profileDialog.close(); return openStudentDialog(s); }
  if (act === "delete") {
    if (await deleteStudent(s)) profileDialog.close();
    return;
  }
  if (act === "record") {
    profileDialog.close();
    await showPage("records");
    openRecordEditor(s.id);
  }
});

// ---------------------------------------------------------------- department suggestions on the form
async function loadDepartmentList() {
  try {
    const depts = await api("/departments");
    $("#dept-list").innerHTML = depts.map((d) => `<option value="${esc(d)}"></option>`).join("");
  } catch (err) { /* the list is only a convenience */ }
}

// ---------------------------------------------------------------- student form (add + edit)
const studentDialog = $("#student-dialog");
const studentForm = $("#student-form");
let editingStudentId = null;

function openStudentDialog(student = null) {
  editingStudentId = student ? student.id : null;
  $("#student-dialog-title").textContent = student ? "Edit student" : "New student";
  studentForm.reset();
  $(".form-error", studentForm).textContent = "";
  applyConfig({});   // refreshes the program list, dropping a program that was only added for an older student
  if (student) {
    if (!state.programs.includes(student.program)) {   // an older student whose program is not in config.py
      studentForm.elements.program.insertAdjacentHTML("beforeend", `<option>${esc(student.program)}</option>`);
    }
    for (const [key, value] of Object.entries(student)) {
      if (studentForm.elements[key]) studentForm.elements[key].value = value ?? "";
    }
  } else {
    studentForm.elements.department.value = state.collegeName;
  }
  studentDialog.showModal();
}
$("#new-student").addEventListener("click", () => openStudentDialog());

studentForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(studentForm));
  try {
    if (editingStudentId) {
      await api(`/students/${editingStudentId}`, { method: "PUT", body });
      toast("Student updated.");
    } else {
      await api("/students", { method: "POST", body });
      toast("Student added.");
    }
    studentDialog.close();
    await loadDepartmentList();
    await loadStudents();
  } catch (err) {
    $(".form-error", studentForm).textContent = err.message;
  }
});
