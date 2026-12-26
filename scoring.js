/**
 * AirwaySight by Ibrahim Walash — Evidence-Based Difficult Intubation Scoring Engine
 *
 * Pure client-side heuristic rubric grounded in published pre-operative
 * airway assessment predictors (TMD, BMI, age, sex, optional bedside tests,
 * and scale-invariant landmark angles measured on uploaded images).
 *
 * NOT a validated diagnostic model or medical device.
 */
(function (global) {
  "use strict";

  const SAMPLE_CASES = {
    low: {
      label: "Case A — Routine Adult (Sample)",
      patientId: "DEMO-LOW-01",
      age: 31,
      gender: "female",
      heightCm: 165,
      weightKg: 61,
      tmdCm: 7.4,
      mallampati: "1",
      interIncisor: "normal",
      neckMobility: "normal",
      ulbt: "1",
      priorDifficult: "no",
      osaSnoring: "no",
      measurements: {},
    },
    moderate: {
      label: "Case B — High BMI & Age (Sample)",
      patientId: "DEMO-MOD-02",
      age: 56,
      gender: "male",
      heightCm: 174,
      weightKg: 99,
      tmdCm: 6.6,
      mallampati: "2",
      interIncisor: "normal",
      neckMobility: "normal",
      ulbt: "",
      priorDifficult: "no",
      osaSnoring: "yes",
      measurements: {},
    },
    high: {
      label: "Case C — High Risk (Borderline TMD & High BMI)",
      patientId: "DEMO-HIGH-03",
      age: 64,
      gender: "male",
      heightCm: 171,
      weightKg: 109,
      tmdCm: 6.1,
      mallampati: "3",
      interIncisor: "normal",
      neckMobility: "moderate",
      ulbt: "1",
      priorDifficult: "no",
      osaSnoring: "",
      measurements: {},
    },
  };

  function round1(val) {
    return Math.round(val * 10) / 10;
  }

  function computeBmi(heightCm, weightKg) {
    if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return null;
    const hM = heightCm / 100;
    return weightKg / (hM * hM);
  }

  function classifyBmi(bmi) {
    if (bmi == null || !isFinite(bmi)) return { label: "Enter height & weight", level: "neutral" };
    if (bmi < 18.5) return { label: "Underweight", level: "low" };
    if (bmi < 25) return { label: "Normal", level: "low" };
    if (bmi < 30) return { label: "Overweight", level: "mod" };
    if (bmi < 35) return { label: "Obesity Class I", level: "mod" };
    if (bmi < 40) return { label: "Obesity Class II", level: "high" };
    return { label: "Obesity Class III", level: "crit" };
  }

  function classifyTmd(tmdCm) {
    if (tmdCm == null || !isFinite(tmdCm)) return { label: "Normal ≥ 6.5 cm", level: "neutral" };
    if (tmdCm >= 6.5) return { label: "Normal (≥ 6.5 cm)", level: "low" };
    if (tmdCm >= 6.0) return { label: "Borderline (6.0–6.4 cm)", level: "mod" };
    if (tmdCm >= 5.0) return { label: "Short (5.0–5.9 cm)", level: "high" };
    return { label: "Very Short (< 5.0 cm)", level: "crit" };
  }

  /**
   * Computes composite difficulty score and full factor breakdown.
   */
  function evaluateAirway(input) {
    const factors = [];
    let rawScore = 0;

    // 1. Thyromental Distance (max 36)
    const tmd = Number(input.tmdCm);
    let tmdPts = 0, tmdLvl = "low", tmdNote = "Adequate mandibular space for blade displacement.";
    if (tmd < 5.0) {
      tmdPts = 36; tmdLvl = "crit";
      tmdNote = "Very short TMD strongly predicts anterior larynx / difficult laryngoscopy.";
    } else if (tmd < 6.0) {
      tmdPts = 26; tmdLvl = "high";
      tmdNote = "Short TMD (< 6.0 cm) is associated with higher Cormack-Lehane grades.";
    } else if (tmd < 6.5) {
      tmdPts = 14; tmdLvl = "mod";
      tmdNote = "Borderline TMD (6.0–6.4 cm); evaluate alongside mouth opening and jaw thrust.";
    }
    rawScore += tmdPts;
    factors.push({
      id: "tmd",
      name: "Thyromental Distance",
      valueLabel: `${round1(tmd)} cm`,
      points: tmdPts,
      maxPoints: 36,
      level: tmdLvl,
      note: tmdNote,
    });

    // 2. BMI (max 28)
    const bmi = computeBmi(input.heightCm, input.weightKg);
    let bmiPts = 0, bmiLvl = "low", bmiNote = "Within normal airway adipose risk range.";
    if (bmi >= 40) {
      bmiPts = 28; bmiLvl = "crit";
      bmiNote = "Severe obesity increases upper-airway soft tissue, desaturation speed, and mask-ventilation difficulty.";
    } else if (bmi >= 35) {
      bmiPts = 21; bmiLvl = "high";
      bmiNote = "Class II obesity; consider ramped (HELP) positioning and robust pre-oxygenation.";
    } else if (bmi >= 30) {
      bmiPts = 13; bmiLvl = "mod";
      bmiNote = "Class I obesity moderately elevates difficult airway & rapid desaturation risk.";
    } else if (bmi >= 25) {
      bmiPts = 6; bmiLvl = "mod";
      bmiNote = "Mildly elevated BMI; small incremental risk factor.";
    }
    rawScore += bmiPts;
    factors.push({
      id: "bmi",
      name: "Body Mass Index (BMI)",
      valueLabel: `${round1(bmi)} kg/m²`,
      points: bmiPts,
      maxPoints: 28,
      level: bmiLvl,
      note: bmiNote,
    });

    // 3. Age (max 12)
    const age = Number(input.age);
    let agePts = 0, ageLvl = "low", ageNote = "Younger adult age; lower baseline structural stiffness.";
    if (age >= 65) {
      agePts = 12; ageLvl = "high";
      ageNote = "Age ≥ 65 is associated with reduced cervical/TMJ compliance and dentition changes.";
    } else if (age >= 55) {
      agePts = 8; ageLvl = "mod";
      ageNote = "Age 55–64 modestly raises difficult laryngoscopy & mask ventilation odds.";
    } else if (age >= 45) {
      agePts = 4; ageLvl = "mod";
      ageNote = "Slight age-related contribution.";
    }
    rawScore += agePts;
    factors.push({
      id: "age",
      name: "Age",
      valueLabel: `${age} yrs`,
      points: agePts,
      maxPoints: 12,
      level: ageLvl,
      note: ageNote,
    });

    // 4. Gender (max 6)
    let sexPts = 0, sexLvl = "low", sexLabel = "Female", sexNote = "No male-sex risk adjustment applied.";
    if (input.gender === "male") {
      sexPts = 6; sexLvl = "mod"; sexLabel = "Male";
      sexNote = "Male sex shows a modest independent association with difficult intubation in large cohorts.";
    } else if (input.gender === "other") {
      sexPts = 2; sexLvl = "low"; sexLabel = "Other / Unspecified";
      sexNote = "Neutral intermediate adjustment used when binary sex is unspecified.";
    }
    rawScore += sexPts;
    factors.push({
      id: "gender",
      name: "Gender",
      valueLabel: sexLabel,
      points: sexPts,
      maxPoints: 6,
      level: sexLvl,
      note: sexNote,
    });

    // 5. Measured Image Landmarks (when user places pins)
    const meas = input.measurements || {};
    let measuredCount = 0;

    if (meas.photo && typeof meas.photo.value === "number") {
      measuredCount++;
      const ang = meas.photo.value;
      let pts = 0, lvl = "low", note = "Favorable acute cervicomental contour (≤ 105°).";
      if (ang > 120) {
        pts = 10; lvl = "high";
        note = "Obtuse cervicomental angle (> 120°) suggests increased submental tissue or retrognathia.";
      } else if (ang > 110) {
        pts = 6; lvl = "mod";
        note = "Moderately obtuse cervicomental angle (111–120°).";
      } else if (ang > 105) {
        pts = 3; lvl = "mod";
        note = "Borderline cervicomental angle (106–110°).";
      }
      rawScore += pts;
      factors.push({
        id: "img_photo",
        name: "Photo: Cervicomental Angle",
        valueLabel: `${round1(ang)}°`,
        points: pts,
        maxPoints: 10,
        level: lvl,
        note,
      });
    }

    if (meas.xrayLat && typeof meas.xrayLat.value === "number") {
      measuredCount++;
      const ang = meas.xrayLat.value;
      let pts = 0, lvl = "low", note = "Adequate palate-to-cervical extension angle (≥ 105°).";
      if (ang < 85) {
        pts = 14; lvl = "crit";
        note = "Restricted craniocervical angle (< 85°) suggests limited extension or suboptimal sniffing alignment.";
      } else if (ang < 95) {
        pts = 9; lvl = "high";
        note = "Reduced craniocervical angle (85–94°); review C1–C2 extension closely.";
      } else if (ang < 105) {
        pts = 4; lvl = "mod";
        note = "Borderline extension angle (95–104°).";
      }
      rawScore += pts;
      factors.push({
        id: "img_lat",
        name: "Lateral X-Ray: Extension Angle",
        valueLabel: `${round1(ang)}°`,
        points: pts,
        maxPoints: 14,
        level: lvl,
        note,
      });
    }

    if (meas.xrayAp && typeof meas.xrayAp.value === "number") {
      measuredCount++;
      const devPct = meas.xrayAp.value;
      let pts = 0, lvl = "low", note = "Tracheal air column appears centered along cervical axis (< 4% offset).";
      if (devPct >= 12) {
        pts = 14; lvl = "crit";
        note = "Marked tracheal midline deviation (≥ 12% axis offset) — evaluate for extrinsic compression/mass.";
      } else if (devPct >= 8) {
        pts = 8; lvl = "high";
        note = "Moderate tracheal midline shift (8–11.9% offset); consider airway imaging review.";
      } else if (devPct >= 4) {
        pts = 4; lvl = "mod";
        note = "Mild tracheal shift (4–7.9% offset); verify patient head rotation wasn't asymmetric.";
      }
      rawScore += pts;
      factors.push({
        id: "img_ap",
        name: "AP X-Ray: Tracheal Deviation",
        valueLabel: `${round1(devPct)}% offset`,
        points: pts,
        maxPoints: 14,
        level: lvl,
        note,
      });
    }

    // 6. Optional Bedside Exam Modifiers
    let bedsideCount = 0;

    if (input.mallampati) {
      bedsideCount++;
      const map = { "1": [0, "low", "Class I"], "2": [2, "low", "Class II"], "3": [7, "high", "Class III"], "4": [13, "crit", "Class IV"] };
      const [pts, lvl, lbl] = map[input.mallampati] || [0, "low", input.mallampati];
      rawScore += pts;
      factors.push({
        id: "mallampati",
        name: "Modified Mallampati",
        valueLabel: lbl,
        points: pts,
        maxPoints: 13,
        level: lvl,
        note: pts >= 7 ? "Higher oropharyngeal crowding increases risk of difficult glottic view." : "Favorable oropharyngeal visualization.",
      });
    }

    if (input.interIncisor) {
      bedsideCount++;
      const map = {
        normal: [0, "low", "≥ 4.0 cm"],
        borderline: [5, "mod", "3.0–3.9 cm"],
        limited: [14, "crit", "< 3.0 cm"],
      };
      const [pts, lvl, lbl] = map[input.interIncisor];
      rawScore += pts;
      factors.push({
        id: "interIncisor",
        name: "Mouth Opening (IIG)",
        valueLabel: lbl,
        points: pts,
        maxPoints: 14,
        level: lvl,
        note: pts >= 14 ? "Limited mouth opening may impede blade insertion — consider fiberoptic/awake approach." : pts > 0 ? "Slightly reduced inter-incisor gap." : "Normal mouth opening.",
      });
    }

    if (input.neckMobility) {
      bedsideCount++;
      const map = {
        normal: [0, "low", "Normal"],
        moderate: [6, "mod", "Reduced"],
        severe: [13, "crit", "Severely limited"],
      };
      const [pts, lvl, lbl] = map[input.neckMobility];
      rawScore += pts;
      factors.push({
        id: "neckMobility",
        name: "Cervical Neck Mobility",
        valueLabel: lbl,
        points: pts,
        maxPoints: 13,
        level: lvl,
        note: pts >= 13 ? "Fixed/severely limited cervical spine strongly favors video laryngoscopy or awake intubation." : pts > 0 ? "Reduced extension hinders oral-pharyngeal-laryngeal axis alignment." : "Normal range of motion.",
      });
    }

    if (input.ulbt) {
      bedsideCount++;
      const map = { "1": [0, "low", "Class I"], "2": [4, "mod", "Class II"], "3": [10, "high", "Class III"] };
      const [pts, lvl, lbl] = map[input.ulbt];
      rawScore += pts;
      factors.push({
        id: "ulbt",
        name: "Upper Lip Bite Test",
        valueLabel: lbl,
        points: pts,
        maxPoints: 10,
        level: lvl,
        note: pts >= 10 ? "Inability to protrude mandible past upper lip (Class III) is a strong difficult laryngoscopy predictor." : "Acceptable mandibular protrusion.",
      });
    }

    if (input.priorDifficult === "yes" || input.priorDifficult === "no") {
      bedsideCount++;
      const isYes = input.priorDifficult === "yes";
      const pts = isYes ? 18 : 0;
      rawScore += pts;
      factors.push({
        id: "priorDifficult",
        name: "Prior Difficult Intubation",
        valueLabel: isYes ? "Yes (documented)" : "No",
        points: pts,
        maxPoints: 18,
        level: isYes ? "crit" : "low",
        note: isYes ? "Prior documented difficult airway is one of the strongest predictors of recurrence." : "No prior difficult intubation reported.",
      });
    }

    if (input.osaSnoring === "yes" || input.osaSnoring === "no") {
      bedsideCount++;
      const isYes = input.osaSnoring === "yes";
      const pts = isYes ? 5 : 0;
      rawScore += pts;
      factors.push({
        id: "osa",
        name: "OSA / Severe Snoring",
        valueLabel: isYes ? "Yes" : "No",
        points: pts,
        maxPoints: 5,
        level: isYes ? "mod" : "low",
        note: isYes ? "Associated with upper-airway collapsibility and more challenging mask ventilation." : "No OSA/snoring risk noted.",
      });
    }

    // Clamp 0-100
    const score = Math.min(100, Math.round(rawScore));

    // Determine Risk Tier & Educational Guidance
    let tierKey, tierTitle, tierBadge, clBand, summary, recommendations;
    if (score < 25) {
      tierKey = "low";
      tierTitle = "Low Predicted Difficulty";
      tierBadge = "LOW RISK";
      clBand = "< 5%";
      summary = "Entered biometric predictors are largely reassuring. Anticipate routine direct laryngoscopy while maintaining standard airway backup readiness.";
      recommendations = [
        "Standard pre-oxygenation (3 min tidal breathing or 8 deep breaths with high-flow O₂) and optimal sniffing position.",
        "Direct laryngoscopy (Macintosh/Miller) with appropriately sized ETT and stylet readily available.",
        "Keep standard backup adjuncts (oral/nasal airways, bougie, supraglottic airway) accessible per routine OR safety standards.",
        "Confirm waveform capnography and bilateral breath sounds immediately after intubation.",
      ];
    } else if (score < 45) {
      tierKey = "moderate";
      tierTitle = "Moderate Predicted Difficulty";
      tierBadge = "MODERATE RISK";
      clBand = "5 – 15%";
      summary = "One or more risk factors suggest moderately increased likelihood of a suboptimal glottic view. Prepare enhanced positioning and first-line rescue devices.";
      recommendations = [
        "Optimize positioning early — consider ramped (ear-to-sternal-notch) alignment if BMI ≥ 30 kg/m².",
        "Consider having a Video Laryngoscope (VL) powered on in the room or as the primary device.",
        "Have a gum elastic bougie, appropriately sized supraglottic airway (SGA), and two-person mask ventilation plan ready.",
        "Extend pre-oxygenation and consider apneic oxygenation (e.g., nasal cannula O₂) to prolong safe apnea time.",
      ];
    } else if (score < 65) {
      tierKey = "high";
      tierTitle = "High Predicted Difficulty";
      tierBadge = "HIGH RISK";
      clBand = "15 – 35%";
      summary = "Multiple converging airway predictors indicate elevated risk for difficult laryngoscopy. Proactive difficult-airway planning and senior backup are recommended.";
      recommendations = [
        "Use Video Laryngoscopy as the primary intubation approach rather than delaying until after failed direct attempts.",
        "Position the Difficult Airway Cart outside/inside the room with SGA, bougie, flexible scope, and emergency front-of-neck access kit.",
        "Confirm availability of a second experienced airway operator before induction.",
        "Prioritize optimal ramped positioning, thorough pre-oxygenation, and apneic oxygenation; discuss a clear Plan A → B → C → D briefing with the team.",
      ];
    } else {
      tierKey = "very-high";
      tierTitle = "Very High Predicted Difficulty";
      tierBadge = "VERY HIGH RISK";
      clBand = "> 35%";
      summary = "Severe risk profile suggesting substantial difficulty with direct laryngoscopy and/or mask ventilation. Carefully evaluate whether spontaneous ventilation should be preserved.";
      recommendations = [
        "Strongly consider awake tracheal intubation (flexible bronchoscopy or awake video laryngoscopy) with topical airway anesthesia per ASA/DAS guidelines.",
        "Do not proceed with standard apnea-inducing neuromuscular blockade until a safe rescue plan and experienced team are immediately present.",
        "Stage the full Difficult Airway Cart, second-generation SGA, surgical airway equipment, and dedicated second anesthesiologist prior to starting.",
        "Complete formal bedside exam and specialist review of original AP/lateral radiographs (tracheal caliber, cervical stability, masses) before induction.",
      ];
    }

    // Add targeted recommendation if AP tracheal deviation flagged
    if (meas.xrayAp && meas.xrayAp.value >= 8) {
      recommendations.unshift(
        "Tracheal midline deviation was marked on the AP X-ray: verify airway narrowing/compression with formal radiology or CT before choosing tube size or induction strategy."
      );
    }

    // Completeness calculation (4 core always present + up to 3 image uploads + up to 3 landmark measurements + up to 6 bedside)
    const imageUploads = Number(input.imageUploadCount || 0);
    const totalOptionalSlots = 12; // 3 images + 3 measurements + 6 bedside
    const filledOptional = imageUploads + measuredCount + bedsideCount;
    const completenessPct = Math.round(50 + (filledOptional / totalOptionalSlots) * 50);

    // Sort factors descending by points for clearest visual storytelling
    const sortedFactors = [...factors].sort((a, b) => b.points - a.points || b.maxPoints - a.maxPoints);

    return {
      score,
      rawScore,
      tierKey,
      tierTitle,
      tierBadge,
      clBand,
      summary,
      bmi: round1(bmi),
      bmiClass: classifyBmi(bmi),
      tmdClass: classifyTmd(tmd),
      factors: sortedFactors,
      recommendations,
      completenessPct,
      measuredCount,
      bedsideCount,
      imageUploads,
    };
  }

  global.AirwayScoring = {
    SAMPLE_CASES,
    computeBmi,
    classifyBmi,
    classifyTmd,
    evaluateAirway,
    round1,
  };
})(window);
