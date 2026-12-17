"use strict";
// Student Records page: one record per student per term. List with filters and sorting,
// the record editor (courses, grades, assessment, printing), and the new-record form.

// ---------------------------------------------------------------- list
async function loadRecords() {
  const f = state.r;
  const params = new URLSearchParams({ q: f.q, program: f.program, year: f.year, status: f.status, has: f.has, sort_by: f.sortBy, order: f.order });
  if (state.termId) params.set("term_id", state.termId);
  let rows;
  try { rows = await api("/records?" + params); } catch (err) { return inlineError("#record-table tbody", 7, err); }
  state.records = rows;

  // Calculations for the students in this list
  const withRecord = rows.filter((r) => r.course_count > 0);
  const graded = withRecord.filter((r) => r.gwa !== null);
  const stat = (n, label) => `<div class="stat"><b>${n}</b><span>${label}</span></div>`;
  $("#record-stats").innerHTML =
    stat(`${withRecord.length} of ${rows.length}`, "Students with a record") +
    stat(withRecord.reduce((s, r) => s + r.total_units, 0), "Units carried") +
    stat(graded.length ? (graded.reduce((s, r) => s + r.gwa, 0) / graded.length).toFixed(2) : "n/a", "Average GWA") +
    stat(peso.format(withRecord.reduce((s, r) => s + r.tuition, 0)), "Tuition assessed");

  $("#record-table tbody").innerHTML = rows.length
    ? rows.map((r) => {
      const has = r.course_count > 0;
      const name = `${esc(r.first_name)} ${esc(r.last_name)}`;
      const gwa = r.gwa === null ? "n/a" : `<span class="badge ${r.gwa <= 3 ? "pass" : "fail"}">${r.gwa.toFixed(2)}</span>`;
      return `
      <tr data-id="${r.id}">
        <td><div class="who">${avatar(r.first_name, r.last_name)}<div><strong>${esc(r.last_name)}, ${esc(r.first_name)}</strong><span class="sub">${esc(r.student_no)}</span></div></div></td>
        <td><span class="chip">${esc(r.program)}</span> <span class="sub" style="display:inline">Year ${r.year_level}, ${esc(r.status)}</span></td>
        <td class="num">${has ? r.course_count : `<span class="muted">No record</span>`}</td>
        <td class="num">${has ? r.total_units : "-"}</td>
        <td class="num">${has ? gwa : "-"}</td>
        <td class="num">${has ? peso.format(r.tuition) : "-"}</td>
        <td class="num acts">${has ? `
          <button type="button" class="icon-btn" data-act="edit" title="Open record" aria-label="Open record of ${name}">${icon("edit")}</button>
          <button type="button" class="icon-btn" data-act="print" title="Print enrollment slip" aria-label="Print slip of ${name}">${icon("print")}</button>
          <button type="button" class="icon-btn danger" data-act="delete" title="Delete record" aria-label="Delete record of ${name}">${icon("trash")}</button>`
          : `<button type="button" class="btn sm primary" data-act="add">${icon("plus")}Add record</button>`}</td>
      </tr>`;
    }).join("")
    : `<tr><td colspan="7" class="empty">No students match these filters.</td></tr>`;
  $("#record-count").textContent = `${rows.length} student${rows.length === 1 ? "" : "s"} shown`;
}

let recordSearchTimer;
$("#r-search").addEventListener("input", (e) => {
  clearTimeout(recordSearchTimer);
  recordSearchTimer = setTimeout(() => { state.r.q = e.target.value; loadRecords(); }, 200);
});
[["#r-program", "program"], ["#r-year", "year"], ["#r-status", "status"], ["#r-has", "has"]].forEach(([sel, key]) =>
  $(sel).addEventListener("change", (e) => { state.r[key] = e.target.value; loadRecords(); }));
$("#r-sort").addEventListener("change", (e) => { state.r.sortBy = e.target.value; syncOrder("#r-order", state.r.sortBy, state.r.order); loadRecords(); });
$("#r-order").addEventListener("click", () => {
  state.r.order = state.r.order === "asc" ? "desc" : "asc";
  syncOrder("#r-order", state.r.sortBy, state.r.order);
  loadRecords();
});

$("#record-table tbody").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = Number(btn.closest("tr").dataset.id);
  const s = state.records.find((r) => r.id === id);
  try {
    if (btn.dataset.act === "edit") return await openRecordEditor(id);
    if (btn.dataset.act === "add") return await openNewRecord(id);
    if (btn.dataset.act === "print") {
      state.slip = await api(`/students/${id}?${termQuery()}`);
      return printSlip();
    }
    if (btn.dataset.act === "delete") {
      const term = state.terms.find((t) => t.id === state.termId);
      if (!confirm(`Delete the record of ${s.first_name} ${s.last_name} for ${term ? term.label : "this term"}? Their courses and grades in this term are removed.`)) return;
      await api(`/records/${id}?${termQuery()}`, { method: "DELETE" });
      toast("Record deleted.");
      await loadRecords();
    }
  } catch (err) { toast(err.message, true); }
});

// ---------------------------------------------------------------- record editor
const recordDialog = $("#record-dialog");

