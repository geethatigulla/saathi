# Saathi: Build Plan to the Finale

**Team Olelama · from 27 November to 27 December 2026**

This plan turns the [PRD](PRD.md) into steps we build one at a time. Each step says why we do it, what we build, which files change, and how we know it is done. Requirement IDs (FR-, CR-) point back to the PRD.

**Working deadline: 15 December** for everything in the submission. An unofficial tracker gives that date; we will confirm it with the organisers (step F1). The finale is on 27 December at Bangalore Palace.

---

## How we work

1. **One step, one branch, one commit.** Branch name `step/<id>-<short-name>`, for example `step/1.1-masking`. Merge to `main` only when its "Done when" list is ticked.
2. **Nothing merges that breaks the demo.** Before merging, run `npm test` and click through `/demo` and the live flow in mock mode (`npm run mock`).
3. **Real data only.** Any figure in the app, the deck or the docs has a source, or is labelled as our own estimate.
4. **No paid spending without the team agreeing first.** OpenAI is on the free tier (about 50 requests a day): test with `npm run mock` and the scripted demo; use live AI calls only for final checks.
5. **Update the README** "Trust and compliance" and "What is real and what is simulated" tables in the same commit as the change that moves a row.
6. **Freeze on 15 December.** After that, only bug fixes and rehearsal.

## Timeline at a glance

| Phase | Dates | Goal | Steps |
|---|---|---|---|
| 0. Groundwork | 27–29 Nov | Tests, CI, storage, answers from the organisers | 0.1 to 0.4, F1 |
| 1. Trust release (v2.0) | 30 Nov – 4 Dec | Close every compliance gap a CA would spot | 1.1 to 1.6 |
| 2. Credibility release (v2.1) | 5–13 Dec | A file a bank can audit; assisted mode; one real external action | 2.1 to 2.8 |
| 3. Finale release (v2.2) | 14–15 Dec | Assurance pack, Telugu, funnel, freeze | 3.1 to 3.5 |
| 4. Rehearsal | 16–26 Dec | Demo script, hard questions, backup plans | 4.1 to 4.4 |
| Field track | 28 Nov – 14 Dec, in parallel | Evidence rivals won't have | F1 to F8 |

## Progress tracker

| Step | Title | Target | Status |
|---|---|---|---|
| 0.1 | Test harness | 28 Nov | Done |
| 0.2 | CI on GitHub | 28 Nov | Done |
| 0.3 | Connect storage in India region | 29 Nov | To do |
| 0.4 | Second AI provider and fallback | 29 Nov | Done |
| 1.1 | Mask ID numbers on the phone | 2 Dec | Done |
| 1.2 | Shorter photo retention | 2 Dec | Done |
| 1.3 | India-region hosting and data-flow page | 3 Dec | In progress |
| 1.4 | Spoken trust opener | 3 Dec | Done |
| 1.5 | Microphone consent each session | 4 Dec | Done |
| 1.6 | Grievance officer, complaints and policies | 4 Dec | Done (officer name pending) |
| 2.1 | Published rule table with clause citations | 7 Dec | To do |
| 2.2 | CGFMU fix and PMFME rule | 8 Dec | To do |
| 2.3 | Number read-back | 9 Dec | To do |
| 2.4 | Facilitator (JanAI Café) mode | 10 Dec | To do |
| 2.5 | Account Aggregator sandbox | 12 Dec | To do |
| 2.6 | Recovery step and audit log | 12 Dec | To do |
| 2.7 | Responsive and accessibility fixes | 13 Dec | To do |
| 2.8 | Security headers and shared rate limits | 13 Dec | To do |
| 3.1 | Assurance pack | 14 Dec | To do |
| 3.2 | Telugu flow | 14 Dec | To do |
| 3.3 | Funnel view and counterfactual test | 15 Dec | To do |
| 3.4 | Lyzr guardrails (only if credits) | 15 Dec | Optional |
| 3.5 | Freeze, tag v2.2, update deck | 15 Dec | To do |
| R1 | Private file link for the bank, officer page and requests to the owner (added) | 27 Nov | Done |
| R2 | Honest income source: statement upload or labelled estimate (added) | 27 Nov | Done |
| R3 | QR file with PIN for the application desk; no photos stored; stop sharing; open notices (replaces the bank link) | 27 Nov | Done |
| R4 | WhatsApp bot (Meta Cloud API): questions with buttons, amount read-back, rules-based schemes, document checklist, safe photo link, QR with PIN; test chat at /wa-sim.html | 30 Nov | Done (needs the Meta app) |

