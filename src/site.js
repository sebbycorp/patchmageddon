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

  initCopyButtons();
  initAffectedChecks();
  initBoard();
  redirectLegacyFeedQuery();

  var form = document.querySelector("[data-filters]");
  if (!form) return;

  var section = document.querySelector("[data-generated-at]") || document;
  var search = form.querySelector("[data-search]");
  var category = form.querySelector("[data-category]");
  var project = form.querySelector("[data-project]");
  var windowSelect = form.querySelector("[data-window]");
  var patchSelect = form.querySelector("[data-patch]");
  var feed = document.getElementById("feed");
  var shown = document.querySelector("[data-shown]");
  var empty = document.querySelector("[data-empty]");
  var more = document.querySelector("[data-show-more]");
  var severity = "all";
  var pageSize = Number(section.getAttribute("data-page-size") || "0") || 0;
  var visibleLimit = pageSize || Number.POSITIVE_INFINITY;
  var generatedAt = Date.parse(section.getAttribute("data-generated-at") || "");
  var projectLock = section.getAttribute("data-project-lock") || "";
  var indexUrl = section.getAttribute("data-feed-index");
  var records = cardsFromDom();
  function cardsFromDom() {
    return Array.prototype.map.call(document.querySelectorAll("[data-advisory]"), function (card) {
      return {
        id: "",
        html: card.outerHTML,
        severity: card.getAttribute("data-severity") || "",
        projects: card.getAttribute("data-projects") || "",
        categories: card.getAttribute("data-categories") || "",
        publishedAt: card.getAttribute("data-published") || "",
        patched: card.getAttribute("data-patched") === "yes",
        search: card.getAttribute("data-search") || "",
      };
    });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function labelSeverity(value) {
    if (value === "unknown") return "Unknown";
    return value ? value.slice(0, 1).toUpperCase() + value.slice(1) : "";
  }

  function recordHtml(item) {
    var projects = (item.projects || [])
      .map(function (entry) {
        return '<a href="/projects/' + escapeHtml(entry.id) + '/">' + escapeHtml(entry.name) + "</a>";
      })
      .join("");
    var title = item.titleHtml || escapeHtml(item.title || "");
    return (
      '<li class="item" data-advisory data-severity="' +
      escapeHtml(item.severity) +
      '" data-projects="' +
      escapeHtml((item.projectIds || []).join(" ")) +
      '" data-categories="' +
      escapeHtml((item.categories || []).join(" ")) +
      '" data-published="' +
      escapeHtml(item.publishedAt) +
      '" data-patched="' +
      (item.patched ? "yes" : "no") +
      '" data-search="' +
      escapeHtml(item.search || "") +
      '"><div class="item-top"><a class="pill sev-' +
      escapeHtml(item.severity) +
      '" href="/advisories/' +
      escapeHtml(item.id) +
      '/">' +
      escapeHtml(labelSeverity(item.severity)) +
      '</a><time class="when" datetime="' +
      escapeHtml(item.publishedAt) +
      '">' +
      escapeHtml(item.publishedLabel || "") +
      '</time></div><h2><a href="/advisories/' +
      escapeHtml(item.id) +
      '/">' +
      title +
      '</a></h2><p class="item-meta">' +
      projects +
      "<span>" +
      escapeHtml(item.fixedLabel || "") +
      '</span><span class="mono">' +
      escapeHtml(item.cveOrId || item.id) +
      "</span></p></li>"
    );
  }

  function tokens(value) {
    return (value || "").split(/\s+/).filter(Boolean);
  }

  function inWindow(publishedAt, windowValue) {
    if (!windowValue || windowValue === "all") return true;
    var published = Date.parse(publishedAt);
    if (!Number.isFinite(published) || !Number.isFinite(generatedAt)) return true;
    var days = windowValue === "week" ? 7 : Number(windowValue);
    if (!Number.isFinite(days) || days <= 0) return true;
    return published >= generatedAt - days * 24 * 60 * 60 * 1000;
  }

  function matches(record) {
    var query = search ? search.value.trim().toLowerCase() : "";
    var categoryValue = category ? category.value : "all";
    var projectValue = projectLock || (project ? project.value : "all");
    var windowValue = windowSelect ? windowSelect.value : "all";
    var patchValue = patchSelect ? patchSelect.value : "all";
    if (severity !== "all" && record.severity !== severity) return false;
    if (categoryValue !== "all" && tokens(record.categories).indexOf(categoryValue) === -1) return false;
    if (projectValue !== "all" && tokens(record.projects).indexOf(projectValue) === -1) return false;
    if (query && (record.search || "").indexOf(query) === -1) return false;
    if (!inWindow(record.publishedAt, windowValue)) return false;
    if (patchValue === "patched" && !record.patched) return false;
    if (patchValue === "unpatched" && record.patched) return false;
    return true;
  }

  function readUrl() {
    var params = new URLSearchParams(window.location.search);
    if (search) search.value = params.get("q") || "";
    if (category && params.get("category")) category.value = params.get("category");
    if (project && params.get("project")) project.value = params.get("project");
    if (windowSelect && params.get("window")) windowSelect.value = params.get("window");
    if (patchSelect && params.get("patch")) patchSelect.value = params.get("patch");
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
    if (update) apply(true);
  }

  function activeFilterLabels() {
    var labels = [];
    var query = search ? search.value.trim() : "";
    if (query) labels.push('search "' + query + '"');
    if (severity !== "all") labels.push(labelSeverity(severity));
    if (category && category.value !== "all") labels.push(category.options[category.selectedIndex].text);
    if (!projectLock && project && project.value !== "all") labels.push(project.options[project.selectedIndex].text);
    if (windowSelect && windowSelect.value !== "all") labels.push(windowSelect.options[windowSelect.selectedIndex].text);
    if (patchSelect && patchSelect.value !== "all") labels.push(patchSelect.options[patchSelect.selectedIndex].text);
    return labels;
  }

  function apply(resetPage) {
    if (resetPage && pageSize) visibleLimit = pageSize;
    var matched = records.filter(matches);
    var visible = matched.slice(0, visibleLimit);
    if (feed) {
      feed.innerHTML = visible.map(function (record) { return record.html; }).join("");
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        Array.prototype.forEach.call(feed.children, function (item) {
          item.classList.add("is-fresh");
        });
      }
    }
    if (shown) {
      var total = records.length;
      shown.textContent =
        matched.length === total && visible.length === total
          ? total + (total === 1 ? " advisory" : " advisories")
          : "Showing " + visible.length + " of " + matched.length;
    }
    if (empty) {
      empty.hidden = matched.length !== 0;
      if (matched.length === 0) {
        var labels = activeFilterLabels();
        empty.textContent = labels.length
          ? "Nothing matches " + labels.join(", ") + ". Clear filters to see the full list."
          : "Nothing matches. Clear the active filters or the search box.";
      }
    }
    if (more) more.hidden = visible.length >= matched.length;
    var params = new URLSearchParams();
    var query = search ? search.value.trim().toLowerCase() : "";
    var categoryValue = category ? category.value : "all";
    var projectValue = project ? project.value : "all";
    var windowValue = windowSelect ? windowSelect.value : "all";
    var patchValue = patchSelect ? patchSelect.value : "all";
    if (query) params.set("q", query);
    if (severity !== "all") params.set("severity", severity);
    if (categoryValue !== "all") params.set("category", categoryValue);
    if (!projectLock && projectValue !== "all") params.set("project", projectValue);
    if (windowValue !== "all") params.set("window", windowValue);
    if (patchValue !== "all") params.set("patch", patchValue);
    var next = params.toString();
    var path = window.location.pathname;
    var hash = window.location.hash;
    window.history.replaceState(null, "", (next ? path + "?" + next : path) + hash);
  }

  function scrollToFeed() {
    var target = document.getElementById("feed-heading") || feed;
    if (target && target.scrollIntoView) target.scrollIntoView({ block: "start" });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    apply(true);
  });
  form.addEventListener("input", function () { apply(true); });
  form.addEventListener("change", function () { apply(true); });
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
      if (windowSelect) windowSelect.value = "all";
      if (patchSelect) patchSelect.value = "all";
      setSeverity("all", true);
      if (search) search.focus();
    });
  }
  if (more) {
    more.addEventListener("click", function () {
      visibleLimit += pageSize || 40;
      apply(false);
    });
  }

  document.addEventListener("click", function (event) {
    var target = event.target && event.target.closest ? event.target.closest("[data-feed-filter]") : null;
    if (!target) return;
    event.preventDefault();
    var kind = target.getAttribute("data-feed-filter");
    var value = target.getAttribute("data-feed-value") || "all";
    if (kind === "severity") setSeverity(value, false);
    if (kind === "category" && category) category.value = value;
    if (kind === "project" && project) project.value = value;
    if (kind === "patch" && patchSelect) patchSelect.value = value;
    apply(true);
    scrollToFeed();
  });

  function start() {
    readUrl();
    apply(false);
    if (window.location.hash === "#feed" || new URLSearchParams(window.location.search).toString()) {
      if (window.location.search) scrollToFeed();
    }
  }

  if (indexUrl) {
    fetch(indexUrl)
      .then(function (response) { return response.json(); })
      .then(function (payload) {
        records = (payload.advisories || []).map(function (item) {
          return {
            id: item.id,
            html: recordHtml(item),
            severity: item.severity,
            projects: (item.projectIds || []).join(" "),
            categories: (item.categories || []).join(" "),
            publishedAt: item.publishedAt,
            patched: Boolean(item.patched),
            search: item.search || "",
          };
        });
        if (payload.generatedAt) generatedAt = Date.parse(payload.generatedAt);
        start();
      })
      .catch(function () {
        start();
      });
  } else {
    start();
  }

  function redirectLegacyFeedQuery() {
    if (window.location.pathname !== "/" && window.location.pathname !== "") return;
    var params = new URLSearchParams(window.location.search);
    var keys = ["severity", "project", "window", "patch"];
    var hit = keys.some(function (key) { return params.has(key); });
    if (!hit && params.get("category") && !document.querySelector("[data-board]")) hit = true;
    if (!hit) return;
    if (document.querySelector("[data-board]") && !params.has("severity") && !params.has("project") && !params.has("window") && !params.has("patch")) return;
    window.location.replace("/advisories/" + window.location.search + window.location.hash);
  }

  function initBoard() {
    var board = document.querySelector("[data-board]");
    var form = document.querySelector("[data-board-filters]");
    if (!board || !form) return;
    var search = form.querySelector("[data-board-search]");
    var tiles = Array.prototype.slice.call(board.querySelectorAll("[data-board-tile]"));
    var shown = board.querySelector("[data-board-shown]");
    var empty = board.querySelector("[data-board-empty]");
    var status = "all";
    var category = "all";

    function setPressed(selector, attr, value) {
      Array.prototype.forEach.call(form.querySelectorAll(selector), function (button) {
        button.setAttribute("aria-pressed", button.getAttribute(attr) === value ? "true" : "false");
      });
    }

    function readUrl() {
      var params = new URLSearchParams(window.location.search);
      if (search) search.value = params.get("q") || "";
      var nextStatus = params.get("status") || "all";
      if (nextStatus !== "action" && nextStatus !== "clear") nextStatus = "all";
      status = nextStatus;
      category = params.get("category") || "all";
      if (!form.querySelector('[data-board-category="' + category + '"]')) category = "all";
      setPressed("[data-board-status]", "data-board-status", status);
      setPressed("[data-board-category]", "data-board-category", category);
    }

    function matches(tile) {
      var query = search ? search.value.trim().toLowerCase() : "";
      if (query && (tile.getAttribute("data-search") || "").indexOf(query) === -1) return false;
      if (status === "action" && tile.getAttribute("data-action") !== "yes") return false;
      if (status === "clear" && tile.getAttribute("data-status") !== "clear") return false;
      if (category !== "all" && tile.getAttribute("data-category") !== category) return false;
      return true;
    }

    function apply() {
      var visible = 0;
      tiles.forEach(function (tile) {
        var ok = matches(tile);
        tile.hidden = !ok;
        if (ok) visible += 1;
      });
      if (shown) shown.textContent = visible + (visible === 1 ? " project" : " projects");
      if (empty) empty.hidden = visible !== 0;
      var params = new URLSearchParams();
      var query = search ? search.value.trim() : "";
      if (query) params.set("q", query);
      if (status !== "all") params.set("status", status);
      if (category !== "all") params.set("category", category);
      var next = params.toString();
      window.history.replaceState(null, "", next ? "/?" + next : "/");
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      apply();
    });
    form.addEventListener("input", apply);
    form.addEventListener("click", function (event) {
      var target = event.target && event.target.closest ? event.target.closest("[data-board-status], [data-board-category]") : null;
      if (!target || !form.contains(target)) return;
      if (target.hasAttribute("data-board-status")) {
        status = target.getAttribute("data-board-status") || "all";
        setPressed("[data-board-status]", "data-board-status", status);
      }
      if (target.hasAttribute("data-board-category")) {
        category = target.getAttribute("data-board-category") || "all";
        setPressed("[data-board-category]", "data-board-category", category);
      }
      apply();
    });
    readUrl();
    apply();
  }

  function initCopyButtons() {
    document.addEventListener("click", function (event) {
      var button = event.target && event.target.closest ? event.target.closest("[data-copy]") : null;
      if (!button) return;
      event.preventDefault();
      event.stopPropagation();
      var value = button.getAttribute("data-copy") || "";
      var label = button.querySelector("span");
      function done() {
        button.classList.add("is-copied");
        if (label) label.textContent = "Copied";
        window.setTimeout(function () {
          button.classList.remove("is-copied");
          if (label) label.textContent = "Copy";
        }, 1400);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(done).catch(function () { fallbackCopy(value, done); });
      } else {
        fallbackCopy(value, done);
      }
    });
  }

  function fallbackCopy(value, done) {
    var area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    try { document.execCommand("copy"); } catch (error) { /* Clipboard can be blocked. */ }
    document.body.removeChild(area);
    done();
  }

  function initAffectedChecks() {
    var panels = document.querySelectorAll("[data-affected-check]");
    Array.prototype.forEach.call(panels, function (panel) {
      var input = panel.querySelector("[data-version-input]");
      var result = panel.querySelector("[data-version-result]");
      var dataNode = panel.querySelector("[data-affected-data]");
      if (!input || !result || !dataNode) return;
      var rows = [];
      try { rows = JSON.parse(dataNode.textContent || "[]"); } catch (error) { rows = []; }
      function run() {
        var version = input.value.trim();
        if (!version) {
          result.hidden = true;
          result.textContent = "";
          return;
        }
        var outcome = evaluateAffected(version, rows);
        result.hidden = false;
        result.setAttribute("data-status", outcome.status);
        result.textContent = outcome.message;
      }
      input.addEventListener("input", run);
    });
  }

  function evaluateAffected(version, rows) {
    if (!parseVersion(version)) {
      return { status: "unknown", message: "That version could not be parsed. Use a release like 0.36.0 or v1.8.0." };
    }
    if (!rows.length) {
      return { status: "unknown", message: "No affected package rows are listed for this check." };
    }
    var sawAffected = false;
    var sawUnknown = false;
    var sawNoFix = false;
    var sawUnparsed = false;
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i];
      var range = normalizeRange(row.vulnerableRange);
      var fixed = row.fixedVersion ? String(row.fixedVersion).trim() : "";
      if (!fixed) sawNoFix = true;
      if (fixed && compareVersions(version, fixed) >= 0) continue;
      if (!range) {
        if (fixed) sawAffected = true;
        else sawUnknown = true;
        continue;
      }
      if (/^all versions\b/i.test(range)) {
        sawAffected = true;
        continue;
      }
      var clauses = parseRange(range);
      if (!clauses) {
        sawUnparsed = true;
        sawUnknown = true;
        continue;
      }
      var matched = true;
      for (var c = 0; c < clauses.length; c += 1) {
        if (!matchesClause(version, clauses[c])) matched = false;
      }
      if (matched) sawAffected = true;
    }
    if (sawAffected) {
      return {
        status: "affected",
        message: sawNoFix
          ? "This version is affected. No fix is listed for at least one matching advisory."
          : "This version is affected.",
      };
    }
    if (sawUnparsed) {
      return { status: "unknown", message: "The affected range could not be parsed, so this version cannot be checked automatically." };
    }
    if (sawUnknown) {
      return { status: "unknown", message: "This advisory does not list a range that can be checked." };
    }
    return { status: "not-affected", message: "This version is not affected." };
  }

  function normalizeRange(value) {
    if (!value) return null;
    var text = String(value).trim();
    if (!text) return null;
    text = text.replace(/>\s+=/g, ">=").replace(/<\s+=/g, "<=").replace(/=\s+=/g, "==");
    text = text.replace(/(<=|>=|==|<|>)(?=[0-9A-Za-z])/g, "$1 ");
    text = text.replace(/\s*,\s*/g, ", ").replace(/\s+/g, " ").trim();
    return text;
  }

  function parseVersion(value) {
    var trimmed = String(value || "").trim();
    if (!trimmed) return null;
    var stripped = trimmed.replace(/^[vV]/, "");
    var match = /^(\d+(?:\.\d+)*)(?:[-_.]?(dev|a|alpha|b|beta|rc|c|pre|preview)[-_.]?(\d+)?)?(?:[-_.]?(post|r|rev)[-_.]?(\d+)?)?/i.exec(stripped);
    if (!match) return null;
    var release = match[1].split(".").map(function (part) { return Number(part); });
    var preKind = normalizePre(match[2] || null);
    return {
      release: release,
      pre: preKind ? { kind: preKind, n: match[3] ? Number(match[3]) : 0 } : null,
      post: match[4] ? (match[5] ? Number(match[5]) : 0) : null,
    };
  }

  function compareVersions(left, right) {
    var a = parseVersion(left);
    var b = parseVersion(right);
    if (!a || !b) return !a && !b ? String(left).localeCompare(String(right)) : a ? 1 : -1;
    var len = Math.max(a.release.length, b.release.length);
    for (var i = 0; i < len; i += 1) {
      var delta = (a.release[i] || 0) - (b.release[i] || 0);
      if (delta !== 0) return delta < 0 ? -1 : 1;
    }
    var pre = comparePre(a, b);
    if (pre !== 0) return pre;
    var postDelta = (a.post || 0) - (b.post || 0);
    return postDelta === 0 ? 0 : postDelta < 0 ? -1 : 1;
  }

  function comparePre(a, b) {
    var rank = { dev: 0, a: 1, b: 2, rc: 3 };
    if (!a.pre && !b.pre) return 0;
    if (!a.pre && b.pre) return 1;
    if (a.pre && !b.pre) return -1;
    var delta = rank[a.pre.kind] - rank[b.pre.kind];
    if (delta !== 0) return delta < 0 ? -1 : 1;
    return a.pre.n === b.pre.n ? 0 : a.pre.n < b.pre.n ? -1 : 1;
  }

  function normalizePre(value) {
    if (!value) return null;
    var folded = String(value).toLowerCase();
    if (folded === "dev") return "dev";
    if (folded === "a" || folded === "alpha") return "a";
    if (folded === "b" || folded === "beta") return "b";
    if (folded === "rc" || folded === "c" || folded === "pre" || folded === "preview") return "rc";
    return null;
  }

  function parseRange(range) {
    var parts = range.split(",").map(function (part) { return part.trim(); }).filter(Boolean);
    if (!parts.length) return null;
    var clauses = [];
    for (var i = 0; i < parts.length; i += 1) {
      var match = /^(<=|>=|<|>|=|==)?\s*(.+)$/.exec(parts[i]);
      if (!match) return null;
      var op = match[1] === "==" ? "=" : (match[1] || "=");
      var version = (match[2] || "").trim();
      if (!parseVersion(version)) return null;
      clauses.push({ op: op, version: version });
    }
    return clauses;
  }

  function matchesClause(version, clause) {
    var cmp = compareVersions(version, clause.version);
    if (clause.op === "<") return cmp < 0;
    if (clause.op === "<=") return cmp <= 0;
    if (clause.op === ">") return cmp > 0;
    if (clause.op === ">=") return cmp >= 0;
    return cmp === 0;
  }
})();
