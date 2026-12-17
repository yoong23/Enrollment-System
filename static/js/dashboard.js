"use strict";
// Dashboard page: the summary of everything for the chosen term.

async function loadDashboard() {
  let d;
  try {
    d = await api("/dashboard?" + termQuery());
  } catch (err) {
    $("#kpis").innerHTML = `<p class="muted">Could not load the dashboard: ${esc(err.message)}</p>`;
    return inlineError("#group-table tbody", 7, err);
  }
  state.dash = d;
  const t = d.totals;

  const hour = new Date().getHours();
  $("#hero-greeting").textContent = `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}, ${state.user}`;
  $("#hero-sub").textContent = `${state.collegeName}${d.term ? " | " + d.term.label : ""}`;

  const kpi = (tone, ic, k, v, s = "") => `
    <article class="kpi">
      <span class="kpi-ic tone-${tone}">${icon(ic)}</span>
      <div><p class="kpi-k">${k}</p><p class="kpi-v">${v}</p>${s ? `<p class="kpi-s">${s}</p>` : ""}</div>
    </article>`;
  $("#kpis").innerHTML =
    kpi("indigo", "users", "Students on the roll", t.on_roll, `${t.enrolled} enrolled this term`) +
    kpi("teal", "usercheck", "Students enrolled", t.enrolled, t.on_roll ? `${Math.round((t.enrolled / t.on_roll) * 100)}% of the roll` : "No students yet") +
    kpi("violet", "book", "Courses offered", d.courses, esc(state.collegeShort) + " course offerings") +
    kpi("amber", "layers", "Units carried", t.units, "All enrolled students") +
    kpi("rose", "trend", "Average GWA", t.avg_gwa ?? "n/a", "1.00 is highest") +
    kpi("green", "wallet", "Tuition assessed", peso.format(t.tuition), "Including miscellaneous fee");

  // Regular / irregular donut
  const total = t.regular + t.irregular;
  $("#status-body").innerHTML = `
    <div class="donut ${total ? "" : "empty"}" style="--p:${total ? Math.round((t.regular / total) * 100) : 0}" role="img"
         aria-label="${t.regular} regular, ${t.irregular} irregular">
      <div class="donut-in"><b>${total}</b><span>enrolled</span></div>
    </div>
    <ul class="legend">
      <li><i class="dot"></i>Regular <b>${t.regular}</b></li>
      <li><i class="dot irr"></i>Irregular <b>${t.irregular}</b></li>
    </ul>`;

  // Students by year level (years 1 to 4 always show, even at zero)
  const counts = new Map([1, 2, 3, 4].map((y) => [y, 0]));
  d.by_year.forEach((y) => counts.set(y.year, y.count));
  const most = Math.max(1, ...counts.values());
  $("#year-body").innerHTML = [...counts].sort((a, b) => a[0] - b[0]).map(([year, n]) => `
    <div class="bar-row"><span>Year ${year}</span><div class="bar"><i style="width:${(n / most) * 100}%"></i></div><b>${n}</b></div>`).join("");

  const person = (r, right) => `
    <li><div class="who">${avatar(r.first_name, r.last_name)}<div><strong>${esc(r.last_name)}, ${esc(r.first_name)}</strong>
      <span class="sub">${esc(r.program)}, Year ${r.year_level}</span></div></div>${right}</li>`;
  $("#top-body").innerHTML = d.top_gwa.length
    ? `<ul class="rank">${d.top_gwa.map((r) => person(r, `<span class="pill">${r.gwa.toFixed(2)}</span>`)).join("")}</ul>`
    : `<p class="empty-note">No grades have been entered for this term yet.</p>`;
  $("#recent-body").innerHTML = d.recent.length
    ? `<ul class="rank">${d.recent.map((r) => person(r, `<span class="chip">${esc(r.student_no)}</span>`)).join("")}</ul>`
    : `<p class="empty-note">No students yet. Add one on the Student page.</p>`;

  renderGroups();
}

function renderGroups() {
  if (!state.dash) return;
  const rows = state.group === "program" ? state.dash.by_program : state.dash.by_department;
  const t = state.dash.totals;
  $("#group-name").textContent = state.group;
  $("#group-th").textContent = state.group === "program" ? "Program" : "Department";
  const cells = (r) => `<td class="num">${r.enrolled}</td><td class="num">${r.regular}</td><td class="num">${r.irregular}</td>
      <td class="num">${r.units}</td><td class="num">${r.avg_gwa ?? "n/a"}</td><td class="num">${peso.format(r.tuition)}</td>`;
  $("#group-table tbody").innerHTML = rows.length
    ? rows.map((r) => `<tr><td><strong>${esc(r.name)}</strong><span class="sub">${r.on_roll} on the roll</span></td>${cells(r)}</tr>`).join("")
    : `<tr><td colspan="7" class="empty">No students yet. Add students on the Student page.</td></tr>`;
  $("#group-table tfoot").innerHTML = rows.length ? `<tr><td>All students</td>${cells(t)}</tr>` : "";
}

$(".seg").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-group]");
  if (!btn) return;
  state.group = btn.dataset.group;
  $$(".seg button").forEach((b) => b.classList.toggle("on", b === btn));
  renderGroups();
});
