(() => {
  const cfg = window.WEDDING_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const set = (id, value) => { if ($(id) && value) $(id).textContent = value; };

  set("partner-one", cfg.partnerOne);
  set("partner-two", cfg.partnerTwo);
  set("monogram", cfg.monogram);
  set("footer-mark", cfg.monogram);
  set("hero-date", cfg.dateDisplay);
  set("save-date", cfg.dateLong);
  set("rsvp-deadline", cfg.rsvpDeadline);
  set("hero-eyebrow", cfg.heroEyebrow);
  set("footer-names", `${cfg.partnerOne || ""} & ${cfg.partnerTwo || ""}`.toUpperCase());
  if ($("map-link")) $("map-link").href = cfg.mapUrl || "#";

  if (Array.isArray(cfg.events) && cfg.events.length) {
    $("event-list").innerHTML = cfg.events.map((event, i) => `
      <article class="event">
        <span class="event-number">${String(i + 1).padStart(2, "0")}</span>
        <div><h3>${escapeHtml(event.name)}</h3><p>${escapeHtml(event.date)}</p><p class="venue">${escapeHtml(event.venue)}</p></div>
      </article>`).join("");
    const checks = cfg.events.map(e => `<label class="choice"><input type="checkbox" name="events" value="${escapeAttr(e.name)}"> ${escapeHtml(e.name)}</label>`).join("");
    document.querySelector(".stacked").innerHTML = checks;
  }

  const form = $("rsvp-form");
  const status = $("form-status");
  const panel = $("family-panel");
  const codeInput = $("invite-code");
  let verifiedFamily = null;

  const showStatus = (message, kind = "") => {
    status.textContent = message;
    status.className = `form-status ${kind}`;
  };

  $("check-code").addEventListener("click", async () => {
    const code = codeInput.value.trim();
    if (!code) return showStatus("Please enter your family invitation code.", "error");
    if (!cfg.appsScriptUrl) return showStatus("The RSVP service has not been connected yet. Please try again later.", "error");
    showStatus("Checking your invitation…");
    const callbackName = "weddingCallback_" + Math.random().toString(36).slice(2);
    const script = document.createElement("script");
    const url = new URL(cfg.appsScriptUrl);
    url.searchParams.set("action", "verify");
    url.searchParams.set("code", code);
    url.searchParams.set("callback", callbackName);
    const cleanup = () => { delete window[callbackName]; script.remove(); };
    const timeout = window.setTimeout(() => {
      cleanup();
      showStatus("We couldn't verify your invitation right now. Please try again.", "error");
    }, 12000);
    window[callbackName] = (result) => {
      window.clearTimeout(timeout);
      cleanup();
      if (!result.ok) {
        verifiedFamily = null;
        panel.hidden = true;
        return showStatus(result.message || "We couldn't find that invitation code. Please check it and try again.", "error");
      }
      verifiedFamily = result.family;
      $("family-name").textContent = result.family.name;
      $("guest-count").innerHTML = Array.from({length: result.family.maxGuests}, (_, i) =>
        `<option value="${i + 1}">${i + 1}</option>`).join("");
      $("guest-limit").textContent = `Your invitation is reserved for up to ${result.family.maxGuests} guest(s).`;
      panel.hidden = false;
      showStatus("Invitation verified. Please complete your RSVP.", "success");
    };
    script.onerror = () => {
      window.clearTimeout(timeout); cleanup();
      showStatus("We couldn't verify your invitation right now. Please try again.", "error");
    };
    script.src = url.toString();
    document.body.appendChild(script);
  });

  document.querySelectorAll('input[name="attendance"]').forEach(radio => {
    radio.addEventListener("change", () => {
      const attending = document.querySelector('input[name="attendance"]:checked')?.value === "Joyfully accepts";
      $("guest-count-wrap").hidden = !attending;
      $("guest-count").required = attending;
      document.querySelectorAll('input[name="events"]').forEach(el => el.disabled = !attending);
      if (!attending) document.querySelectorAll('input[name="events"]').forEach(el => el.checked = false);
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!verifiedFamily) return showStatus("Please verify your family invitation code first.", "error");
    if (!cfg.appsScriptUrl) return showStatus("The RSVP service has not been connected yet.", "error");
    const attendance = form.querySelector('input[name="attendance"]:checked')?.value;
    if (!attendance) return showStatus("Please select whether your family can attend.", "error");
    const count = attendance === "Joyfully accepts" ? Number($("guest-count").value) : 0;
    if (count > verifiedFamily.maxGuests) return showStatus("The guest count exceeds your invitation limit.", "error");

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    showStatus("Sending your RSVP…");
    const payload = {
      action: "rsvp",
      code: codeInput.value.trim(),
      attendance,
      guestCount: String(count),
      events: Array.from(document.querySelectorAll('input[name="events"]:checked')).map(x => x.value).join(", "),
      dietary: $("dietary").value.trim(),
      message: $("message").value.trim()
    };
    const postForm = document.createElement("form");
    postForm.method = "POST";
    postForm.action = cfg.appsScriptUrl;
    postForm.target = "rsvp-target";
    postForm.style.display = "none";
    Object.entries(payload).forEach(([name, value]) => {
      const input = document.createElement("input");
      input.type = "hidden"; input.name = name; input.value = value;
      postForm.appendChild(input);
    });
    document.body.appendChild(postForm);
    window.addEventListener("message", function onReply(e) {
      if (e.data?.type !== "wedding-rsvp-result") return;
      window.removeEventListener("message", onReply);
      submit.disabled = false;
      if (e.data.ok) {
        showStatus("Thank you! Your family's RSVP has been received.", "success");
        panel.hidden = true;
        form.reset();
        verifiedFamily = null;
      } else {
        showStatus(e.data.message || "We couldn't save your RSVP. Please try again.", "error");
      }
      postForm.remove();
    });
    postForm.submit();
    // A response timeout avoids leaving the button disabled if the browser blocks the callback.
    window.setTimeout(() => {
      if (submit.disabled) {
        submit.disabled = false;
        showStatus("We haven't received confirmation yet. Please check with the couple before submitting again.", "error");
        postForm.remove();
      }
    }, 15000);
  });

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(el => observer.observe(el));

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  }
  function escapeAttr(value) { return escapeHtml(value); }
})();
