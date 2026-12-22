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
      escapeHtml(item.title) +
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
    if (empty) empty.hidden = matched.length !== 0;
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

  initSwarm();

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

  function initSwarm() {
    var canvas = document.getElementById("swarm");
    var dataNode = document.getElementById("swarm-data");
    var tip = document.querySelector("[data-swarm-tip]");
    if (!canvas || !dataNode || !canvas.getContext) return;
    var payload;
    try {
      payload = JSON.parse(dataNode.textContent || "{}");
    } catch (error) {
      return;
    }
    var nodes = (payload.nodes || []).filter(function (node) { return node && node.id; });
    if (!nodes.length) return;
    var ctx = canvas.getContext("2d");
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var hover = -1;
    var points = [];
    var startAt = performance.now();

    function colors() {
      var styles = getComputedStyle(root);
      return {
        cyan: styles.getPropertyValue("--cyan").trim() || "#5ee7ff",
        ice: styles.getPropertyValue("--ice").trim() || "#9ad8ff",
        amber: styles.getPropertyValue("--amber").trim() || "#f5c16c",
        teal: styles.getPropertyValue("--teal").trim() || "#5eead4",
        peri: styles.getPropertyValue("--peri").trim() || "#a5b4fc",
        text: styles.getPropertyValue("--text-secondary").trim() || "#a9c0d6",
      };
    }

    function severityColor(severity, palette) {
      if (severity === "critical" || severity === "high") return palette.amber;
      if (severity === "medium") return palette.ice;
      if (severity === "low") return palette.teal;
      return palette.peri;
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * ratio));
      canvas.height = Math.max(1, Math.floor(rect.height * ratio));
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }

    function layout(time) {
      var rect = canvas.getBoundingClientRect();
      var cx = rect.width / 2;
      var cy = rect.height / 2;
      var spin = reduce ? 0 : time * 0.00012;
      points = nodes.map(function (node, index) {
        var ring = 0.28 + (index % 5) * 0.11;
        var angle = spin + (index / nodes.length) * Math.PI * 2 + (index % 2) * 0.18;
        var radius = Math.min(rect.width, rect.height) * ring;
        var wobble = reduce ? 0 : Math.sin(time * 0.001 + index) * 4;
        return {
          node: node,
          x: cx + Math.cos(angle) * (radius + wobble),
          y: cy + Math.sin(angle * 1.08) * (radius * 0.72 + wobble),
          r: node.count > 0 ? 4.2 + Math.min(5, node.count / 8) : 2.6,
        };
      });
      return { cx: cx, cy: cy, w: rect.width, h: rect.height };
    }

    function draw(time) {
      var palette = colors();
      var box = layout(time - startAt);
      ctx.clearRect(0, 0, box.w, box.h);
      var glow = ctx.createRadialGradient(box.cx, box.cy, 4, box.cx, box.cy, Math.min(box.w, box.h) * 0.28);
      glow.addColorStop(0, "rgba(232, 248, 255, 0.55)");
      glow.addColorStop(0.18, "rgba(94, 231, 255, 0.28)");
      glow.addColorStop(1, "rgba(94, 231, 255, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(box.cx, box.cy, Math.min(box.w, box.h) * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(box.cx, box.cy);
      for (var arm = 0; arm < 28; arm += 1) {
        ctx.beginPath();
        ctx.strokeStyle = palette.cyan;
        ctx.globalAlpha = 0.1 + (arm % 4) * 0.035;
        ctx.lineWidth = arm % 5 === 0 ? 1.4 : 1;
        for (var t = 0; t < 56; t += 1) {
          var a = (reduce ? 0 : time * 0.00028) + arm * 0.224 + t * 0.11;
          var rad = 6 + t * 2.7;
          var x = Math.cos(a) * rad;
          var y = Math.sin(a) * rad * 0.62;
          if (t === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      points.forEach(function (point, index) {
        ctx.beginPath();
        ctx.moveTo(box.cx, box.cy);
        ctx.quadraticCurveTo((box.cx + point.x) / 2 + 12, (box.cy + point.y) / 2 - 10, point.x, point.y);
        ctx.strokeStyle = severityColor(point.node.severity, palette);
        ctx.globalAlpha = point.node.count > 0 ? 0.28 : 0.1;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = severityColor(point.node.severity, palette);
        ctx.globalAlpha = point.node.count > 0 ? 0.95 : 0.35;
        ctx.arc(point.x, point.y, hover === index ? point.r + 1.6 : point.r, 0, Math.PI * 2);
        ctx.fill();
        if (point.node.count > 0) {
          ctx.beginPath();
          ctx.strokeStyle = palette.cyan;
          ctx.globalAlpha = 0.35;
          ctx.arc(point.x, point.y, point.r + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (point.node.count > 0 && index < 6) {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = palette.text;
          ctx.font = "11px Plus Jakarta Sans, sans-serif";
          var label = point.node.name;
          var labelW = ctx.measureText(label).width;
          var labelX = point.x > box.w * 0.5 ? point.x - point.r - 6 - labelW : point.x + point.r + 6;
          if (labelX + labelW > box.w - 10) labelX = Math.max(8, box.w - 10 - labelW);
          if (labelX < 8) labelX = 8;
          var labelY = Math.min(box.h - 8, Math.max(14, point.y + 3));
          ctx.fillText(label, labelX, labelY);
        }
      });
      ctx.globalAlpha = 1;
      if (!reduce) requestAnimationFrame(draw);
    }

    function hit(event) {
      var rect = canvas.getBoundingClientRect();
      var x = event.clientX - rect.left;
      var y = event.clientY - rect.top;
      var found = -1;
      points.forEach(function (point, index) {
        var dx = point.x - x;
        var dy = point.y - y;
        if (dx * dx + dy * dy <= (point.r + 8) * (point.r + 8)) found = index;
      });
      return found;
    }

    function showTip(index, event) {
      if (!tip) return;
      if (index < 0) {
        tip.hidden = true;
        return;
      }
      var node = points[index].node;
      tip.hidden = false;
      tip.textContent = node.name + " · " + node.count + (node.count === 1 ? " advisory" : " advisories") + (node.count ? " · " + node.severity : "");
    }

    canvas.addEventListener("mousemove", function (event) {
      hover = hit(event);
      canvas.classList.toggle("is-hot", hover >= 0);
      showTip(hover, event);
      if (reduce) draw(performance.now());
    });
    canvas.addEventListener("mouseleave", function () {
      hover = -1;
      if (tip) tip.hidden = true;
      if (reduce) draw(performance.now());
    });
    canvas.addEventListener("click", function (event) {
      var index = hit(event);
      if (index < 0) return;
      var node = points[index].node;
      if (project) project.value = node.id;
      apply(true);
      scrollToFeed();
    });

    resize();
    draw(performance.now());
    window.addEventListener("resize", function () {
      resize();
      if (reduce) draw(performance.now());
    });
  }
})();