---

## Phase 0: Groundwork (27–29 November)

### 0.1 Test harness
- **Why:** every later step changes rules or data handling; tests stop us breaking what works. RV's engineering panel will ask how we know it works.
- **Build:** tests with Node's built-in runner (`node --test`, no new dependency) in `tests/`:
  - `engine.test.js`: MUDRA category limits (₹50,000 / ₹5 lakh / ₹10 lakh), PMEGP project caps, Stand-Up India range, EMI maths, slowest-month affordability, name matching.
  - `session.test.js`: save, load, event, photo put/get and delete, using the in-memory store.
- **Files:** `tests/*.test.js`, `package.json` (`"test": "node --test"`).
- **Done when:** `npm test` passes locally with at least 20 checks.

### 0.2 CI on GitHub
- **Build:** `.github/workflows/test.yml` runs `npm ci && npm test` on Node 20 for every push and pull request.
- **Done when:** a green tick shows on the latest commit on GitHub; a test badge is added to the README.

### 0.3 Connect storage in an India region
- **Why:** the live site currently reports storage "memory", so saved sessions and bank requests are lost when the server restarts. It also needs to be in India (CR-4).
- **Build (team, in the Vercel dashboard):** create an Upstash Redis database in the **Mumbai (ap-south-1)** region if offered, connect it to the project, redeploy.
- **Done when:** `/api/config` on the live site reports the Redis store; a session started on one phone resumes after a redeploy.

### 0.4 Second AI provider and fallback
- **Why:** the free OpenAI tier runs out during demos. A failed demo in front of the panel is the worst outcome.
- **Build:** in `lib/ai.js`, if the main provider returns a rate-limit or server error, retry once with the other provider (when its key exists), then fall back to the scripted reply. The chat shows a small note when it is on the fallback.
- **Files:** `lib/ai.js`, `api/config.js`, `.env.example`.
- **Done when:** with an invalid OpenAI key and a valid Gemini key, the full flow still works; with neither, the scripted replies run and the note shows.

---

## Phase 1: Trust release v2.0 (30 November – 4 December)

### 1.1 Mask ID numbers on the phone (FR-17, FR-18, CR-6)
- **Why:** UIDAI rules allow storing an Aadhaar number only with the first 8 digits masked. Today, full photos are stored for 7 days and sent to the AI unmasked. This is the biggest single audit risk.
- **Build:**
  1. After a photo is taken, it is drawn on a canvas on the phone.
  2. **Automatic:** a digits-only text reader (Tesseract.js, Apache-2.0, loaded only on the documents step and cached) finds a 12-digit Aadhaar pattern or a long account number and blacks out all but the last 4 digits.
  3. **Guided fallback:** if no number is found, the owner (or facilitator) drags a black box over it, using an outline that shows where the number usually sits on the card. "Send" stays disabled until a mask is placed.
  4. **Check:** the masked image is read once more on the phone; if more than 4 digits of the number are still visible, the owner is asked to mask again.
  5. Only the masked image is uploaded, stored or sent to `/api/read-doc`.
  6. Option to upload UIDAI's own "masked Aadhaar" PDF or image instead.
