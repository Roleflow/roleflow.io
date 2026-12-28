(function () {
  "use strict";

  function config() {
    return window.ROLEFLOW_SUPABASE || {};
  }

  function paymentLink(plan) {
    var links = window.PLAN_PAYMENT_LINKS || {};
    var href = String(links[plan] || "").trim();
    return /^https:\/\//.test(href) ? href : "";
  }

  function setStatus(button, text) {
    var note = button.parentNode && button.parentNode.querySelector("[data-checkout-status]");
    if (note) note.textContent = text || "";
  }

  async function openCheckout(button) {
    var plan = button.getAttribute("data-plan");
    var link = paymentLink(plan);
    if (link) {
      window.location.href = link;
      return;
    }
    var supabase = config();
    if (!supabase.SUPABASE_URL || !supabase.SUPABASE_ANON_KEY) {
      setStatus(button, "Checkout is not configured yet. Apply to work together.");
      return;
    }
    button.disabled = true;
    setStatus(button, "Opening checkout…");
    try {
      var response = await fetch(supabase.SUPABASE_URL + "/functions/v1/plan-checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabase.SUPABASE_ANON_KEY,
          Authorization: "Bearer " + supabase.SUPABASE_ANON_KEY
        },
        body: JSON.stringify({ plan: plan })
      });
      var payload = await response.json().catch(function () { return {}; });
      if (payload && payload.ok && payload.url) {
        window.location.href = payload.url;
        return;
      }
      setStatus(button, (payload && payload.error) || "Checkout is not available right now. Apply to work together.");
    } catch (_error) {
      setStatus(button, "Checkout is not available right now. Apply to work together.");
    }
    button.disabled = false;
  }

  document.querySelectorAll("[data-plan-checkout]").forEach(function (button) {
    button.addEventListener("click", function () {
      openCheckout(button);
    });
  });
})();
