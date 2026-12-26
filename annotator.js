/**
 * AirwaySight by Ibrahim Walash — Image Quality Analyzer & Interactive Landmark Annotator
 *
 * Performs genuine client-side pixel analysis (resolution, luminance, contrast)
 * and provides an interactive HTML5 Canvas for scale-invariant anatomical
 * angle and tracheal deviation measurements.
 */
(function (global) {
  "use strict";

  const MODES = {
    photo: {
      title: "Face & Neck Profile — Cervicomental Angle",
      subtitle: "Click 3 profile landmarks to measure the chin-to-neck angle (scale-invariant)",
      requiredPoints: 3,
      measurementLabel: "Cervicomental Angle",
      steps: [
        "Anterior Chin / Mentum tip",
        "Submental crease / Chin-neck junction (vertex)",
        "Anterior neck contour (thyroid / sternal axis)",
      ],
      pointLabels: ["1. Chin", "2. Crease", "3. Neck"],
    },
    xrayLat: {
      title: "Lateral X-Ray — Craniocervical Extension Angle",
      subtitle: "Click 3 skeletal landmarks to measure palate-to-cervical alignment",
      requiredPoints: 3,
      measurementLabel: "Extension Angle",
      steps: [
        "Anterior hard palate / upper maxilla (ANS)",
        "Posterior hard palate / C1 region (vertex)",
        "Anterior border of C4 / C5 vertebral body",
      ],
      pointLabels: ["1. ANS", "2. Vertex", "3. C4/C5"],
    },
    xrayAp: {
      title: "AP X-Ray — Tracheal Midline Deviation",
      subtitle: "Click 2 cervical midline points, then center of the tracheal air column",
      requiredPoints: 3,
      measurementLabel: "Tracheal Axis Offset",
      steps: [
        "Upper spine midline (C2 / C3 spinous process)",
        "Lower spine midline (T1 / T2 spinous process)",
        "Tracheal air column center at widest shift",
      ],
      pointLabels: ["1. Upper Mid", "2. Lower Mid", "3. Trachea"],
    },
  };

  /**
   * Analyze image dimensions, mean luminance, and RMS contrast from an HTMLImageElement.
   */
  function analyzeImageQuality(imgEl) {
    const w = imgEl.naturalWidth || imgEl.width;
    const h = imgEl.naturalHeight || imgEl.height;

    const sampleSize = 128;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, sampleSize / Math.max(w, h));
    canvas.width = Math.max(16, Math.round(w * scale));
    canvas.height = Math.max(16, Math.round(h * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);

    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const n = canvas.width * canvas.height;
    let sum = 0;
    const lumas = new Float32Array(n);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      lumas[p] = y;
      sum += y;
    }
    const mean = sum / n;
    let sq = 0;
    for (let p = 0; p < n; p++) {
      const d = lumas[p] - mean;
      sq += d * d;
    }
    const std = Math.sqrt(sq / n);

    const issues = [];
    if (Math.min(w, h) < 350) issues.push("Low resolution");
    if (mean < 38) issues.push("Very dark / underexposed");
    if (mean > 228) issues.push("Overexposed / bright");
    if (std < 22) issues.push("Low contrast");

    return {
      width: w,
      height: h,
      brightness: Math.round(mean),
      contrast: Math.round(std),
      ok: issues.length === 0,
      issues,
      summaryText: `${w}×${h}px • Contrast ${Math.round(std)} • ${issues.length ? issues.join(", ") : "Quality OK"}`,
    };
  }

  /**
   * Computes angle ABC in degrees where B is the vertex.
   */
  function angleAtVertexDeg(a, b, c) {
    const bax = a.x - b.x;
    const bay = a.y - b.y;
    const bcx = c.x - b.x;
    const bcy = c.y - b.y;
    const mag1 = Math.hypot(bax, bay);
    const mag2 = Math.hypot(bcx, bcy);
    if (mag1 < 1e-6 || mag2 < 1e-6) return null;
    const cosTheta = Math.max(-1, Math.min(1, (bax * bcx + bay * bcy) / (mag1 * mag2)));
    return (Math.acos(cosTheta) * 180) / Math.PI;
  }

  /**
   * Computes tracheal offset % relative to cervical midline segment (p1->p2).
   */
  function computeDeviation(p1, p2, p3) {
    const vx = p2.x - p1.x;
    const vy = p2.y - p1.y;
    const len = Math.hypot(vx, vy);
    if (len < 1e-6) return null;
    // Signed perpendicular distance via 2D cross product
    const cross = vx * (p3.y - p1.y) - vy * (p3.x - p1.x);
    const dist = Math.abs(cross) / len;
    const pct = (dist / len) * 100;
    // Closest point on line p1->p2 for drawing dashed offset line
    const t = ((p3.x - p1.x) * vx + (p3.y - p1.y) * vy) / (len * len);
    const proj = { x: p1.x + t * vx, y: p1.y + t * vy };
    // Direction label (screen left vs right)
    const side = cross > 0 ? "Right/Left offset" : "Offset";
    return {
      pct: Math.round(pct * 10) / 10,
      proj,
      side,
    };
  }

  function classifyMeasurement(slot, value) {
    if (value == null || !isFinite(value)) return { text: "Place all 3 points", level: "neutral" };
    if (slot === "photo") {
      if (value > 120) return { text: "Obtuse (> 120°) • Higher risk", level: "high" };
      if (value > 110) return { text: "Mildly obtuse (111–120°)", level: "mod" };
      if (value > 105) return { text: "Borderline (106–110°)", level: "mod" };
      return { text: "Favorable (≤ 105°)", level: "low" };
    }
    if (slot === "xrayLat") {
      if (value < 85) return { text: "Restricted (< 85°) • Higher risk", level: "crit" };
      if (value < 95) return { text: "Reduced (85–94°)", level: "high" };
      if (value < 105) return { text: "Borderline (95–104°)", level: "mod" };
      return { text: "Adequate (≥ 105°)", level: "low" };
    }
    if (slot === "xrayAp") {
      if (value >= 12) return { text: "Marked shift (≥ 12%)", level: "crit" };
      if (value >= 8) return { text: "Moderate shift (8–11.9%)", level: "high" };
      if (value >= 4) return { text: "Mild shift (4–7.9%)", level: "mod" };
      return { text: "Centered (< 4%)", level: "low" };
    }
    return { text: "Measured", level: "neutral" };
  }

  /**
   * Interactive modal controller for placing and dragging anatomical landmarks.
   */
  function createAnnotatorController(onSave, onClearSaved) {
    const modal = document.getElementById("annotatorModal");
    const canvas = document.getElementById("annotatorCanvas");
    const ctx = canvas.getContext("2d");
    const titleEl = document.getElementById("annotatorTitle");
    const subtitleEl = document.getElementById("annotatorSubtitle");
    const stepsEl = document.getElementById("annotatorSteps");
    const hintEl = document.getElementById("canvasStepHint");
    const measLabelEl = document.getElementById("measurementLabel");
    const measValEl = document.getElementById("measurementValue");
    const measStatusEl = document.getElementById("measurementStatus");
    const saveBtn = document.getElementById("saveMeasurementBtn");
    const undoBtn = document.getElementById("undoPointBtn");
    const clearBtn = document.getElementById("clearPointsBtn");
    const removeSavedBtn = document.getElementById("removeSavedMeasurementBtn");
    const closeBtn = document.getElementById("closeAnnotatorBtn");
    const adjBrightness = document.getElementById("adjBrightness");
    const adjContrast = document.getElementById("adjContrast");
    const adjInvert = document.getElementById("adjInvert");
    const resetAdjBtn = document.getElementById("resetAdjBtn");

    let activeSlot = null;
    let activeImg = null;
    let points = []; // normalized 0..1 coordinates
    let draggingIdx = -1;

    function getDisplayScale() {
      const isNarrow = window.innerWidth <= 1024;
      const vw = window.visualViewport ? window.visualViewport.width : window.innerWidth;
      const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      const maxW = isNarrow ? Math.min(vw - 24, 720) : Math.min(vw - 360, 720);
      const maxH = isNarrow ? Math.min(vh * 0.50, 480) : Math.min(vh - 170, 560);
      const imgW = activeImg.naturalWidth || 640;
      const imgH = activeImg.naturalHeight || 480;
      const safeW = Math.max(240, maxW);
      const safeH = Math.max(220, maxH);
      const ratio = Math.min(safeW / imgW, safeH / imgH, 1.8);
      return { w: Math.round(imgW * ratio), h: Math.round(imgH * ratio) };
    }

    function open(slot, imgEl, existingPoints) {
      activeSlot = slot;
      activeImg = imgEl;
      points = existingPoints ? existingPoints.map((p) => ({ x: p.x, y: p.y })) : [];

      const cfg = MODES[slot];
      titleEl.textContent = cfg.title;
      subtitleEl.textContent = cfg.subtitle;
      measLabelEl.textContent = cfg.measurementLabel;

      // Default adjustments reset
      adjBrightness.value = 100;
      adjContrast.value = slot === "photo" ? 100 : 115;
      adjInvert.checked = false;

      const dims = getDisplayScale();
      canvas.width = dims.w;
      canvas.height = dims.h;

      modal.classList.remove("hidden");
      render();
      updateSidebar();
    }

    function close() {
      modal.classList.add("hidden");
      activeSlot = null;
      activeImg = null;
      draggingIdx = -1;
    }

    function computeCurrentMeasurement() {
      if (!activeSlot || points.length < 3) return null;
      // Convert to image pixel coords so aspect ratio doesn't distort angles!
      const iw = activeImg.naturalWidth || canvas.width;
      const ih = activeImg.naturalHeight || canvas.height;
      const px = points.map((p) => ({ x: p.x * iw, y: p.y * ih }));

      if (activeSlot === "photo" || activeSlot === "xrayLat") {
        const deg = angleAtVertexDeg(px[0], px[1], px[2]);
        if (deg == null) return null;
        return { value: Math.round(deg * 10) / 10, unit: "°", proj: null };
      }
      if (activeSlot === "xrayAp") {
        const dev = computeDeviation(px[0], px[1], px[2]);
        if (!dev) return null;
        return {
          value: dev.pct,
          unit: "%",
          proj: { x: dev.proj.x / iw, y: dev.proj.y / ih },
        };
      }
      return null;
    }

    function updateSidebar() {
      if (!activeSlot) return;
      const cfg = MODES[activeSlot];
      stepsEl.innerHTML = "";
      cfg.steps.forEach((step, idx) => {
        const li = document.createElement("li");
        li.textContent = step;
        if (idx < points.length) li.classList.add("done-step");
        else if (idx === points.length) li.classList.add("active-step");
        stepsEl.appendChild(li);
      });

      if (points.length < cfg.requiredPoints) {
        hintEl.textContent = `Click: ${cfg.steps[points.length]}`;
      } else {
        hintEl.textContent = "Drag any pin to fine-tune • Click Apply Measurement";
      }

      const meas = computeCurrentMeasurement();
      if (meas) {
        measValEl.textContent = `${meas.value}${meas.unit}`;
        const status = classifyMeasurement(activeSlot, meas.value);
        measStatusEl.textContent = status.text;
        measStatusEl.className = `derived-tag ${status.level}`;
        saveBtn.disabled = false;
      } else {
        measValEl.textContent = "—";
        measStatusEl.textContent = `Place ${cfg.requiredPoints - points.length} more point(s)`;
        measStatusEl.className = "derived-tag neutral";
        saveBtn.disabled = true;
      }
    }

    function render() {
      if (!activeImg || !activeSlot) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Draw image with optional windowing filter
      ctx.save();
      const b = adjBrightness.value;
      const c = adjContrast.value;
      const inv = adjInvert.checked ? 100 : 0;
      ctx.filter = `brightness(${b}%) contrast(${c}%) invert(${inv}%)`;
      ctx.drawImage(activeImg, 0, 0, w, h);
      ctx.restore();

      const cfg = MODES[activeSlot];
      const screenPts = points.map((p) => ({ x: p.x * w, y: p.y * h }));

      // Draw geometric lines
      if (screenPts.length >= 2) {
        ctx.save();
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";

        if (activeSlot === "xrayAp") {
          // Spine midline
          ctx.strokeStyle = "#22d3ee";
          ctx.beginPath();
          ctx.moveTo(screenPts[0].x, screenPts[0].y);
          ctx.lineTo(screenPts[1].x, screenPts[1].y);
          ctx.stroke();

          // Offset perpendicular line
          const meas = computeCurrentMeasurement();
          if (meas && meas.proj && screenPts[2]) {
            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = "#f97316";
            ctx.beginPath();
            ctx.moveTo(screenPts[2].x, screenPts[2].y);
            ctx.lineTo(meas.proj.x * w, meas.proj.y * h);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        } else {
          ctx.strokeStyle = "#2dd4bf";
          ctx.beginPath();
          ctx.moveTo(screenPts[0].x, screenPts[0].y);
          ctx.lineTo(screenPts[1].x, screenPts[1].y);
          if (screenPts[2]) ctx.lineTo(screenPts[2].x, screenPts[2].y);
          ctx.stroke();

          // Draw arc at vertex
          if (screenPts[2]) {
            const a1 = Math.atan2(screenPts[0].y - screenPts[1].y, screenPts[0].x - screenPts[1].x);
            const a2 = Math.atan2(screenPts[2].y - screenPts[1].y, screenPts[2].x - screenPts[1].x);
            let diff = a2 - a1;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
            ctx.fillStyle = "rgba(251, 191, 36, 0.16)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(screenPts[1].x, screenPts[1].y);
            ctx.arc(screenPts[1].x, screenPts[1].y, 32, a1, a1 + diff, diff < 0);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Draw pins
      screenPts.forEach((pt, idx) => {
        ctx.save();
        ctx.fillStyle = idx === 2 && activeSlot === "xrayAp" ? "#f97316" : "#14b8a6";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Label chip
        const lbl = cfg.pointLabels[idx];
        ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        const tw = ctx.measureText(lbl).width + 10;
        const lx = Math.min(w - tw - 4, Math.max(4, pt.x + 10));
        const ly = Math.max(18, pt.y - 10);
        ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(lx, ly - 13, tw, 18, 4) : ctx.rect(lx, ly - 13, tw, 18);
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.fillText(lbl, lx + 5, ly);
        ctx.restore();
      });

      // Draw readout badge directly on canvas if complete
      const meas = computeCurrentMeasurement();
      if (meas) {
        ctx.save();
        const text = `${meas.value}${meas.unit}`;
        ctx.font = "700 14px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        const tw = ctx.measureText(text).width + 18;
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(12, 12, tw, 30, 6) : ctx.rect(12, 12, tw, 30);
        ctx.fill();
        ctx.fillStyle = "#2dd4bf";
        ctx.fillText(text, 21, 32);
        ctx.restore();
      }
    }

    function getCanvasNormPos(evt) {
      const rect = canvas.getBoundingClientRect();
      const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
      const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      return { x, y };
    }

    function findNearPoint(pos, isTouch) {
      const hitRadiusPx = isTouch ? 28 : 18;
      for (let i = 0; i < points.length; i++) {
        const dx = (points[i].x - pos.x) * canvas.width;
        const dy = (points[i].y - pos.y) * canvas.height;
        if (Math.hypot(dx, dy) <= hitRadiusPx) return i;
      }
      return -1;
    }

    function onPointerDown(evt) {
      if (!activeSlot) return;
      const isTouch = evt.type === "touchstart";
      const pos = getCanvasNormPos(evt);
      const hit = findNearPoint(pos, isTouch);
      if (hit >= 0) {
        draggingIdx = hit;
        return;
      }
      if (points.length < MODES[activeSlot].requiredPoints) {
        points.push(pos);
        render();
        updateSidebar();
      }
    }

    function onPointerMove(evt) {
      if (draggingIdx < 0 || !activeSlot) return;
      evt.preventDefault();
      points[draggingIdx] = getCanvasNormPos(evt);
      render();
      updateSidebar();
    }

    function onPointerUp() {
      draggingIdx = -1;
    }

    canvas.addEventListener("mousedown", onPointerDown);
    window.addEventListener("mousemove", onPointerMove);
    window.addEventListener("mouseup", onPointerUp);
    canvas.addEventListener("touchstart", onPointerDown, { passive: true });
    window.addEventListener("touchmove", onPointerMove, { passive: false });
    window.addEventListener("touchend", onPointerUp);

    adjBrightness.addEventListener("input", render);
    adjContrast.addEventListener("input", render);
    adjInvert.addEventListener("change", render);
    resetAdjBtn.addEventListener("click", () => {
      adjBrightness.value = 100;
      adjContrast.value = activeSlot === "photo" ? 100 : 115;
      adjInvert.checked = false;
      render();
    });

    undoBtn.addEventListener("click", () => {
      points.pop();
      render();
      updateSidebar();
    });

    clearBtn.addEventListener("click", () => {
      points = [];
      render();
      updateSidebar();
    });

    saveBtn.addEventListener("click", () => {
      const meas = computeCurrentMeasurement();
      if (!meas || !activeSlot) return;
      onSave(activeSlot, {
        value: meas.value,
        unit: meas.unit,
        points: points.map((p) => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 })),
        label: MODES[activeSlot].measurementLabel,
      });
      close();
    });

    removeSavedBtn.addEventListener("click", () => {
      if (activeSlot) onClearSaved(activeSlot);
      close();
    });

    closeBtn.addEventListener("click", close);
    modal.addEventListener("click", (evt) => {
      if (evt.target === modal) close();
    });
    document.addEventListener("keydown", (evt) => {
      if (evt.key === "Escape" && !modal.classList.contains("hidden")) close();
    });

    return { open, close };
  }

  global.AirwayAnnotator = {
    MODES,
    analyzeImageQuality,
    classifyMeasurement,
    createAnnotatorController,
  };
})(window);
