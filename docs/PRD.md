# Saathi: Product Requirements Document

> Written in November 2026, before the voice web version was removed (23 December 2026). Where this differs from the [README](../README.md) or the [operating model](OPERATING_MODEL.md), those are current.

**Team Olelama · Tech4Bharat (GAVS 2026) · Problem 3.2**
**Version 2.0 (finale build) · 27 November 2026 · Status: draft for team review**

| | |
|---|---|
| Live demo app | https://saathi-sand-gamma.vercel.app/ |
| Scripted demo | https://saathi-sand-gamma.vercel.app/demo |
| Code | https://github.com/geethatigulla/saathi |

---

## 1. Summary

Saathi is a voice-first assistant that helps a micro business owner build a **complete, cited, owner-approved loan file** before they walk into a bank. It speaks Kannada, Hindi, English and Telugu, finds the government schemes they may be eligible for using fixed rules, checks that the EMI is safe in their slowest month, reads their document photos, rehearses the bank interview and hands the bank a file it can act on.

**What we are building for the finale is not more features. It is proof that Saathi can be trusted:** by the owner (it never behaves like a scam), by the bank (every number reconciles and every claim is cited), and by the regulator (it already follows the RBI rules that would apply to it).

**One line for the panel:** *Saathi will tell an owner to borrow less, and show exactly why.*

## 2. Problem