// A student can take the courses of their own program and the courses common to all programs.
const coursesFor = (program) => state.courses.filter((c) => c.program === "ALL" || c.program === program || !state.programs.includes(program));

async function openRecordEditor(id) {
  if (!state.termId) return toast("Add a term first with the New term button.", true);
  state.slipId = id;
  await refreshEditor();
  if (!recordDialog.open) recordDialog.showModal();
}

async function refreshEditor() {
  state.slip = await api(`/students/${state.slipId}?${termQuery()}`);
  renderEditor(state.slip);
}

function renderEditor({ student: s, term, enrollments, summary: m, history, cumulative, rates }) {
  const taken = new Set(enrollments.map((e) => e.course_id));
  const options = coursesFor(s.program).filter((c) => !taken.has(c.id))
    .map((c) => `<option value="${c.id}">${esc(c.code)} - ${esc(c.title)} (${c.units} units)</option>`).join("");
  const remarkClass = m.remark === "Passing" ? "pass" : m.remark === "Below passing" ? "fail" : "";

  $("#record-body").innerHTML = `
  <div class="editor">
    <div class="editor-head">
      <div class="who">${avatar(s.first_name, s.last_name, true)}
        <div>
          <h2>${esc(s.last_name)}, ${esc(s.first_name)}</h2>
          <span class="sub">${esc(s.student_no)}${term ? " | " + esc(term.label) : ""}</span>
          <div class="tags"><span class="chip">${esc(s.program)}</span><span class="chip common">Year ${s.year_level}</span><span class="badge ${esc(s.status.toLowerCase())}">${esc(s.status)}</span></div>
        </div>
      </div>
      <button type="button" class="icon-btn" data-act="close" aria-label="Close">${icon("x")}</button>
    </div>

    <div class="editor-grid">
      <div>
        <h3>Courses this term</h3>
        ${enrollments.length ? `
        <table>
          <thead><tr><th>Course</th><th class="num">Units</th><th class="num">Grade</th><th></th></tr></thead>
          <tbody>
            ${enrollments.map((e) => `
              <tr>
                <td><strong>${esc(e.code)}</strong><span class="sub">${esc(e.title)}</span></td>
                <td class="num">${e.units}</td>
                <td class="num"><input class="grade" type="number" min="1" max="5" step="0.25" value="${e.grade ?? ""}"
                    data-eid="${e.id}" placeholder="n/a" aria-label="Grade for ${esc(e.code)}"></td>
                <td class="num"><button type="button" class="icon-btn danger" data-act="drop" data-eid="${e.id}" title="Drop course" aria-label="Drop ${esc(e.code)}">${icon("trash")}</button></td>
              </tr>`).join("")}
          </tbody>
        </table>` : `<p class="empty-note">No courses in this term yet. Pick one below to enroll this student.</p>`}
        <div class="add-row">
          <select id="add-course" aria-label="Course to enroll in" ${options ? "" : "disabled"}>${options || "<option>No courses left to add</option>"}</select>
          <button type="button" class="btn primary" data-act="enroll" ${options ? "" : "disabled"}>${icon("plus")}Enroll</button>
        </div>
        <p class="limit">${m.total_units} of ${rates.max_units} units this term. Grades run from 1.00 (highest) to 5.00 (lowest).</p>
      </div>

      <div class="side-card">
        <h3>Assessment</h3>
        <dl class="assess">
          <div><dt>Tuition (${m.total_units} units x ${peso.format(rates.rate_per_unit)})</dt><dd>${peso.format(m.tuition_fee)}</dd></div>
          <div><dt>Miscellaneous fee</dt><dd>${peso.format(m.misc_fee)}</dd></div>
          <div class="total"><dt>Total due</dt><dd>${peso.format(m.total_due)}</dd></div>
        </dl>
        <p class="standing">GWA <strong>${m.gwa ?? "n/a"}</strong> <span class="badge ${remarkClass}">${esc(m.remark)}</span></p>
        ${history.length ? `<p class="limit">Cumulative GWA <strong>${cumulative.gwa ?? "n/a"}</strong>. Units earned: ${cumulative.units_earned} of ${cumulative.units_taken} taken.</p>` : ""}
      </div>
    </div>

    <div class="editor-foot">
      <button type="button" class="btn ghost" data-act="print">${icon("print")}Print slip</button>
      <button type="button" class="btn primary" data-act="close">Done</button>
    </div>
  </div>`;
}

recordDialog.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  try {
    if (btn.dataset.act === "close") return recordDialog.close();
    if (btn.dataset.act === "print") return printSlip();
    if (btn.dataset.act === "enroll") {
      await api(`/students/${state.slipId}/enrollments`, { method: "POST", body: { course_id: Number($("#add-course").value), term_id: state.termId } });
      toast("Course added.");
    }
    if (btn.dataset.act === "drop") {
      await api(`/enrollments/${btn.dataset.eid}`, { method: "DELETE" });
      toast("Course dropped.");
    }
    await refreshEditor();
  } catch (err) { toast(err.message, true); }
});

