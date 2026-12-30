(function () {
  const MAX_BYTES = 4 * 1024 * 1024; // 4 MB limit
  const form = document.getElementById("form");
  const submitBtn = document.getElementById("submitBtn");
  const statusEl = document.getElementById("status");
  const resultsEl = document.getElementById("results");
  const fileInput = form.querySelector('input[name="resume"]');
  const fileHint = document.getElementById("fileHint");

  const exportForm = document.getElementById("exportForm");
  const exportBtn = document.getElementById("exportBtn");
  const exportStatus = document.getElementById("exportStatus");
  const adminKeyInput = document.getElementById("adminKeyInput");

  function setStatus(message, kind) {
    statusEl.textContent = message || "";
    statusEl.className = kind ? "is-" + kind : "";
  }

  function verdictClass(verdict) {
    if (verdict === "Strong Match") return "verdict-strong";
    if (verdict === "Partial Match") return "verdict-partial";
    return "verdict-needs";
  }

  function renderChips(container, items, className, emptyText) {
    container.textContent = "";
    if (!items || !items.length) {
      const span = document.createElement("span");
      span.className = "chip chip-empty";
      span.textContent = emptyText;
      container.appendChild(span);
      return;
    }
    for (const item of items) {
      const span = document.createElement("span");
      span.className = "chip " + className;
      span.textContent = item;
      container.appendChild(span);
    }
  }

  function renderList(container, items, emptyText) {
    container.textContent = "";
    const list = items && items.length ? items : [emptyText];
    for (const item of list) {
      const li = document.createElement("li");
      li.textContent = item;
      container.appendChild(li);
    }
  }

  function renderResults(payload) {
    const result = payload.result || {};
    const score = Math.max(0, Math.min(100, Number(result.match_score) || 0));
    const vClass = verdictClass(result.verdict);

    document.getElementById("resTrack").textContent = payload.track || "";
    document.getElementById("resScore").textContent = String(score);
    document.getElementById("resSummary").textContent = result.summary || "";

    const verdictEl = document.getElementById("resVerdict");
    verdictEl.textContent = result.verdict || "Needs Upskilling";
    verdictEl.className = "verdict-badge " + vClass;

    const progressEl = document.getElementById("scoreProgress");
    progressEl.setAttribute("aria-valuenow", String(score));
    const fillEl = document.getElementById("meterFill");
    fillEl.className = "meter-fill " + vClass;
    fillEl.style.width = "0%";
    requestAnimationFrame(() => {
      fillEl.style.width = score + "%";
    });

    const deliveryRow = document.getElementById("deliveryRow");
    deliveryRow.textContent = "";
    const emailChip = document.createElement("span");
    emailChip.className = "status-chip " + (payload.email_sent === "Yes" ? "ok" : "warn");
    emailChip.textContent =
      payload.email_sent === "Yes"
        ? "Result email sent"
        : "Result email not sent (SMTP not configured or failed)";
    deliveryRow.appendChild(emailChip);

    const sheetChip = document.createElement("span");
    sheetChip.className = "status-chip " + (payload.storage_saved ? "ok" : "warn");
    sheetChip.textContent = payload.storage_saved
      ? "Saved to Google Sheet"
      : "Not saved to Google Sheet (webhook not configured)";
    deliveryRow.appendChild(sheetChip);

    renderChips(
      document.getElementById("resMatched"),
      result.matched_skills,
      "chip-match",
      "No direct matches found"
    );
    renderChips(
      document.getElementById("resMissing"),
      result.missing_skills,
      "chip-miss",
      "No major skill gaps listed"
    );
    renderList(
      document.getElementById("resStrengths"),
      result.strengths,
      "Add concrete project details to highlight your strengths."
    );
    renderList(
      document.getElementById("resTips"),
      result.improvement_suggestions,
      "Add measurable project outcomes aligned with this track."
    );

    resultsEl.hidden = false;
    resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      fileHint.textContent = "Exported from Word, Google Docs, or Overleaf works best";
      return;
    }
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    fileHint.textContent = file.name + " (" + sizeMb + " MB)";
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const file = fileInput.files && fileInput.files[0];
    if (!file) {
      setStatus("Please choose a PDF resume file.", "error");
      return;
    }
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setStatus("Please upload a PDF file only.", "error");
      return;
    }
    if (file.size > MAX_BYTES) {
      setStatus("Please upload a PDF of 4 MB or less.", "error");
      return;
    }

    const data = new FormData(form);
    submitBtn.disabled = true;
    setStatus("Analyzing your resume against the selected track...", "");

    try {
      const response = await fetch("/analyze", {
        method: "POST",
        body: data,
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.detail || "Something went wrong. Please try again.");
      }

      renderResults(payload);
      const emailMsg =
        payload.email_sent === "Yes"
          ? "Report ready and emailed to your inbox."
          : "Report ready below (email could not be sent right now).";
      setStatus(emailMsg, "success");
    } catch (err) {
      setStatus(err.message || "Something went wrong. Please try again.", "error");
    } finally {
      submitBtn.disabled = false;
    }
  });

  exportForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const adminKey = adminKeyInput.value.trim();
    if (!adminKey) return;

    exportBtn.disabled = true;
    exportStatus.className = "admin-status";
    exportStatus.textContent = "Preparing Excel download...";

    try {
      const response = await fetch("/export-excel", {
        method: "GET",
        headers: { "X-Admin-Key": adminKey },
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || "Unauthorized or export failed.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "applicants.xlsx";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      exportStatus.textContent = "Downloaded applicants.xlsx.";
    } catch (err) {
      exportStatus.className = "admin-status is-error";
      exportStatus.textContent = err.message || "Export failed.";
    } finally {
      exportBtn.disabled = false;
    }
  });
})();
