# AirwaySight by Ibrahim Walash — Difficult Airway Intubation Predictor

A lightweight, **100% local & private** web application prototype for pre-operative difficult airway intubation risk estimation. It runs directly in any modern web browser with **no installation, no build step, and no server required** — patient photographs and radiographs never leave your device.

> **Important Medical Disclaimer:** AirwaySight by Ibrahim Walash is a **research and educational prototype**, not a certified medical device. It uses an evidence-informed weighted clinical scoring rubric combined with optional user-placed geometric image landmarks. It does **not** perform automated deep-learning diagnosis on raw radiographs or photographs and must not replace a qualified anesthesiologist's bedside assessment.

## How to Run (Desktop)

1. Open [index.html](index.html) directly in Chrome, Edge, Firefox, or Safari.
2. Enter the patient's core measurements:
   - **Age** & **Gender**
   - **Height** & **Weight** (Metric or Imperial — BMI is calculated automatically)
   - **Thyromental Distance (TMD)**
3. Optionally upload or photograph with the **Camera** button:
   - **Patient Face & Neck Photograph**
   - **Head & Neck X-Ray (AP view)**
   - **Head & Neck X-Ray (Lateral view)**
4. Click **Measure Angle** or **Measure Trachea** on any uploaded image to place draggable anatomical landmarks (brightness, contrast, and radiograph polarity inversion sliders are built in).
5. Optionally expand **Optional Bedside Airway Exam** (Modified Mallampati, Inter-Incisor Gap, Neck Mobility, Upper Lip Bite Test, Prior Difficult Intubation, OSA).
6. Click **Predict Intubation Difficulty** to view the composite risk score gauge, factor breakdown, imaging summary, airway preparation checklist, **Print / Save PDF**, **Export JSON**, and **Session Log**.

## How to Use on Mobile Phone & Tablet

The app is configured as a mobile-friendly **Progressive Web App (PWA)** with camera capture, touch-friendly landmark dragging, safe-area support, and offline caching.

### Option 1 — Live HTTPS Web Link (Recommended, enables Home Screen App + Offline Mode)
1. Open [Netlify Drop](https://app.netlify.com/drop) in your desktop browser.
2. Drag and drop this entire `airway-predictor` folder onto the page.
3. Copy the generated `https://...` URL and open it on your iPhone, Android phone, or tablet.
   - **iPhone / iPad (Safari):** Tap **Share** → **Add to Home Screen**.
   - **Android (Chrome / Edge):** Tap the **Install App** button in the header (or menu → **Install app**).
   - Once opened once, the app caches itself and works **offline** even without internet!

*(You can also deploy the same folder for free using GitHub Pages or Cloudflare Pages.)*

### Option 2 — Single-File Portable Copy (Quick Share)
Send **[AirwaySight-Standalone.html](AirwaySight-Standalone.html)** to your phone or tablet (via Email, Google Drive, AirDrop, or WhatsApp) — all CSS, JavaScript, and icon data are bundled inside that single file. Note: on some phones, local HTML previews may restrict scripts unless opened in a full browser app (Chrome/Safari); Option 1 gives the smoothest mobile experience.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Semantic layout, camera/upload zones, results view, and landmark modal |
| `styles.css` | Responsive desktop/tablet/mobile styles, light & dark themes, safe-area insets, and `@media print` PDF sheet |
| `scoring.js` | Evidence-based heuristic scoring engine, unit conversions, sample cases, and recommendations |
| `annotator.js` | Pixel-based image quality analyzer and touch-friendly HTML5 Canvas landmark measurement tool |
| `app.js` | UI controller, camera & drag-and-drop uploads, chart rendering, JSON export, session log, and PWA registration |
| `manifest.json`, `sw.js`, `icon.*` | PWA Home Screen manifest, offline service worker, and app icons (`SVG`, `192px`, `512px`) |
| `AirwaySight-Standalone.html` | Single self-contained HTML bundle containing the entire app |

## Connecting a Validated ML Model Later

True automated difficult-airway prediction from raw photographs and AP/lateral neck radiographs requires a multimodal neural network trained and externally validated on labeled laryngoscopy datasets (e.g., Cormack-Lehane grades).

Use the **Export JSON** button to inspect the structured payload (demographics, BMI, TMD, optional bedside findings, image metadata, and landmark coordinates) you can send to a FastAPI/PyTorch or Vision model API backend in a future iteration.
