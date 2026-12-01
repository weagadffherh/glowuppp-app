GLOWUP v5 — ULTIMATE PERSONAL RESET

INSTALL / UPDATE ON GITHUB PAGES
1. Extract this ZIP on your computer.
2. Open your GitHub repository (glowup-app).
3. Upload ALL files from inside the GLOWUP folder to the repository root.
4. If GitHub asks whether to replace files, choose replace/overwrite.
5. Commit changes and wait for GitHub Pages to publish.
6. Open the website in Safari on iPhone, refresh, then reopen the Home Screen app.
7. If the old version remains, close the Home Screen app completely, open the website in Safari and refresh, then launch the app again.

FEATURES
- Encrypted local PIN-protected data, routines, habits, water and step totals.
- Walk session log (duration and distance) and manual step updates.
- Guided workouts with animated demonstrations and timers.
- Gym plans and training logs for sets, reps and weight.
- Food diary with manual calorie and macro tracking plus a local photo preview.
- Sleep quality check-ins, bedtime planner and wind-down checklist.
- Appearance lab with local-only photo previews and styling/posture self-review checklists.
- Coach prompts, daily plan templates, voice practice timer and evening reflections.
- Focus timer and discipline challenges.
- Skincare shop guide with indicative Australian prices and retailer search links.

IMPORTANT LIMITATIONS
- This is a static PWA. It cannot directly read Apple Health / HealthKit steps. Update steps manually or use a separately configured iOS Shortcut; automatic background Health syncing requires a native app/integration.
- Photo upload previews remain in the current page only; images are not uploaded to a server. Physique/posture/outfit image analysis and food recognition are NOT real AI in this version. A private AI API integration and secure backend are required for actual image analysis; never put an API key in public app JavaScript.
- Nutrition values are entered manually; use food labels or a reliable nutrition database for estimates.
- GLOWUP cannot block other iPhone apps. Use iOS Screen Time / Focus settings for system-level app limits.
- Reminders are checked while the app is open. Reliable background push notifications need a push service/backend.
- Shop prices are indicative Australian prices checked around 1 Dec 2026 and can change. Retailer links open product search results so you can verify current stock and price.
- Public GitHub Pages makes the app code and website public. Your encrypted local data is not stored in the repository, but the PIN screen is not website access control.

LOCAL TESTING
Run `py -m http.server 8000` from this folder and open http://localhost:8000.
