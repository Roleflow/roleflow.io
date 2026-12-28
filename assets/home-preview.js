(function () {
  var root = document.getElementById("product-preview");
  if (!root) return;
  var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
  var panels = Array.prototype.slice.call(root.querySelectorAll('[role="tabpanel"]'));
  if (!tabs.length || !panels.length) return;

  function show(next) {
    tabs.forEach(function (tab) {
      var on = tab === next;
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
    });
    panels.forEach(function (panel) {
      var on = panel.getAttribute("aria-labelledby") === next.id;
      panel.hidden = !on;
      panel.classList.toggle("is-on", on);
    });
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener("click", function () {
      show(tab);
    });
    tab.addEventListener("keydown", function (event) {
      var dir = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1
        : 0;
      if (!dir) return;
      event.preventDefault();
      var target = tabs[(index + dir + tabs.length) % tabs.length];
      show(target);
      target.focus();
    });
  });
})();
