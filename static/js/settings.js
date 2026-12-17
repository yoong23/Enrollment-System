"use strict";
// Settings page: admin name and password.

// ---------------------------------------------------------------- Settings: name and password
$("#profile-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  try {
    const result = await api("/profile", { method: "PUT", body: Object.fromEntries(new FormData(form)) });
    state.user = result.user;
    $("#whoami").textContent = result.user;
    $(".form-error", form).textContent = "";
    toast("Name saved.");
  } catch (err) {
    $(".form-error", form).textContent = err.message;
  }
});

$("#password-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const values = Object.fromEntries(new FormData(form));
  const error = $(".form-error", form);
  if (values.new !== values.confirm) { error.textContent = "The new passwords don't match."; return; }
  try {
    await api("/password", { method: "POST", body: { current: values.current, new: values.new } });
    form.reset();
    error.textContent = "";
    toast("Password changed.");
  } catch (err) {
    error.textContent = err.message;
  }
});