- **Files:** `public/app.js` (capture and upload path), new `public/mask.js`, `api/read-doc.js` (reject images flagged as unmasked).
- **Done when:** on 20 sample images (synthetic cards, including blurred and tilted ones), stored images and AI requests contain no more than the last 4 digits; the browser network log shows only masked images leaving the phone.
- **Measure:** the extra download size of the text reader on a 3G profile, recorded in the PR.

### 1.2 Shorter photo retention (CR-4)
- **Build:** photos expire after 72 hours instead of 7 days (separate TTL for photo keys in `api/session.js`). The privacy notice and README are updated to match.
- **Done when:** a test confirms the photo key TTL is 72 hours and the conversation TTL is still 7 days.
- **Update (27 Nov):** superseded. Photos are no longer stored at all; the owner carries a PIN-protected QR file instead (R3 in the tracker).

### 1.3 India-region hosting and a data-flow page (CR-4, CR-7)
- **Why:** RBI requires LSP data to be on servers in India.
- **Build:**
  - `vercel.json`: set the functions region to Mumbai (`"regions": ["bom1"]`).
  - Confirm the Upstash region from step 0.3.
  - AI providers: check each one's data-retention and region options and write down exactly what applies. Where no India option exists, only masked images and text are sent, and the policy says so.
  - New `docs/DATA_FLOW.md`: a diagram of every piece of data, where it goes, how long it is kept, and who processes it.
- **Done when:** the deployed function logs show the Mumbai region; `docs/DATA_FLOW.md` matches the PRD data inventory.

### 1.4 Spoken trust opener (FR-3, CR-8)
- **Why:** scammers also call in Kannada. Trust comes from saying the opposite of what scammers say.
- **Build:** the first message of every session, read aloud and shown as text in the chosen language: "I am Saathi, an AI helper. I am not the government and not a bank. Saathi is free. I will never ask for money, an OTP or your PIN. I cannot promise a loan; the bank decides. You can ask for a person at any time." Add a "Talk to a person" button to the chat menu (FR-34).
- **Files:** `public/app.js` (strings for kn, hi, en; te in step 3.2).
- **Done when:** the opener plays in all three languages, and a native speaker has checked the Kannada and Hindi text.

### 1.5 Microphone consent each session (FR-2, CR-3)
- **Build:** before the first voice input in each session, a one-tap consent: "Saathi will use your microphone only while you hold the button. Your voice is not saved." Text and buttons always work without it. Saathi never asks for contacts, gallery or location.
- **Done when:** a new session asks for consent once; refusing it leaves a working text flow; no audio is stored on the server (checked in `api/transcribe.js`).

### 1.6 Grievance officer, complaints and policies (FR-32, FR-33, CR-5, CR-9)
- **Team decision needed:** which team member is the named grievance officer, and the contact address to publish.
- **Build:**
  - `public/privacy.html`: what is collected, why, how long, every processor named (Vercel, Upstash, OpenAI, Gemini), how to delete, how to complain.
  - In-app "Complain" option: records the complaint in the session, shows the response time, and links to RBI's complaint portal (cms.rbi.org.in) and Sachet (sachet.rbi.org.in).
  - Age check (18+) at the start (CR-9).
- **Done when:** the privacy page and complaint option are reachable from every screen; README compliance rows for paras 11 and 13 move to Done.

**End of Phase 1:** tag `v2.0`, redeploy, update the README tables, and re-take the deck's compliance slide.

---

## Phase 2: Credibility release v2.1 (5–13 December)

### 2.1 Published rule table with clause citations (FR-8, FR-11)
- **Why:** the chartered accountant on the panel will check citations. A link to a scheme's home page is not enough.
- **Build:** move scheme rules into `rules/schemes.json`. Each rule has an ID, the condition, the official document, page or clause, a link, and a "last verified" date. `public/engine.js` reads the table; the chat and the bank file show the clause and date next to each check. Every result says "you may be eligible; the bank decides".
- **Done when:** every check in the bank file links to a clause; a test fails if any rule lacks a source or a date.

