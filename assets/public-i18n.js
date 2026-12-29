(function () {
  var KEY = "roleflow.public.lang";
  var UNIT_SWAPS = [
    [/\/mes\b/g, "/mo"],
    [/\/año\b/g, "/yr"],
    [/\bDía\b/g, "Day"],
    [/\bEn curso\b/g, "Ongoing"],
    [/\bMes 3\+\b/g, "Month 3+"],
    [/\bMes 3\b/g, "Month 3"],
    [/\bDía 7\b/g, "Day 7"],
    [/\bAño 1\b/g, "Year 1"],
    [/(\d)\s+a\s+(\d)/g, "$1 to $2"]
  ];

  function stored() {
    try { return localStorage.getItem(KEY); } catch (_error) { return null; }
  }

  function current() {
    return stored() === "en" ? "en" : "es";
  }

  function save(lang) {
    try { localStorage.setItem(KEY, lang === "en" ? "en" : "es"); } catch (_error) { /* private mode */ }
  }

  function swapUnits(root, toEnglish) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      if (!node.parentNode || node.parentNode.closest("[data-en]")) continue;
      if (node._esValue == null) node._esValue = node.nodeValue;
      if (!toEnglish) {
        node.nodeValue = node._esValue;
        continue;
      }
      var next = node._esValue;
      UNIT_SWAPS.forEach(function (pair) {
        next = next.replace(pair[0], pair[1]);
      });
      node.nodeValue = next;
    }
  }

  function apply(lang) {
    var next = lang === "en" ? "en" : "es";
    document.documentElement.lang = next;
    document.querySelectorAll("[data-en]").forEach(function (node) {
      if (!node.hasAttribute("data-es")) node.setAttribute("data-es", node.innerHTML);
      node.innerHTML = next === "en" ? node.getAttribute("data-en") : node.getAttribute("data-es");
    });
    document.querySelectorAll("[data-en-aria]").forEach(function (node) {
      if (!node.hasAttribute("data-es-aria")) node.setAttribute("data-es-aria", node.getAttribute("aria-label") || "");
      node.setAttribute("aria-label", next === "en" ? node.getAttribute("data-en-aria") : node.getAttribute("data-es-aria"));
    });
    var title = document.querySelector("title");
    if (title) {
      if (!title.hasAttribute("data-es")) title.setAttribute("data-es", title.textContent);
      title.textContent = next === "en" ? (title.getAttribute("data-en") || title.getAttribute("data-es")) : title.getAttribute("data-es");
    }
    document.querySelectorAll("meta[data-en]").forEach(function (node) {
      if (!node.hasAttribute("data-es")) node.setAttribute("data-es", node.getAttribute("content") || "");
      node.setAttribute("content", next === "en" ? node.getAttribute("data-en") : node.getAttribute("data-es"));
    });
    swapUnits(document.body, next === "en");
    document.querySelectorAll("[data-lang-toggle]").forEach(function (button) {
      var code = button.getAttribute("data-lang-toggle");
      button.setAttribute("aria-pressed", code === next ? "true" : "false");
    });
  }

  function mount() {
    apply(current());
    document.querySelectorAll("[data-lang-toggle]").forEach(function (button) {
      button.addEventListener("click", function () {
        var next = button.getAttribute("data-lang-toggle") === "en" ? "en" : "es";
        save(next);
        apply(next);
      });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
