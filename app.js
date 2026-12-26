/**
 * AirwaySight by Ibrahim Walash — Main Application Controller
 */
(function () {
  "use strict";

  const { SAMPLE_CASES, computeBmi, classifyBmi, classifyTmd, evaluateAirway, round1 } = window.AirwayScoring;
  const { analyzeImageQuality, classifyMeasurement, createAnnotatorController } = window.AirwayAnnotator;

  const SLOTS = ["photo", "xrayAp", "xrayLat"];
  const SLOT_LABELS = {
    photo: "Face & Neck Photograph",
    xrayAp: "Head & Neck X-Ray (AP)",
    xrayLat: "Head & Neck X-Ray (Lateral)",
  };
  const HISTORY_KEY = "airwaysight_session_log_v1";
  const THEME_KEY = "airwaysight_theme_v1";
  const GAUGE_ARC_LEN = 326.7;

  // Application State
  const state = {
    unit: "metric", // "metric" | "imperial"
    images: {
      photo: null,   // { fileName, dataUrl, imgEl, quality }
      xrayAp: null,
      xrayLat: null,
    },
    measurements: {
      photo: null,   // { value, unit, points, label }
      xrayAp: null,
      xrayLat: null,
    },
    lastResult: null,
    lastInput: null,
  };

  // DOM References
  const form = document.getElementById("assessmentForm");
  const formError = document.getElementById("formError");
  const emptyState = document.getElementById("emptyState");
  const resultsContainer = document.getElementById("resultsContainer");
  const sampleSelect = document.getElementById("sampleCaseSelect");
  const themeToggle = document.getElementById("themeToggle");

  const patientIdEl = document.getElementById("patientId");
  const ageEl = document.getElementById("age");
  const genderEl = document.getElementById("gender");
  const heightCmEl = document.getElementById("heightCm");
  const heightFtEl = document.getElementById("heightFt");
  const heightInEl = document.getElementById("heightIn");
  const weightKgEl = document.getElementById("weightKg");
  const weightLbEl = document.getElementById("weightLb");
  const tmdEl = document.getElementById("tmd");
  const tmdUnitEl = document.getElementById("tmdUnit");

  const mallampatiEl = document.getElementById("mallampati");
  const interIncisorEl = document.getElementById("interIncisor");
  const neckMobilityEl = document.getElementById("neckMobility");
  const ulbtEl = document.getElementById("ulbt");
  const priorDifficultEl = document.getElementById("priorDifficult");
  const osaSnoringEl = document.getElementById("osaSnoring");

  const bmiValueEl = document.getElementById("bmiValue");
  const bmiCategoryEl = document.getElementById("bmiCategory");
  const tmdDisplayEl = document.getElementById("tmdDisplay");
  const tmdStatusEl = document.getElementById("tmdStatus");

  // Helper: escape HTML safely
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Theme Init
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (_) {}
  }

  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme === "dark" || savedTheme === "light") {
      applyTheme(savedTheme);
    }
  } catch (_) {}

  themeToggle.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(cur === "dark" ? "light" : "dark");
  });

  // Metric / Imperial Reading Helpers (always returns metric internally)
  function getHeightCm() {
    if (state.unit === "metric") {
      const v = parseFloat(heightCmEl.value);
      return isFinite(v) && v > 0 ? v : null;
    }
    const ft = parseFloat(heightFtEl.value) || 0;
    const inch = parseFloat(heightInEl.value) || 0;
    const totalIn = ft * 12 + inch;
    return totalIn > 0 ? totalIn * 2.54 : null;
  }

  function getWeightKg() {
    if (state.unit === "metric") {
      const v = parseFloat(weightKgEl.value);
      return isFinite(v) && v > 0 ? v : null;
    }
    const lb = parseFloat(weightLbEl.value);
    return isFinite(lb) && lb > 0 ? lb * 0.45359237 : null;
  }

  function getTmdCm() {
    const v = parseFloat(tmdEl.value);
    if (!isFinite(v) || v <= 0) return null;
    return state.unit === "metric" ? v : v * 2.54;
  }

  // Switch unit system preserving entered values
  document.querySelectorAll(".unit-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetUnit = btn.dataset.unit;
      if (targetUnit === state.unit) return;

      // Capture metric equivalents before toggling
      const hCm = getHeightCm();
      const wKg = getWeightKg();
      const tCm = getTmdCm();

      state.unit = targetUnit;
      document.querySelectorAll(".unit-btn").forEach((b) => b.classList.toggle("active", b.dataset.unit === targetUnit));

      const isMetric = targetUnit === "metric";
      document.getElementById("heightMetricField").classList.toggle("hidden", !isMetric);
      document.getElementById("heightImperialField").classList.toggle("hidden", isMetric);
      document.getElementById("weightMetricField").classList.toggle("hidden", !isMetric);
      document.getElementById("weightImperialField").classList.toggle("hidden", isMetric);
      tmdUnitEl.textContent = isMetric ? "cm" : "in";
      tmdEl.min = isMetric ? "2" : "0.8";
      tmdEl.max = isMetric ? "14" : "5.5";
      tmdEl.placeholder = isMetric ? "6.8" : "2.7";

      if (hCm) {
        if (isMetric) {
          heightCmEl.value = round1(hCm);
        } else {
          const totalIn = hCm / 2.54;
          const ft = Math.floor(totalIn / 12);
          const remIn = round1(totalIn - ft * 12);
          heightFtEl.value = ft;
          heightInEl.value = remIn;
        }
      }
      if (wKg) {
        if (isMetric) weightKgEl.value = round1(wKg);
        else weightLbEl.value = Math.round(wKg / 0.45359237);
      }
      if (tCm) {
        tmdEl.value = isMetric ? round1(tCm) : round1(tCm / 2.54);
      }
      updateDerivedStrip();
    });
  });

  // Live Derived BMI & TMD Strip
  function updateDerivedStrip() {
    const hCm = getHeightCm();
    const wKg = getWeightKg();
    const bmi = computeBmi(hCm, wKg);
    if (bmi) {
      bmiValueEl.textContent = `${round1(bmi)} kg/m²`;
      const cls = classifyBmi(bmi);
      bmiCategoryEl.textContent = cls.label;
      bmiCategoryEl.className = `derived-tag ${cls.level}`;
    } else {
      bmiValueEl.textContent = "—";
      bmiCategoryEl.textContent = "Enter height & weight";
      bmiCategoryEl.className = "derived-tag neutral";
    }

    const tmdCm = getTmdCm();
    if (tmdCm) {
      tmdDisplayEl.textContent = `${round1(tmdCm)} cm`;
      const tCls = classifyTmd(tmdCm);
      tmdStatusEl.textContent = tCls.label;
      tmdStatusEl.className = `derived-tag ${tCls.level}`;
    } else {
      tmdDisplayEl.textContent = "—";
      tmdStatusEl.textContent = "Normal ≥ 6.5 cm";
      tmdStatusEl.className = "derived-tag neutral";
    }
  }

  [heightCmEl, heightFtEl, heightInEl, weightKgEl, weightLbEl, tmdEl].forEach((el) => {
    el.addEventListener("input", updateDerivedStrip);
  });

  // Interactive Landmark Annotator
  const annotator = createAnnotatorController(
    (slot, measObj) => {
      state.measurements[slot] = measObj;
      refreshSlotUI(slot);
      if (state.lastResult) {
        runPrediction(true);
      }
    },
    (slot) => {
      state.measurements[slot] = null;
      refreshSlotUI(slot);
      if (state.lastResult) {
        runPrediction(true);
      }
    }
  );

  // Image Upload & Dropzone Wiring
  function refreshSlotUI(slot) {
    const item = state.images[slot];
    const meas = state.measurements[slot];
    const placeholder = document.getElementById(`placeholder-${slot}`);
    const previewWrap = document.getElementById(`preview-wrap-${slot}`);
    const previewImg = document.getElementById(`preview-${slot}`);
    const actions = document.getElementById(`actions-${slot}`);
    const quickRow = document.getElementById(`quick-${slot}`);
    const badge = document.getElementById(`badge-${slot}`);
    const meta = document.getElementById(`meta-${slot}`);

    if (!item) {
      placeholder.classList.remove("hidden");
      previewWrap.classList.add("hidden");
      previewImg.removeAttribute("src");
      actions.classList.add("hidden");
      if (quickRow) quickRow.classList.remove("hidden");
      badge.textContent = "Optional";
      badge.className = "slot-badge";
      meta.innerHTML = "";
      return;
    }

    placeholder.classList.add("hidden");
    previewWrap.classList.remove("hidden");
    previewImg.src = item.dataUrl;
    actions.classList.remove("hidden");
    if (quickRow) quickRow.classList.add("hidden");

    if (meas) {
      const mCls = classifyMeasurement(slot, meas.value);
      badge.textContent = `${meas.value}${meas.unit}`;
      badge.className = "slot-badge measured";
      meta.innerHTML = `<span class="meta-angle">${escapeHtml(meas.label)}: ${meas.value}${meas.unit}</span> — ${escapeHtml(mCls.text)}`;
    } else {
      badge.textContent = item.quality.ok ? "Ready" : "Check image";
      badge.className = item.quality.ok ? "slot-badge ok" : "slot-badge warn";
      meta.textContent = item.quality.summaryText;
    }
  }

  function handleFileSelected(slot, file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showError("Please upload a valid image file (JPG, PNG, or WebP).");
      return;
    }
    hideError();

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      const img = new Image();
      img.onload = () => {
        const quality = analyzeImageQuality(img);
        state.images[slot] = {
          fileName: file.name,
          dataUrl,
          imgEl: img,
          quality,
        };
        state.measurements[slot] = null;
        refreshSlotUI(slot);
        if (state.lastResult) runPrediction(true);
      };
      img.onerror = () => {
        showError(`Could not decode "${file.name}". Please try a standard JPG or PNG image.`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  SLOTS.forEach((slot) => {
    const drop = document.getElementById(`drop-${slot}`);
    const fileInput = document.getElementById(`file-${slot}`);
    const camInput = document.getElementById(`cam-${slot}`);

    drop.addEventListener("click", () => {
      if (!state.images[slot]) fileInput.click();
      else annotator.open(slot, state.images[slot].imgEl, state.measurements[slot]?.points);
    });

    drop.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" || evt.key === " ") {
        evt.preventDefault();
        drop.click();
      }
    });

    fileInput.addEventListener("change", () => {
      if (fileInput.files && fileInput.files[0]) {
        handleFileSelected(slot, fileInput.files[0]);
      }
      fileInput.value = "";
    });

    if (camInput) {
      camInput.addEventListener("change", () => {
        if (camInput.files && camInput.files[0]) {
          handleFileSelected(slot, camInput.files[0]);
        }
        camInput.value = "";
      });
    }

    ["dragenter", "dragover"].forEach((ev) => {
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.add("dragover");
      });
    });

    ["dragleave", "drop"].forEach((ev) => {
      drop.addEventListener(ev, (e) => {
        e.preventDefault();
        drop.classList.remove("dragover");
      });
    });

    drop.addEventListener("drop", (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) handleFileSelected(slot, f);
    });
  });

  // Slot Action Buttons
  document.addEventListener("click", (evt) => {
    const annotateSlot = evt.target.dataset?.annotate;
    if (annotateSlot && state.images[annotateSlot]) {
      annotator.open(annotateSlot, state.images[annotateSlot].imgEl, state.measurements[annotateSlot]?.points);
      return;
    }
    const replaceSlot = evt.target.dataset?.replace;
    if (replaceSlot) {
      document.getElementById(`file-${replaceSlot}`).click();
      return;
    }
    const camBtn = evt.target.closest?.("[data-camera]");
    if (camBtn) {
      const camEl = document.getElementById(`cam-${camBtn.dataset.camera}`);
      if (camEl) camEl.click();
      return;
    }
    const removeSlot = evt.target.dataset?.remove;
    if (removeSlot) {
      state.images[removeSlot] = null;
      state.measurements[removeSlot] = null;
      refreshSlotUI(removeSlot);
      if (state.lastResult) runPrediction(true);
      return;
    }
    const sampleKey = evt.target.dataset?.loadSample;
    if (sampleKey) {
      loadSampleCase(sampleKey);
    }
  });

  // Error Banner Helpers
  function showError(msg) {
    formError.textContent = msg;
    formError.classList.remove("hidden");
  }

  function hideError() {
    formError.textContent = "";
    formError.classList.add("hidden");
  }

  // Gather & Validate Inputs
  function collectInput() {
    const age = parseFloat(ageEl.value);
    const gender = genderEl.value;
    const heightCm = getHeightCm();
    const weightKg = getWeightKg();
    const tmdCm = getTmdCm();

    if (!isFinite(age) || age < 1 || age > 120) {
      return { error: "Please enter a valid patient age between 1 and 120 years." };
    }
    if (!gender) {
      return { error: "Please select the patient's gender." };
    }
    if (!heightCm || heightCm < 50 || heightCm > 250) {
      return { error: "Please enter a valid height (50–250 cm)." };
    }
    if (!weightKg || weightKg < 10 || weightKg > 350) {
      return { error: "Please enter a valid weight (10–350 kg)." };
    }
    if (!tmdCm || tmdCm < 2 || tmdCm > 14) {
      return { error: "Please enter a valid Thyromental Distance (2–14 cm)." };
    }

    const imageUploadCount = SLOTS.filter((s) => !!state.images[s]).length;

    return {
      data: {
        patientId: patientIdEl.value.trim() || "Unlabeled Case",
        age: Math.round(age),
        gender,
        heightCm: round1(heightCm),
        weightKg: round1(weightKg),
        tmdCm: round1(tmdCm),
        mallampati: mallampatiEl.value,
        interIncisor: interIncisorEl.value,
        neckMobility: neckMobilityEl.value,
        ulbt: ulbtEl.value,
        priorDifficult: priorDifficultEl.value,
        osaSnoring: osaSnoringEl.value,
        measurements: state.measurements,
        imageUploadCount,
      },
    };
  }

  // Render Results
  function renderResults(input, res) {
    emptyState.classList.add("hidden");
    resultsContainer.classList.remove("hidden");

    const hero = document.getElementById("resultHero");
    hero.className = `card result-hero tier-${res.tierKey}`;

    document.getElementById("resultCaseLabel").textContent = input.patientId;
    document.getElementById("riskTierTitle").textContent = res.tierTitle;
    const pill = document.getElementById("riskTierPill");
    pill.textContent = res.tierBadge;
    pill.className = `tier-pill tier-${res.tierKey}`;

    // Animate SVG Semicircular Gauge
    const arc = document.getElementById("gaugeArc");
    const needle = document.getElementById("gaugeNeedle");
    const scoreText = document.getElementById("gaugeScoreText");
    const ratio = Math.max(0, Math.min(1, res.score / 100));
    arc.style.strokeDashoffset = (GAUGE_ARC_LEN * (1 - ratio)).toFixed(1);
    const angle = -90 + ratio * 180;
    needle.setAttribute("transform", `rotate(${angle.toFixed(1)} 130 126)`);
    scoreText.textContent = String(res.score);

    document.getElementById("riskSummary").textContent = res.summary;
    document.getElementById("clRiskBand").textContent = res.clBand;
    document.getElementById("dataCompleteness").textContent = `${res.completenessPct}%`;
    document.getElementById("imagesCount").textContent = `${res.imageUploads} / 3`;
    document.getElementById("printTimestamp").textContent = new Date().toLocaleString();

    // Factor Contribution Bars
    const factorBars = document.getElementById("factorBars");
    factorBars.innerHTML = "";
    res.factors.forEach((f) => {
      const pct = Math.min(100, Math.round((f.points / Math.max(1, f.maxPoints)) * 100));
      const row = document.createElement("div");
      row.className = "factor-row";
      row.innerHTML = `
        <div class="factor-head">
          <div>
            <span class="factor-name">${escapeHtml(f.name)}</span>
            <span class="factor-val"> · ${escapeHtml(f.valueLabel)}</span>
          </div>
          <span class="factor-pts">+${f.points} / ${f.maxPoints}</span>
        </div>
        <div class="factor-track">
          <div class="factor-fill ${f.level}" style="width: ${pct}%"></div>
        </div>
        <span class="factor-note">${escapeHtml(f.note)}</span>
      `;
      factorBars.appendChild(row);
    });

    // Imaging Quality & Landmark Analysis Summary
    const imgList = document.getElementById("imagingSummary");
    imgList.innerHTML = "";
    SLOTS.forEach((slot) => {
      const img = state.images[slot];
      const meas = state.measurements[slot];
      const row = document.createElement("div");
      row.className = "img-row";

      if (!img) {
        row.innerHTML = `
          <div class="img-row-left">
            <span class="img-row-title">${SLOT_LABELS[slot]}</span>
            <span class="img-row-detail">Not uploaded</span>
          </div>
          <span class="derived-tag neutral">—</span>
        `;
      } else if (meas) {
        const cls = classifyMeasurement(slot, meas.value);
        row.innerHTML = `
          <div class="img-row-left">
            <span class="img-row-title">${SLOT_LABELS[slot]}</span>
            <span class="img-row-detail">${escapeHtml(meas.label)}: <strong>${meas.value}${meas.unit}</strong> • ${escapeHtml(img.quality.summaryText)}</span>
          </div>
          <span class="derived-tag ${cls.level}">${escapeHtml(cls.text.split("•")[0].trim())}</span>
        `;
      } else {
        row.innerHTML = `
          <div class="img-row-left">
            <span class="img-row-title">${SLOT_LABELS[slot]}</span>
            <span class="img-row-detail">${escapeHtml(img.quality.summaryText)} • Landmarks not placed</span>
          </div>
          <span class="derived-tag ${img.quality.ok ? "low" : "mod"}">${img.quality.ok ? "Quality OK" : "Review"}</span>
        `;
      }
      imgList.appendChild(row);
    });

    // Airway Preparation Checklist
    const recList = document.getElementById("recommendationsList");
    recList.innerHTML = "";
    res.recommendations.forEach((text) => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="rec-dot tier-${res.tierKey}" aria-hidden="true"></span><span>${escapeHtml(text)}</span>`;
      recList.appendChild(li);
    });
  }

  function runPrediction(silent) {
    const parsed = collectInput();
    if (parsed.error) {
      if (!silent) showError(parsed.error);
      return;
    }
    hideError();
    const res = evaluateAirway(parsed.data);
    state.lastInput = parsed.data;
    state.lastResult = res;
    renderResults(parsed.data, res);

    if (!silent && window.innerWidth <= 1024) {
      document.getElementById("resultHero").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  form.addEventListener("submit", (evt) => {
    evt.preventDefault();
    runPrediction(false);
  });

  // Load Sample Clinical Case
  function loadSampleCase(key) {
    const c = SAMPLE_CASES[key];
    if (!c) return;

    // Ensure metric mode when loading samples
    if (state.unit !== "metric") {
      document.querySelector('.unit-btn[data-unit="metric"]').click();
    }

    patientIdEl.value = c.patientId;
    ageEl.value = c.age;
    genderEl.value = c.gender;
    heightCmEl.value = c.heightCm;
    weightKgEl.value = c.weightKg;
    tmdEl.value = c.tmdCm;
    mallampatiEl.value = c.mallampati || "";
    interIncisorEl.value = c.interIncisor || "";
    neckMobilityEl.value = c.neckMobility || "";
    ulbtEl.value = c.ulbt || "";
    priorDifficultEl.value = c.priorDifficult || "";
    osaSnoringEl.value = c.osaSnoring || "";

    if (c.mallampati || c.interIncisor || c.neckMobility || c.ulbt || c.priorDifficult || c.osaSnoring) {
      document.getElementById("bedsideDetails").open = true;
    }

    updateDerivedStrip();
    sampleSelect.value = "";
    runPrediction(false);
  }

  sampleSelect.addEventListener("change", () => {
    if (sampleSelect.value) loadSampleCase(sampleSelect.value);
  });

  // Reset Form
  document.getElementById("resetBtn").addEventListener("click", () => {
    form.reset();
    hideError();
    SLOTS.forEach((s) => {
      state.images[s] = null;
      state.measurements[s] = null;
      refreshSlotUI(s);
    });
    state.lastResult = null;
    state.lastInput = null;
    emptyState.classList.remove("hidden");
    resultsContainer.classList.add("hidden");
    updateDerivedStrip();
  });

  // Print / Save PDF
  document.getElementById("printReportBtn").addEventListener("click", () => {
    document.getElementById("printTimestamp").textContent = new Date().toLocaleString();
    window.print();
  });

  // Export Structured JSON Payload (useful for archiving or ML backend integration)
  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    if (!state.lastResult || !state.lastInput) return;
    const payload = {
      schemaVersion: "1.0",
      generatedAt: new Date().toISOString(),
      disclaimer: "AirwaySight by Ibrahim Walash heuristic prototype output — NOT a medical device or validated clinical probability.",
      patient: {
        label: state.lastInput.patientId,
        age: state.lastInput.age,
        gender: state.lastInput.gender,
        heightCm: state.lastInput.heightCm,
        weightKg: state.lastInput.weightKg,
        bmi: state.lastResult.bmi,
        thyromentalDistanceCm: state.lastInput.tmdCm,
        optionalBedside: {
          mallampati: state.lastInput.mallampati || null,
          interIncisorGap: state.lastInput.interIncisor || null,
          neckMobility: state.lastInput.neckMobility || null,
          ulbt: state.lastInput.ulbt || null,
          priorDifficultIntubation: state.lastInput.priorDifficult || null,
          osaSnoring: state.lastInput.osaSnoring || null,
        },
      },
      imaging: SLOTS.reduce((acc, s) => {
        acc[s] = state.images[s]
          ? {
              fileName: state.images[s].fileName,
              quality: state.images[s].quality,
              measurement: state.measurements[s] || null,
            }
          : null;
        return acc;
      }, {}),
      prediction: {
        compositeScore: state.lastResult.score,
        riskTier: state.lastResult.tierBadge,
        estimatedCL34Band: state.lastResult.clBand,
        factors: state.lastResult.factors,
        recommendations: state.lastResult.recommendations,
      },
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = state.lastInput.patientId.replace(/[^a-zA-Z0-9_-]+/g, "_");
    a.href = url;
    a.download = `airwaysight_${safeName || "report"}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // Local Session History (summary metadata only — never saves raw images)
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  }

  function saveHistory(items) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 20)));
    } catch (_) {}
  }

  function renderHistory() {
    const items = loadHistory();
    const list = document.getElementById("historyList");
    const count = document.getElementById("historyCount");
    const clearBtn = document.getElementById("clearHistoryBtn");

    count.textContent = String(items.length);
    clearBtn.classList.toggle("hidden", items.length === 0);

    if (!items.length) {
      list.innerHTML = `<p class="muted-text">No saved assessments yet.</p>`;
      return;
    }

    list.innerHTML = "";
    items.forEach((it) => {
      const div = document.createElement("div");
      div.className = "history-item";
      div.innerHTML = `
        <div>
          <strong>${escapeHtml(it.label)}</strong>
          <div class="muted-text">${escapeHtml(it.meta)}</div>
        </div>
        <span class="tier-pill tier-${escapeHtml(it.tierKey)}">${it.score}/100</span>
      `;
      list.appendChild(div);
    });
  }

  document.getElementById("saveHistoryBtn").addEventListener("click", () => {
    if (!state.lastResult || !state.lastInput) return;
    const items = loadHistory();
    items.unshift({
      label: state.lastInput.patientId,
      score: state.lastResult.score,
      tierKey: state.lastResult.tierKey,
      meta: `${new Date().toLocaleTimeString()} • BMI ${state.lastResult.bmi} • TMD ${state.lastInput.tmdCm} cm`,
    });
    saveHistory(items);
    renderHistory();
    document.getElementById("historyDetails").open = true;
  });

  document.getElementById("clearHistoryBtn").addEventListener("click", () => {
    saveHistory([]);
    renderHistory();
  });

  // PWA Offline Service Worker & Install Prompt (only when hosted over HTTP/HTTPS)
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.protocol === "http:")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }

  let deferredInstallPrompt = null;
  const installAppBtn = document.getElementById("installAppBtn");
  window.addEventListener("beforeinstallprompt", (evt) => {
    evt.preventDefault();
    deferredInstallPrompt = evt;
    if (installAppBtn) installAppBtn.classList.remove("hidden");
  });
  if (installAppBtn) {
    installAppBtn.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      try { await deferredInstallPrompt.userChoice; } catch (_) {}
      deferredInstallPrompt = null;
      installAppBtn.classList.add("hidden");
    });
  }
  window.addEventListener("appinstalled", () => {
    if (installAppBtn) installAppBtn.classList.add("hidden");
  });

  // Initialize
  updateDerivedStrip();
  renderHistory();
})();