### 2.2 CGFMU fix and PMFME rule (FR-9, FR-10)
- **Why:** MUDRA loans are guaranteed under CGFMU (run by NCGTC), not CGTMSE. Food processing is the chairperson's portfolio.
- **Build:**
  - Guarantee check: MUDRA-category loans show **CGFMU**; other eligible micro loans show CGTMSE.
  - PMFME rule for micro food-processing units, from the official scheme guidelines, with the source and date.
  - The demo persona becomes a woman-led SHG food unit (pickles and papad) so PMFME shows in the demo.
- **Done when:** tests cover a ₹1.5 lakh MUDRA loan (CGFMU shown) and a food-processing case (PMFME checked).

### 2.3 Number read-back (FR-4, FR-5)
- **Why:** a wrong amount heard by speech recognition ("lakh" versus "thousand") is the most dangerous voice error.
- **Build:** every amount the owner speaks is repeated in words and digits and confirmed with Yes / Change. Questions outside the rule table get "I don't know; please ask your branch".
- **Done when:** in mock mode, every amount entered by voice goes through read-back before it is saved.

### 2.4 Facilitator (JanAI Café) mode (FR-24 to FR-26)
- **Why:** the brief expects an assisted path through a JanAI Café; 90% of rural respondents need help even with a smartphone.
- **Build:**
  - "I am helping someone" option at the start: facilitator name and centre.
  - The header shows "Assisted by <name>"; the audit log records the facilitator.
  - The read-back and spoken "yes" must come from the owner; the screen addresses the owner, and the code is marked as going to the owner's phone (simulated).
  - Facilitator view: their files and earnings per owner-approved file.
- **Limit we state openly:** the prototype can't prove who spoke the "yes"; a real build sends the code by SMS to the owner's own number.
- **Done when:** a full assisted session runs end to end, and the bank file shows who assisted.

### 2.5 Account Aggregator sandbox (FR-15)
- **Why:** one real action in an external system meets the brief's "agentic" bar and moves a row from Simulated to Real sandbox.
- **Build (team):** sign up for a free AA sandbox (Setu or Finvu) and add its keys to Vercel.
- **Build (code):** new `api/aa.js` creates a consent request (purpose: this loan, 12 months, the bank as the data user), handles the return, fetches sandbox statements and passes them to the rules engine.
- **Fallback:** if sign-up isn't approved by 10 December, keep the simulated flow and label it.
- **Done when:** a sandbox consent is approved and its statement drives the affordability check in the live app.

### 2.6 Recovery step and audit log (FR-19, CR-7, CR-8)
- **Build:**
  - When a photo is blurred or a field can't be read, Saathi explains why and asks again; the session resumes from the same step after closing the browser.
  - Audit log per session: each AI call (purpose, model, input type, outcome), consent, approval and bank event, with times. Shown on the bank dashboard; kept 180 days.
- **Done when:** the demo shows a blurred passbook being re-requested; the audit log lists every step.

### 2.7 Responsive and accessibility fixes
- **Build:** the phone frame and input bar fit a 1366×768 laptop; sample chips don't stack tall; speaker buttons become 44 px tap targets; no text under 12 px; checked at 320, 390, 768 and 1366 px.
- **Done when:** a screenshot at each width shows no overflow and the input bar visible.

### 2.8 Security headers and shared rate limits
- **Build:** add Content-Security-Policy, Strict-Transport-Security and Referrer-Policy in `vercel.json`; move per-device and daily limits from memory to Redis so they hold across servers.
- **Done when:** a header check shows all headers; the rate limit holds across two parallel requests to different instances.

**End of Phase 2:** tag `v2.1`, redeploy, update README tables, re-take demo screenshots.

---

## Phase 3: Finale release v2.2 (14–15 December)