recordDialog.addEventListener("change", async (e) => {
  if (!e.target.matches("input.grade")) return;
  try {
    await api(`/enrollments/${e.target.dataset.eid}`, { method: "PUT", body: { grade: e.target.value } });
    toast("Grade saved.");
  } catch (err) { toast(err.message, true); }
  await refreshEditor();
});

// The list behind the editor shows the new totals as soon as the editor closes.
recordDialog.addEventListener("close", () => { if (state.page === "records") loadRecords(); });

// ---------------------------------------------------------------- print the enrollment slip
function printSlip() {
  const { student: s, term, enrollments, summary: m, rates } = state.slip;
  if (!enrollments.length) return toast("Enroll the student in at least one course before printing.", true);
  const printed = new Date().toLocaleDateString("en-PH", { dateStyle: "long" });
  $("#print-sheet").innerHTML = `
    <h1>${esc(state.schoolName)}</h1>
    <h2>Enrollment Slip</h2>
    <p class="print-meta">${esc(term ? term.label : "")} | Printed ${esc(printed)}</p>
    <table class="print-info">
      <tr><th>Student no.</th><td>${esc(s.student_no)}</td><th>Program</th><td>${esc(s.program)}</td></tr>
      <tr><th>Name</th><td>${esc(s.last_name)}, ${esc(s.first_name)}</td><th>Year level</th><td>${s.year_level} (${esc(s.status)})</td></tr>
    </table>
    <table class="print-courses">
      <thead><tr><th>Code</th><th>Course title</th><th class="num">Units</th></tr></thead>
      <tbody>${enrollments.map((e) => `<tr><td>${esc(e.code)}</td><td>${esc(e.title)}</td><td class="num">${e.units}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td colspan="2">Total units</td><td class="num">${m.total_units}</td></tr></tfoot>
    </table>
    <table class="print-fees">
      <tr><td>Tuition (${m.total_units} units x ${peso.format(rates.rate_per_unit)})</td><td class="num">${peso.format(m.tuition_fee)}</td></tr>
      <tr><td>Miscellaneous fee</td><td class="num">${peso.format(m.misc_fee)}</td></tr>
      <tr class="grand"><td>Total due</td><td class="num">${peso.format(m.total_due)}</td></tr>
    </table>
    <div class="print-signs"><div>Student signature</div><div>Registrar</div></div>`;
  window.print();
}

// ---------------------------------------------------------------- new record
const newRecDialog = $("#newrec-dialog");
const newRecForm = $("#newrec-form");
let newRecStudents = [];

async function openNewRecord(studentId = null) {
  if (!state.termId) return toast("Add a term first with the New term button on the Student Records page.", true);
  try {
    state.courses = await api("/courses");
    newRecStudents = await api("/records?" + new URLSearchParams({ term_id: state.termId, has: "none", sort_by: "name" }));
  } catch (err) { return toast(err.message, true); }
  if (!newRecStudents.length) return toast("Every student already has a record in this term, or there are no students yet.", true);

  const term = state.terms.find((t) => t.id === state.termId);
  $("#newrec-title").textContent = `New record${term ? " for " + term.label : ""}`;
  $("#newrec-student").innerHTML = newRecStudents.map((s) =>
    `<option value="${s.id}">${esc(s.last_name)}, ${esc(s.first_name)} (${esc(s.student_no)})</option>`).join("");
  if (studentId && newRecStudents.some((s) => s.id === studentId)) $("#newrec-student").value = studentId;
  $(".form-error", newRecForm).textContent = "";
  renderNewRecCourses();
  newRecDialog.showModal();
}

function renderNewRecCourses() {
  const student = newRecStudents.find((s) => s.id === Number($("#newrec-student").value));
  const list = student ? coursesFor(student.program) : [];
  $("#newrec-courses").innerHTML = list.length
    ? list.map((c) => `
      <label class="course-opt"><input type="checkbox" name="course" value="${c.id}" data-units="${c.units}">
        <span><strong>${esc(c.code)}</strong> ${esc(c.title)}</span><small>${c.units} units</small></label>`).join("")
    : `<p class="empty-note">No courses are offered for this program yet. Add some on the Courses page.</p>`;
  updateNewRecUnits();
}

function updateNewRecUnits() {
  const units = $$("input[name=course]:checked", newRecForm).reduce((sum, box) => sum + Number(box.dataset.units), 0);
  $("#newrec-units").textContent = `${units} of ${state.maxUnits} units selected.`;
}

$("#new-record").addEventListener("click", () => openNewRecord());
$("#newrec-student").addEventListener("change", renderNewRecCourses);
$("#newrec-courses").addEventListener("change", updateNewRecUnits);

newRecForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const ids = $$("input[name=course]:checked", newRecForm).map((box) => Number(box.value));
  try {
    await api("/records", { method: "POST", body: { student_id: Number($("#newrec-student").value), term_id: state.termId, course_ids: ids } });
    newRecDialog.close();
    toast("Record added.");
    if (state.page === "records") await loadRecords(); else await loadPage(state.page);
  } catch (err) {
    $(".form-error", newRecForm).textContent = err.message;
  }
});