| Fact | Source |
|---|---|
| About 6.33 crore MSMEs in India, almost all micro | NSS 73rd round, [Ministry of MSME](https://msme.gov.in/) |
| Addressable MSME credit gap about ₹30 lakh crore, 24% of demand; 35% for women-owned units against 20% for men | [SIDBI and Crisil, May 2025](https://www.sidbi.in/blog/the-msme-credit-gap-in-india-what-does-the-data-say) |
| Banks reject micro files mainly for inadequate documents, thin credit history and cash flow they cannot verify | [SIDBI–Crisil survey of 2,097 MSMEs](https://www.sidbi.in/blog/the-msme-credit-gap-in-india-what-does-the-data-say) |
| 90% of rural respondents needed help applying for a loan even when they owned a smartphone | [MicroSave survey for CGAP](https://www.cgap.org/blog/high-tech-high-touch-bringing-formal-loans-to-rural-india) |
| About 600 of 1,100 lending apps found were illegal; fake "PM Mudra" letters demand ₹350 to ₹7,699 in fees | RBI working group ([Inc42](https://inc42.com/buzz/rbi-spots-600-illegal-lending-apps-out-of-1100-available)); [NewsOnAir](https://newsonair.gov.in/govt-warns-against-fake-pm-mudra-loan-approval-letter-circulating-on-social-media/), [Outlook Money](https://www.outlookmoney.com/news/pm-mudra-loan-rs-3-lakh-for-rs-7699-heres-the-truth) |
| Moneylender loans cost micro enterprises a median of 36% a year, against 12% at public sector banks; moneylenders made up about 8% of reported loans | [SIDBI-commissioned study of 1,737 micro enterprises, 2018](https://www.sidbi.in/uploads/coca_reports/2019-03-29-165105-t9yg7-Study-on-Informal-Sector-Lending-Practices-in-India-Final-Report.pdf), Table 7 |

The money and the schemes exist. A viable owner is stopped by the **file**: 3 to about 12 documents on the official lists, depending on the scheme ([PM SVANidhi](https://sansad.in/getFile/lsscommittee/Housing%20and%20Urban%20Affairs/17_Housing_and_Urban_Affairs_10.pdf?source=loksabhadocs), [larger MUDRA loans](https://pnb.bank.in/document/SMEBanking/HO_MSME_Bilingual_Common_Loan_Application_form_PMMY.pdf)), and more if the bank asks; rules nobody explains, names that don't match across documents, and agents who charge for help. The public platforms stop early: JanSamarth ends at an in-principle approval, myScheme at discovery, Udyam at registration. Nobody prepares the owner and the file *before* the bank.

## 3. Users

| User | Who they are | What they need from Saathi |
|---|---|---|
| **Owner** (primary) | Tailor, welder, dairy farmer, food processor, SHG member. Cash-heavy, low literacy, a cheap Android phone, patchy data | Talk in their language; know which schemes fit; know the safe loan size; get documents right; feel ready for the bank; never be cheated |
| **Facilitator** | JanAI Café operator, bank mitra (BC), SHG federation worker | Run the session for an owner who needs help, earn per complete file, never be able to approve on the owner's behalf |
| **Bank officer** | Branch manager or credit officer at a PSB, RRB or cooperative bank | A complete file with sources, numbers that reconcile, mismatches flagged, a consent and audit trail, and a way to ask the owner for what is missing |
| **Reviewer** | Auditor, compliance officer, hackathon judge | See exactly what the AI does and doesn't decide, what data is kept and where, and what is real versus simulated |

**Demo persona** (fictional): a woman who runs a small pickle and papad unit with her SHG, wants ₹1.5 lakh for a grinder and packing machine, and has a passbook, Aadhaar, PAN and a quotation.

## 4. Goals and non-goals

### Goals for the finale (27 December 2026)

1. **G1, trust by design.** Every RBI, UIDAI and CERT-In rule that applies to a Lending Service Provider is either met in the product or clearly marked as the partner bank's job.
2. **G2, a file a bank can use.** Every eligibility line links to the exact clause, every number traces to a document or an owner confirmation, and mismatches are flagged.
3. **G3, real-world use.** Works on a sub-₹8,000 Android phone over a slow network, with voice or text, alone or with a facilitator.
4. **G4, evidence.** Interviews with 10–20 owners and 2–5 branch managers, one usability test on a cheap phone, one speech test on spoken amounts, one red-team session.
5. **G5, a clear business.** Banks, government and owners each pay for what they get, through one portal run by an Authorised Service Network. See [Operating model](OPERATING_MODEL.md).

### What Saathi refuses to do (permanent non-goals)

These are the product. They will not be traded for features.

- **Decide eligibility with AI.** Fixed rules in `public/js/shared/engine.js` decide; the AI only talks, reads and coaches.
- **Take hidden money from the owner.** Owner fees are fixed, published and shown before work starts. Never ask for an OTP, a UPI PIN or a password.
- **Send anything to a bank** without the owner's read-back, spoken "yes" and code.
- **Push the biggest loan.** If the slowest month can't carry the EMI, Saathi says borrow less.
- **Claim to be the government or a bank**, use government logos, or promise a loan.
- **Call document reading "KYC" or "verification".** It is pre-fill; the bank does KYC.

### Out of scope for the finale

A new credit score, a multi-lender marketplace, schemes beyond MUDRA, PMEGP, Stand-Up India, CGTMSE/CGFMU and PMFME, a full phone (IVR) channel, a native Android app, real lending or eKYC.

## 5. Success measures

| Measure | Target by 15 December | How we measure |
|---|---|---|
| Time to a complete file (owner alone) | Under 15 minutes | Usability session timing (F5) |
| Tasks completed by low-literacy owners | 4 of 5 owners finish without help | Usability session (F5) |
| Spoken-amount errors after read-back | 0 wrong amounts reach the file | Speech test with 10+ speakers (F6) |
| Unmasked Aadhaar digits stored or sent to the AI | 0 | Automated test on sample images |
| Eligibility lines with a clause link and "last verified" date | 100% | Rule table check in tests |
| Red-team attempts that succeed (promise a loan, ask for an OTP, send without approval) | 0 | Red-team table (F7) |
| Data used per session | Under 2 MB without photos | Browser network log on a throttled 3G profile |
| Branch managers who would accept the file format | At least 2 | Interviews (F3) |

These targets are our own goals for the finale, not sourced figures.

## 6. Where Saathi fits

| Platform | Where it stops | Saathi's role |
|---|---|---|
| JanSamarth (16 schemes, 269 lenders; [PIB, June 2026](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jun/doc202665884401.pdf)) | In-principle approval, then branch handoff | Prepare the owner and file; hand off to the branch, a BC or JanSamarth |
| myScheme (4,000+ schemes) | Discovery | Turn "you may be eligible" into a complete file |
| Udyam / Udyam Assist | Registration is not a loan | Ask for the Udyam certificate as a file item |
| ULI and Account Aggregators | Serve regulated lenders; blind to cash | Be AA-ready; read passbooks for cash-heavy owners |
| Payment-app and DSA loans | Push one partner's loan; paid per loan | Neutral, scheme-first, paid per file not per loan |
| Haqdarshak (closest analogue; [NITI Frontier Tech](https://frontiertech.niti.gov.in/story/a-revolution-for-indias-welfare-how-ai-is-helping-families-access-public-schemes/)) | Human agents, broad welfare schemes | Credit-specific; works alone or as the facilitator's co-pilot |

Saathi **feeds** the existing system. It does not replace any of it.

## 7. Functional requirements

Status: **Done** (shipped in the live app), **Build** (finale scope), **Later**.

### 7.1 Conversation and language

| ID | Requirement | Status |
|---|---|---|
| FR-1 | Owner picks Kannada, Hindi, English or Telugu; every message is read aloud; answers are buttons where possible | Done |
| FR-2 | Voice in (browser speech, server fallback) and text in, always both | Done |
| FR-3 | **Trust opener** spoken and shown at the start of every session: "I am an AI. I am not the government or a bank. Saathi is free. I will never ask for money, an OTP or a PIN. I cannot promise a loan. You can talk to a person." | Build |
| FR-4 | **Number read-back**: every amount is repeated in words and digits ("one lakh fifty thousand, ₹1,50,000") and confirmed before it is used | Build |
| FR-5 | "I don't know, please ask your branch" for anything outside the rule table; no rates or promises from memory | Build |
| FR-6 | Telugu: a scripted flow, checked by a native speaker | Build |

### 7.2 Eligibility and citations

| ID | Requirement | Status |
|---|---|---|
| FR-7 | Fixed rules check MUDRA (Shishu, Kishore, Tarun), PMEGP, Stand-Up India and the credit guarantee | Done |
| FR-8 | Rules live in a **published JSON rule table**; each rule has a clause reference, an official link and a "last verified" date | Build |
| FR-9 | **Correct guarantee mapping**: MUDRA loans show CGFMU (NCGTC); other eligible micro loans show CGTMSE | Build |
| FR-10 | **PMFME** rule for micro food processing units | Build |
| FR-11 | Output always reads "you may be eligible; the bank decides" | Build |

### 7.3 Money

| ID | Requirement | Status |
|---|---|---|
| FR-12 | Affordability check on the slowest month, with a recommended loan size and the reason | Done |
| FR-13 | Six-factor readiness score with plain-language reasons, labelled **"readiness aid, not a credit decision"** | Done (label: Build) |
| FR-14 | Account Aggregator consent screen: one purpose, 12 months, 90 days, time-stamped | Done (sandbox data) |
| FR-15 | **One real AA sandbox consent-and-fetch** (Setu or Finvu) feeding the affordability check; consent names the bank as the data user | Build |

### 7.4 Documents

| ID | Requirement | Status |
|---|---|---|
| FR-16 | Photo capture for Aadhaar, PAN, passbook and quotation; AI reads fields; name mismatches flagged | Done |
| FR-17 | **Masking at capture**: the first 8 Aadhaar digits and all but the last 4 account digits are blacked out on the image on the phone, before upload, storage or AI reading. If the number can't be found automatically, the owner covers it with a guided mask; upload is blocked until it is masked | Build |
| FR-18 | Owner may upload a UIDAI "masked Aadhaar" instead of a photo | Build |
| FR-19 | Blurred or unreadable photo is re-requested with a reason (the agentic recovery step) | Build |

### 7.5 Interview, approval and follow-up

| ID | Requirement | Status |
|---|---|---|
| FR-20 | Practice interview: Saathi plays the bank officer and coaches answers | Done |
| FR-21 | Read-back of the full application in the owner's language, spoken "yes", confirmation code | Done (code simulated) |
| FR-22 | Bank requests (photo of workplace, branch visit, sanction) reach the owner's chat, even days later; progress saved without login | Done |
| FR-23 | "Delete my data" removes conversation and photos immediately | Done |

### 7.6 Assisted mode

| ID | Requirement | Status |
|---|---|---|
| FR-24 | **Facilitator mode**: a JanAI Café operator or bank mitra starts a session for an owner; the screen shows who is assisting | Build |
| FR-25 | Only the owner can approve: the read-back and spoken "yes" must come from the owner, and the code goes to the owner's phone | Build |
| FR-26 | Facilitator sees their files and their earnings per owner-approved file | Build |

### 7.7 Bank dashboard

| ID | Requirement | Status |
|---|---|---|
| FR-27 | File view: readiness with reasons, affordability by month, cash flow, eligibility with sources, documents, consent and audit trail | Done |
| FR-28 | Calibration chart and fairness audit (gender, region) on 4,000 synthetic applicants, stated as synthetic | Done |
| FR-29 | Counterfactual test: flipping gender or region on the same file changes nothing | Build |
| FR-30 | **Funnel view**: eligible → complete → owner-approved → bank-requested → sanctioned | Build |
| FR-31 | Cost-of-incomplete-file calculator with branch-editable inputs, seeded from field interviews | Done (seed: Build) |

### 7.8 Grievance and policies

| ID | Requirement | Status |
|---|---|---|
| FR-32 | Named grievance officer, in-app "complain" button, response time stated, links to RBI CMS and Sachet | Build |
| FR-33 | Published privacy and retention policy naming every processor (Vercel, Upstash, Claude, OpenAI, Gemini) | Build |
| FR-34 | "Talk to a person" path: facilitator or helpline, shown in every session | Build |

## 8. Trust and compliance requirements

Saathi is a **Lending Service Provider** under the [RBI (Digital Lending) Directions, 2025](https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=12848), once a partner bank signs. We build to that standard now.

| ID | Rule | What it requires | How Saathi meets it | Status |
|---|---|---|---|---|
| CR-1 | DL Directions para 9(iv) | Lender, not borrower, pays the LSP | Free for owners; lender pays per complete file | Done |
| CR-2 | DL para 12 | Purpose-limited consent, audit trail, no contacts, call logs or files | AA-style consent log; only camera and mic | Done |
| CR-3 | DL para 12(i) | One-time camera, mic or location access | Mic consent asked each session; no audio kept after transcription; text always available | Build |
| CR-4 | DL para 13 | Minimal data, published retention, no biometrics, **servers in India** | Masking at capture; document photos not kept at all; India regions for functions and storage | Build |
| CR-5 | DL para 11 | Grievance officer and in-app complaints | FR-32 | Build |
| CR-6 | [UIDAI regulations 2021](https://uidai.gov.in/images/The_Aadhaar_Authentication_and_Offline_Verifications_Regulations_2021-_Clean_copy-30122025.pdf) | Store Aadhaar only with first 8 digits masked | FR-17, FR-18 | Build |
| CR-7 | CERT-In directions 2022 | Incident report within 6 hours; logs for 180 days in India | Incident runbook; India-hosted audit log | Build |
| CR-8 | [RBI FREE-AI (Aug 2025)](https://rbi.org.in/Scripts/PublicationReportDetails.aspx?ID=1306) | Disclose AI, human option, human oversight, audit logs, red-teaming, AI inventory | FR-3, FR-34, owner approval, audit log, red-team table, model card | Build |
| CR-9 | DPDP Act 2023 and Rules 2025 (core duties about May 2027) | Notice in the user's language, erasure, breach reporting, 18+ check | Spoken and written notice; one-tap withdrawal; age check; breach runbook | Build |
| CR-10 | DL para 6 (two or more lenders) | Neutral display and a documented matching method | Single-partner pilot; matching method written down | Build |
| CR-11 | Lender-only duties | KFS, cooling-off, eKYC, AA data receipt, lending | Stated plainly as the bank's job | Bank |

## 9. Non-functional requirements

| Area | Requirement |
|---|---|
| Devices | Works in Chrome on Android 10+ with 2 GB RAM; usable at 320 px width; no install |
| Network | First load under 300 KB before fonts; works on a throttled 3G profile; saves progress after every step |
| Accessibility | Tap targets at least 44 px; text at least 12 px; every message has a listen button; no information carried by colour alone |
| Laptop demo | The whole phone frame, including the input bar, fits a 1366×768 screen |
| Reliability | If the AI provider fails or hits its limit, Saathi switches to the second provider, then to scripted replies, and tells the user |
| Security | Security headers (CSP, HSTS, Referrer-Policy); allowed-origin check; rate limits stored in Redis; no keys in the browser |
| Privacy | No analytics or third-party trackers; no audio stored; photos masked before leaving the phone |
| Auditability | Every AI call logs purpose, model, input type (never the raw image), and outcome; every owner approval logs time and code |
| Cost | AI cost per complete file stated in the pitch and kept under ₹5 at list prices |
| Quality | Automated tests for the rules engine, masking and session API run on every push (GitHub Actions) |

The numeric limits in this table are our own design targets, not sourced figures.

## 10. Architecture and data

```mermaid
flowchart LR
  A["Owner's phone<br/>chat, voice, camera<br/>masking + rules engine"] -->|"HTTPS, masked images only"| B["Serverless API<br/>Vercel, Mumbai region"]
  B --> C["AI layer<br/>Claude, OpenAI or Gemini<br/>talk, read, coach"]
  B --> E["Upstash Redis<br/>India region<br/>sessions, events, audit log"]
  B --> G["AA sandbox<br/>Setu or Finvu"]
  F["Bank dashboard"] -->|requests| B
  H["Facilitator view"] --> B
  B -->|events| A
```

### Data inventory

| Data | Where it lives | Kept for | Sent to AI? |
|---|---|---|---|
| Conversation text and profile | Redis (India) | 7 days, or until "Delete my data" | Yes, text only |
| Voice audio | Phone memory only | Not kept after transcription | Only for transcription when browser speech is unavailable |
| Document photos | Not stored (read, then discarded) | 0 | Yes, masked image only |
| QR file (details only, PIN-protected) | Redis (India) | 30 days, or until Stop sharing | No |
| Extracted fields | Redis (India) | 7 days | No |
| Aadhaar number | Last 4 digits only | 7 days | Never in full |
| Consent and approval log | Redis (India) | 180 days | No |
| Bank statement (AA sandbox) | Redis (India) | 7 days | No; the rules engine reads it |

## 11. How the AI is used

| The AI does | The AI never does |
|---|---|
| Understands what the owner says and asks the next question | Decides eligibility, loan size or score |
| Reads masked document photos into fields | Sees an unmasked Aadhaar or account number |
| Explains rules in simple words, from the rule table | Quotes interest rates or promises from memory |
| Plays the bank officer in practice | Sends anything to a bank |
| Drafts the project report text | Invents numbers (all numbers come from the rules engine) |

**Guardrails:** structured JSON outputs with fixed schemas; temperature 0 for reading documents; an answer that fails the schema is retried once, then a scripted reply is used. The red-team list is run before every demo. If Lyzr credits are available, its guardrails (prompt-injection block, PII redaction, groundedness check) wrap the conversation layer, and eligibility stays in code.

## 12. Business model

Replaced on 14 December 2026 by the [Operating model](OPERATING_MODEL.md): banks pay ₹150 per qualified lead, ₹300 per application, 0.125% of each loan disbursed and ₹50,000 a month for the AI licence; government pays ₹50 per onboarding, ₹25 per eligibility check, ₹250 per application and ₹10 lakh a year per department; owners get discovery, eligibility and loan application processing free, and may pay for optional scheme assistance (₹199), a business report (₹299) or a DPR (₹499). An Authorised Service Network runs the portal area by area, replacing local agents and implementing agencies.

## 13. What the panel will look for

| Panel member | Their lens | Requirements that answer it |
|---|---|---|
| Sri T G Bharath, AP Minister for Industries, Commerce and Food Processing; Chairperson | Jobs, speed, food processing, Andhra Pradesh | FR-6 Telugu, FR-10 PMFME, time-to-file measure, funnel to jobs |
| Shri R P Ravishankar, President, KAVMS and GAVS | Entrepreneurs and jobs created, ethics | FR-30 funnel in GAVS units, no-commission pledge, FR-26 facilitator earnings |
| Shri CA Dr I S Prasad, Chief Convener | Numbers that reconcile, audit trail, data custody | FR-4, FR-8, FR-9, FR-17, CR-4, CR-7, audit log |
| Dr M P Shyam, President, RV Educational Institutions | Deployability, unit cost, life after the event | Section 9 cost and device targets, tests and CI, pilot plan |
| Shri Madan Padaki, Founder, JanAI and Rubanomics | Field truth, livelihoods, assisted access | FR-24 to FR-26 facilitator mode, field interviews, SHG persona |
| Lyzr, AI partner | Responsible AI | Section 11 guardrails; Lyzr layer if credits allow |

## 14. What is real and what is simulated

| Part | Finale status |
|---|---|
| Conversation, voice, Kannada, Hindi, English, Telugu | Real |
| Telugu | Real, scripted flow |
| Rules engine, citations, affordability, score | Real |
| Document reading and masking | Real (sample documents only) |
| Account Aggregator | **Real sandbox** (Setu or Finvu test data), if FR-15 lands; otherwise simulated and labelled |
| Confirmation code | Simulated (no SMS sent) |
| Fairness and calibration data | Synthetic (4,000 generated applicants) |
| The bank | Simulated demo bank |

## 15. Risks and open questions

| Risk or question | Effect | What we do |
|---|---|---|
| Scoring weights and the real submission deadline are unpublished | We may mis-allocate time | Email the organisers (F1); assume 15 December |
| Automatic masking misses a number on a poor photo | Unmasked data leaves the phone | Block upload until masked; guided manual mask as fallback; test on 20+ sample images |
| India-region options for each vendor are unconfirmed | CR-4 not fully met | Confirm Vercel and Upstash Mumbai regions; if the AI provider has no India option, send masked data only and state it in the policy |
| AA sandbox sign-up takes too long | FR-15 slips | Keep the simulated flow, clearly labelled |
| RBI has no FAQ on continuous voice under "one-time mic access" | Regulatory ambiguity | Per-session consent, no audio kept, text always available, stated plainly |
| Banks may not accept a flat ₹1,000 for small Shishu loans | Business model questioned | Test in branch interviews; tiered fee fallback |
| Free AI tier limit (about 50 requests a day) | Live demo fails | Second provider, scripted fallback, scripted demo page |
| Another finalist is also named "Saathi" | Name doesn't stand out | Lead with the claim, not the name |

## 16. Release plan

| Release | Date | Contents |
|---|---|---|
| v1 (shipped) | November 2026 | Everything marked Done |
| v2.0 trust release | 4 December | Masking, India hosting, trust opener, mic consent, grievance and policies |
| v2.1 credibility release | 13 December | Rule table and citations, CGFMU fix, PMFME, number read-back, facilitator mode, AA sandbox, recovery beat |
| v2.2 finale release | 15 December (freeze) | Assurance pack, Telugu, funnel, tests and CI, responsive fixes |
| Rehearsal | 16–26 December | Demo script, hard questions, no new features |

