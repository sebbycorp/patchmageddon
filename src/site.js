(function () {
  var root = document.documentElement;
  var toggle = document.querySelector("[data-theme-toggle]");

  function currentTheme() {
    return root.getAttribute("data-theme") === "light" ? "light" : "dark";
  }

  function syncToggle() {
    if (!toggle) return;
    var dark = currentTheme() === "dark";
    toggle.setAttribute("aria-label", dark ? "Use light theme" : "Use dark theme");
  }

  if (toggle) {
    syncToggle();
    toggle.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try {
        localStorage.setItem("theme", next);
      } catch (error) {
        /* Storage can be blocked. The toggle still changes this page. */
      }
      syncToggle();
    });
  }

  var form = document.querySelector("[data-filters]");
  if (!form) return;

  var search = form.querySelector("[data-search]");
  var category = form.querySelector("[data-category]");
  var project = form.querySelector("[data-project]");
  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-advisory]"));
  var shown = document.querySelector("[data-shown]");
  var empty = document.querySelector("[data-empty]");
  var severity = "all";

  function readUrl() {
    var params = new URLSearchParams(window.location.search);
    if (search) search.value = params.get("q") || "";
    if (category && params.get("category")) category.value = params.get("category");
    if (project && params.get("project")) project.value = params.get("project");
    var requested = params.get("severity") || "all";
    setSeverity(requested, false);
  }

  function setSeverity(next, update) {
    var match = form.querySelector('[data-severity-value="' + next + '"]');
    if (!match) next = "all";
    severity = next;
    var buttons = form.querySelectorAll("[data-severity-value]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.setAttribute("aria-pressed", button.getAttribute("data-severity-value") === severity ? "true" : "false");
    });
    if (update) apply();
  }

  function tokens(value) {
    return (value || "").split(/\s+/).filter(Boolean);
  }

  function apply() {
    var query = search ? search.value.trim().toLowerCase() : "";
    var categoryValue = category ? category.value : "all";
    var projectValue = project ? project.value : "all";
    var visible = 0;
    cards.forEach(function (card) {
      var ok = true;
      if (severity !== "all" && card.getAttribute("data-severity") !== severity) ok = false;
      if (ok && categoryValue !== "all" && tokens(card.getAttribute("data-categories")).indexOf(categoryValue) === -1) ok = false;
      if (ok && projectValue !== "all" && tokens(card.getAttribute("data-projects")).indexOf(projectValue) === -1) ok = false;
      if (ok && query && (card.getAttribute("data-search") || "").indexOf(query) === -1) ok = false;
      card.hidden = !ok;
      if (ok) visible += 1;
    });
    if (shown) {
      shown.textContent = visible === cards.length ? cards.length + " advisories" : "Showing " + visible + " of " + cards.length;
    }
    if (empty) empty.hidden = visible !== 0;
    var params = new URLSearchParams();
    if (query) params.set("q", query);
    if (severity !== "all") params.set("severity", severity);
    if (categoryValue !== "all") params.set("category", categoryValue);
    if (projectValue !== "all") params.set("project", projectValue);
    var next = params.toString();
    var path = window.location.pathname;
    window.history.replaceState(null, "", next ? path + "?" + next : path);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    apply();
  });
  form.addEventListener("input", apply);
  form.addEventListener("change", apply);
  form.addEventListener("click", function (event) {
    var target = event.target && event.target.closest ? event.target : event.target && event.target.parentElement;
    if (!target || !target.closest) return;
    var button = target.closest("[data-severity-value]");
    if (!button || !form.contains(button)) return;
    setSeverity(button.getAttribute("data-severity-value"), true);
  });
  var clear = form.querySelector("[data-clear]");
  if (clear) {
    clear.addEventListener("click", function () {
      if (search) search.value = "";
      if (category) category.value = "all";
      if (project) project.value = "all";
      setSeverity("all", true);
      if (search) search.focus();
    });
  }

  readUrl();
  apply();
})();