### 3.1 Assurance pack (CR-8)
- **Build:** a `docs/assurance/` folder, and one deck slide that summarises it:
  - `model-card.md`: what each AI call does, model, inputs, limits.
  - `red-team.md`: results of step F7 (each attack, outcome, fix).
  - `threat-model.md`: who could misuse Saathi and how it is stopped.
  - `free-ai-map.md`: each RBI FREE-AI expectation and where Saathi meets it.
  - `fairness.md`: method, results, the synthetic-data limit, and the plan to re-audit on pilot data.
  - `incident-runbook.md`: the CERT-In 6-hour report and the DPDP breach steps.
- **Done when:** every file exists and is linked from the README.

### 3.2 Telugu flow (FR-6)
- **Build:** add Telugu to the language choice, fixed strings and the trust opener, with Telugu voice in and out where the phone supports it.
- **Done when:** a native Telugu speaker (F8) has checked it; the demo can switch to Telugu.

### 3.3 Funnel view and counterfactual test (FR-29, FR-30)
- **Build:** the bank dashboard shows the funnel (eligible → complete → owner-approved → bank-requested → sanctioned) and a "flip gender or region" button that shows the score doesn't change.
- **Done when:** both show in the demo; a test confirms the flip changes nothing.

### 3.4 Lyzr guardrails (optional, only if credits are confirmed)
- **Build:** wrap the conversation call in Lyzr's prompt-injection and PII checks. Eligibility stays in `engine.js`; approval stays with the owner.
- **Skip if:** credits are not confirmed by 12 December. Say so in the pitch rather than show a half-built integration.

### 3.5 Freeze and submit
- Tag `v2.2`; redeploy; check the live site in a private window and on a cheap Android phone.
- Update the README, the deck (new screenshots, compliance slide, assurance slide, field-evidence slide) and the backup copy of the deck.
- Submit before the confirmed deadline.

---

## Phase 4: Rehearsal (16–26 December)

| Step | What |
|---|---|
| 4.1 | A 3-minute demo script with the SHG food-unit persona: trust opener → talk → schemes with clauses → "borrow less" → masked documents → recovery → approval → bank request in chat → funnel |
| 4.2 | Hard-question drill, every team member: who pays and why; what happens when documents disagree; where the data lives; what is simulated; why the score is not a credit decision; how Saathi differs from JanSamarth and JanAI |
| 4.3 | Backup plan: scripted demo page, a recorded video of the live flow, the offline deck copy, and a phone hotspot |
| 4.4 | One rehearsal in front of someone outside the team, timed |

---

## Field track (team, in parallel)

| Step | What | Target | Feeds |
|---|---|---|---|
| F1 | Email the organisers: scoring weights, submission format, real deadline, jury, Lyzr credit terms | 1 Dec | Whole plan |
| F2 | Interview 10–20 owners (tailors, dairy, food processing, SHG units) with the brief's field questions; record consent; collect quotes and numbers | 8 Dec | Deck, PRD section 2 |
| F3 | Interview 2–5 branch managers or credit officers: what they need before saying yes, hours lost per incomplete file, whether ₹1,000 per file works | 8 Dec | Business model, cost calculator seed |
| F4 | Ask for one letter of intent or supportive email from a branch, BC, SHG federation or JanAI Café | 12 Dec | Pilot slide |
| F5 | Usability test with 3–5 low-literacy owners on a sub-₹8,000 Android phone on a slow network | 12 Dec | Success measures |
| F6 | Speech test on spoken amounts with 10+ Kannada and Hindi speakers; log errors | 12 Dec | Step 2.3, success measures |
| F7 | Red-team session: try to make Saathi promise a loan, quote a rate, ask for an OTP, accept a forged slip, send without approval | 14 Dec | Step 3.1 |
| F8 | Find a Telugu speaker to check the Telugu flow | 14 Dec | Step 3.2 |

## What we will not build

A new credit score, a multi-lender marketplace, schemes beyond PMFME, a phone (IVR) channel, a native app, real lending or eKYC. If a step slips, we cut from Phase 3 first, never from Phase 1.
