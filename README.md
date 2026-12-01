# Saathi — voice-first loan file builder for small businesses

**Team Olelama · Tech4Bharat (GAVS 2026) · Problem 3.2: viable small businesses cannot reach formal credit or the schemes meant for them**

| | |
|---|---|
| **Live demo app** | https://saathi-sand-gamma.vercel.app/ |
| **Scripted demo (no AI calls)** | https://saathi-sand-gamma.vercel.app/demo |
| **Code** | https://github.com/geethatigulla/saathi |
| **Product requirements** | [docs/PRD.md](docs/PRD.md) |
| **Build plan to the finale** | [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md) |
| **WhatsApp setup** | [docs/WHATSAPP_SETUP.md](docs/WHATSAPP_SETUP.md) · test chat at `/wa-sim.html` |

A tailor, welder, dairy farmer or SHG member talks to Saathi in Kannada, Hindi or English, by voice or text. Saathi finds the government schemes they qualify for, checks that the EMI is safe even in their slowest month, reads their document photos, rehearses the bank interview with them, and builds a complete, cited loan file. Nothing reaches the bank until the owner says yes.

---

## Contents

- [The problem](#the-problem)
- [Where Saathi fits](#where-saathi-fits)
- [What Saathi does](#what-saathi-does)
- [How it meets the brief](#how-it-meets-the-brief)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Run it locally](#run-it-locally)
- [Deploy your own copy](#deploy-your-own-copy)
- [Environment variables](#environment-variables)
- [Project structure](#project-structure)
- [Trust and compliance](#trust-and-compliance)
- [What is real and what is simulated](#what-is-real-and-what-is-simulated)
- [Plan to the finale](#plan-to-the-finale)
- [Data sources and resources](#data-sources-and-resources)

## The problem

India has about **6.33 crore MSMEs**, almost all of them micro enterprises (NSS 73rd round, Ministry of MSME). SIDBI and Crisil estimate the sector's **addressable credit gap at about ₹30 lakh crore, 24% of its credit demand**; for women-owned MSMEs the gap is 35%, against 20% for men (May 2025).

The money and the schemes exist. What stops a viable business is the file: 15–20 documents, scheme rules nobody explains, name mismatches between documents, and agents who charge for help. Many end up with a moneylender at 24–36% a year (figures from the Tech4Bharat brief).

## Where Saathi fits

India's public credit platforms are large but stop early for a micro owner. **JanSamarth** (16 schemes, 269 lenders, 54.10 lakh applications by June 2026) ends at an in-principle approval routed to a branch; **myScheme** stops at discovery; **Udyam Assist** registers informal units but registration is not a loan; the **Unified Lending Interface** and **Account Aggregators** serve regulated lenders and cannot see cash. Private lenders and payment apps sell their own or one partner's loan, and loan agents are paid per loan.

Nobody prepares the owner and the file before the bank: voice guidance in their language, documents made ready, a check that the EMI is affordable, and practice for the bank interview. Saathi does that last mile and **feeds** the existing system: a complete, cited file that a bank branch, a business correspondent, a JanAI Café facilitator or JanSamarth can take forward.

**What Saathi refuses to do** is the core of the design:

- It never decides eligibility with AI. Fixed rules decide, and every claim links to its official rule.
- It never takes money from the owner, and never asks for an OTP or a UPI PIN.
- It never sends anything to a bank without the owner's read-back, spoken "yes" and code.
- It never pushes the biggest loan. If the slowest month can't carry the EMI, it says borrow less.
- It never claims to be the government or a bank, and it cannot promise a loan.

## What Saathi does

**On WhatsApp** (the main channel): the owner sends "hi" to Saathi's number. Saathi asks the language, explains it is an AI and asks consent, then asks its questions with tap buttons and reads amounts back. Fixed rules pick the schemes and a safe loan amount. For documents, Saathi sends a safe link: the photo is **read on the owner's own phone** and only the few details the owner confirms (name, last 4 digits, year of birth, quotation seller and amount) are sent. **No document photo leaves the phone**, and UIDAI's masked Aadhaar is accepted. For scheme portals that ask for uploads, the page also makes a **ready-to-upload set on the owner's own phone**: copies compressed to the portal's size limit, named clearly, or one PDF, with an option to cover the Aadhaar number; the owner saves or shares them directly, and Saathi never receives them. After the owner approves, Saathi sends a QR and a PIN. Setup: [docs/WHATSAPP_SETUP.md](docs/WHATSAPP_SETUP.md). Until the Meta app is set up, the same bot runs at `/wa-sim.html`.

**In the browser** (the web version):

**On the owner's phone** (a WhatsApp-style chat that works in any phone browser):

1. **Talk** in Kannada, Hindi or English. Every message is read aloud; answers are buttons, never forms.
2. **Income**: upload a bank statement (read on the phone; only monthly totals kept), or let Saathi estimate from what the owner said. An estimate is labelled as an estimate everywhere, including in the bank's file.
3. **Schemes**: MUDRA (Shishu, Kishore, Tarun), PMEGP, Stand-Up India and CGTMSE are checked by fixed rules, each result linked to its official rule.
4. **Safe EMI**: if the slowest month cannot carry the EMI, Saathi recommends borrowing less and shows why.
5. **Documents**: four photos (Aadhaar, PAN, passbook, quotation). Before a photo leaves the phone, Saathi finds the Aadhaar and account numbers and blacks out all but the last 4 digits; the owner checks it. Saathi then reads the covered photo and catches name mismatches.
6. **Practice interview**: Saathi plays the bank manager and coaches the answers.
7. **Approve and get a QR**: the full application is read back; the owner says "yes" and confirms a code. Saathi then gives the owner a QR code and a 4-digit PIN. At the bank branch, DIC, CSC or JanAI Café, whoever fills the scheme form scans the QR, types the PIN the owner tells them, and sees the details in form order with copy buttons. The QR can be printed (without the PIN).
8. **The owner stays in control**: Saathi tells the owner each time the file is opened, warns them after 5 wrong PINs (the file then locks for 15 minutes), and offers Stop sharing. The QR expires after 30 days. Progress is saved without a login.

**On the QR page** (`/file.html`, opened by scanning): a PIN screen, then the application details in form order with copy buttons, every eligibility rule with its source, loan and affordability, monthly income with its source, documents read (no photos are kept), and the consent and approval trail. Print to PDF.

**On the preview dashboard beside the chat** (for trying both sides on one screen): a cluster view of files; the loan file (readiness score with reasons, affordability by month, cash flow, eligibility with sources, documents, consent and audit trail, seasonal EMI suggestion); the model's calibration and fairness audit; and a calculator for what an incomplete file costs the branch.

## How it meets the brief

| The brief asks | How Saathi does it |
|---|---|
| Every eligibility claim cites its source | A deterministic rules engine decides eligibility; every check links to the scheme's official page. The AI never decides eligibility. |
| Risk assessment that is calibrated, fair and explainable | A six-factor scorecard with plain-language reasons; a calibration chart and a gender and region fairness audit run live on 4,000 synthetic applicants; gender, caste, religion, region, name and marital status are never inputs. |
| Data used only with consent | Income is used only for this file, from a statement the owner chooses or an estimate they ask for, logged with the time. The microphone is used only after the owner allows it. "Delete my data" removes the conversation, photos and shared file at once. |
| The entrepreneur approves every application | The application is read back in the owner's language and needs a spoken "yes" plus a confirmation code. |
| Field questions; follow the money | Intake captures the brief's field questions (schemes heard of, last loan attempt, agent fees, records kept). The bank's money tab works out what an incomplete file costs, from inputs a branch manager can change. |
| Low literacy, weak connectivity, low-cost phones | Voice in and out, buttons instead of forms, opens from a link with nothing to install, the rules engine runs on the phone, short text and voice only. |

## Architecture

```mermaid
flowchart LR
  A["Owner's phone<br/>(chat, voice, photos)"] -->|HTTPS| B["Serverless API<br/>(Vercel functions)"]
  B --> C["AI layer<br/>OpenAI gpt-4o-mini<br/>(talk, read photos, coach)"]
  A --> D["Rules engine in the browser<br/>schemes, score, EMI"]
  B --> E["Upstash Redis<br/>saved sessions, bank events,<br/>photos (7-day expiry)"]
  F["Bank dashboard"] -->|requests| B
  B -->|events| A
```

The AI is used only for what language models do well: conversation, reading messy inputs and coaching. Every decision and every number comes from `public/engine.js`, which is deterministic and auditable.

## Tech stack

| Layer | Used in this build |
|---|---|
| Frontend | Plain HTML, CSS and JavaScript, no build step |
| Voice | Browser Web Speech API (speech recognition and synthesis); OpenAI speech-to-text and text-to-speech as a fallback |
| AI | OpenAI `gpt-4o-mini` with structured JSON outputs (Google Gemini supported as an alternative) |
| Rules and scoring | `public/engine.js`: scheme eligibility with sources, scorecard, affordability, cash flow, calibration and fairness audit |
| Backend | Node.js 20+ serverless functions on Vercel (`api/`) |
| Storage | Upstash Redis over its REST API (a local JSON file when run on your computer) |

## Run it locally

You need [Node.js 20 or newer](https://nodejs.org/).

**Without an AI key** (canned replies, to check the flow):

```bash
npm run mock
```

**With an OpenAI key:**

1. Copy `.env.example` to `.env` and put your key after `OPENAI_API_KEY=`.
2. Run:

```bash
npm run dev
```

Open http://localhost:3000. The scripted demo is at http://localhost:3000/demo.

**Tests:** `npm test` (rules engine, number masking, saved sessions and the shared file). They also run on every push. Saved conversations and photos go in `.data/` locally (git-ignored).

## Deploy your own copy

1. Import this repository in Vercel (framework preset: **Other**, no build command).
2. Add `OPENAI_API_KEY` under *Settings → Environment Variables*.
3. Add storage: *Storage → Create Database → Upstash for Redis* (free plan) and connect it to the project. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`.
4. Optional: set `ALLOWED_ORIGIN` to your site's address so only your site can call the API.
5. Redeploy.

Without Redis the app still works, but progress is lost when the server restarts, and the welcome screen says so.

## Environment variables

| Name | Needed | What it does |
|---|---|---|
| `OPENAI_API_KEY` | Yes (or `GEMINI_API_KEY`) | Key for the AI layer |
| `GEMINI_API_KEY` | Optional | Use Google Gemini instead of OpenAI |
| `AI_PROVIDER` | Optional | `openai` or `gemini` |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | For saving | Upstash Redis (added by Vercel), or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` |
| `ALLOWED_ORIGIN` | Recommended | Comma-separated list of sites allowed to call the API |
| `RATE_PER_IP_HOUR`, `DAILY_CALL_CAP` | Optional | Soft limits (defaults: 150 an hour per device, 3,000 a day) |
| `SERVER_TTS` | Optional | `0` turns off server text-to-speech and uses the phone's own voice |
| `MOCK_AI` | Optional | `1` returns canned replies with no AI calls |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | For WhatsApp | Meta WhatsApp Cloud API ([setup](docs/WHATSAPP_SETUP.md)) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | For the Twilio route | Checks Twilio's signature and sends notices ([setup](docs/WHATSAPP_SETUP.md)) |
| `PUBLIC_URL` | For WhatsApp | The site address used in links sent on WhatsApp |
| `GRIEVANCE_OFFICER`, `GRIEVANCE_EMAIL` | Recommended | Named grievance officer shown in Help and on the privacy page |

## Project structure

| Path | What it is |
|---|---|
| `public/index.html`, `public/styles.css`, `public/wa.css` | The page; `wa.css` is the WhatsApp-style chat screen |
| `public/app.js` | Owner chat (voice, text, photos), saved sessions and bank dashboard |
| `lib/bot.js`, `lib/channel.js`, `lib/wa.js`, `lib/qrpng.js`, `lib/files.js` | WhatsApp bot: the conversation, saving each owner's chat, sending through Meta's Cloud API, the QR image, the shared QR file |
| `api/whatsapp.js`, `api/twilio.js`, `api/wa-docs.js`, `api/wa-sim.js`, `api/qr.js` | WhatsApp webhooks (Meta Cloud API and Twilio), the safe photo page's endpoint, the test chat, QR images for Twilio |
| `lib/twilio.js` | Twilio route: numbered options, TwiML replies, signature check |
| `public/docs.html`, `public/docs.js`, `public/docread.js`, `public/pdf.js`, `public/sheet.css` | Safe document page opened from WhatsApp: reads photos on the phone, owner confirms, only text is sent |
| `public/wa-sim.html` | Test chat that talks to the same bot |
| `public/mask.js` | Covers Aadhaar and account numbers on the phone before a photo is sent |
| `public/file.html`, `public/file.js` | The page that opens from the owner's QR (PIN first) |
| `public/vendor/qrcode.js` | QR code generator by Kazuhiko Arase (MIT) |
| `public/privacy.html` | Privacy, retention, processors and complaints |
| `tests/`, `.github/workflows/test.yml` | Automated tests and CI |
| `scripts/complaints.mjs` | Lists complaints for the grievance officer |
| `public/engine.js` | Rules engine: eligibility with sources, scorecard, affordability, sandbox statements, CSV reader, synthetic calibration and fairness audit |
| `public/demo.html` | Scripted walkthrough of a full case; works with no AI |
| `public/sample-statement.csv` | Sample bank statement for the CSV upload |
| `api/agent.js` | Conversation, explanations, interview coach, project report |
| `api/read-doc.js`, `api/transcribe.js`, `api/speak.js` | Document photos, voice in, voice out |
| `api/session.js`, `lib/store.js` | Saved conversations, the QR file and PIN check, open notices, complaints |
| `api/config.js` | Tells the page which AI and storage the server has |
| `lib/ai.js` | AI calls (OpenAI or Gemini, each the other's fallback), retries, limits, mock mode |
| `dev-server.js` | Local runner that behaves like Vercel |
| `docs/PRD.md`, `docs/BUILD_PLAN.md` | Product requirements and the step-by-step build plan |
| `site/index.html`, `saathi-demo.html` | Earlier single-file version of the scripted demo |

## Trust and compliance

Under the **RBI (Digital Lending) Directions, 2025**, Saathi is a Lending Service Provider: it prepares files for a regulated lender. This table shows, honestly, where each requirement stands today.

| Requirement | Source | Status |
|---|---|---|
| The lender, never the borrower, pays the service provider | RBI Digital Lending Directions 2025, para 9(iv) | **Done**: free for owners; lender pays per complete file |
| Consent for a specific purpose, recorded, revocable | Directions para 12; Account Aggregator framework | **Done**: one purpose, 12 months of data, 90 days, time-stamped; "Delete my data" |
| No access to contacts, call logs or photo gallery | Directions para 12(i) | **Done**: only camera (for documents) and microphone |
| Owner approves every application | Tech4Bharat Problem 3.2 brief | **Done**: read-back, spoken "yes" and code |
| Every eligibility claim cites its source | Problem 3.2 brief | **Done**: each rule links to the official scheme page |
| Score is explainable and audited for gender and region | Problem 3.2 brief; RBI FREE-AI framework (Aug 2025) | **Done, with a limit**: audited on 4,000 synthetic applicants; real-world fairness needs pilot data |
| Aadhaar stored only with the first 8 digits masked | UIDAI Authentication and Offline Verification Regulations 2021 | **Done**: Aadhaar and account numbers are blacked out on the phone (all but the last 4 digits) before any photo is uploaded, stored or read by the AI; photos are not kept at all |
| Data stored on servers in India; logs kept 180 days in India | Directions para 13(iv); CERT-In directions (2022) | **In progress**: server functions set to Mumbai; the storage database must be created in the Mumbai region; the AI providers are outside India and receive only text and covered photos |
| Microphone consent each session; no audio kept | Directions para 12(i) (one-time access) | **Done**: asked once per conversation; voice is never stored; typing and buttons always work |
| Named grievance officer and in-app complaint option | Directions para 11 | **Done, name pending**: Help panel takes complaints with a reference number and links to RBI CMS and Sachet; the officer's name is set with `GRIEVANCE_OFFICER` |
| Published privacy and retention policy naming every processor | Directions paras 13(ii), 14 | **Done**: [privacy page](public/privacy.html) |
| Tell users they are talking to an AI; offer a human | RBI FREE-AI framework | **Done**: spoken opener in every language (AI, not government, not a bank, free, never asks for money or OTP, cannot promise a loan) and a Help button to reach a person |
| DPDP notice, erasure, breach reporting | DPDP Act 2023 and Rules 2025 (core duties from about May 2027) | **Planned**: building now so May 2027 needs no change |
| Lending, Key Fact Statement, cooling-off, eKYC, Account Aggregator data receipt | RBI rules for regulated lenders | **Needs the partner bank**: Saathi prepares; the bank does these |

Every chat starts with: "I am Saathi, an AI helper. I am not the government and not a bank. Saathi is free. I will never ask for money, an OTP or a PIN. I cannot promise a loan; the bank decides."

## What is real and what is simulated

The Tech4Bharat rules allow simulated integrations if they are disclosed. Here is exactly what is what.

| Part | Status |
|---|---|
| Conversation, voice in and out, Kannada/Hindi/English | Real |
| Document reading, number covering and name cross-checks | Real |
| Scheme eligibility rules with sources | Real rules, paraphrased from official guidelines |
| Readiness score, affordability check, cash-flow analysis | Real calculations |
| Practice interview, project report | Real (AI-generated text; numbers from the rules engine) |
| Saved sessions, the QR file with PIN, open notices and Stop sharing | Real |
| Bank data | **Real** when the owner uploads a statement; otherwise an **estimate** from what the owner said, labelled as one. Account Aggregator needs a partner bank and is not used |
| Confirmation code | Random code shown and recorded in the file; **no SMS** is sent |
| Calibration and fairness data | **Synthetic**: 4,000 generated applicants |
| The bank or scheme office | Not connected. The owner shows the QR where they apply; the dashboard beside the chat is a preview only |

## Plan to the finale

From our research (competitors, compliance, trust, and the event brief), in order. The full requirements are in [docs/PRD.md](docs/PRD.md) and the step-by-step plan, with dates and checks, is in [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md).

1. **Close compliance gaps:** mask Aadhaar and account numbers on images at capture; India-region hosting; per-session microphone consent; grievance officer and published policies; an AI disclosure opener.
2. **Assisted mode:** a JanAI Café or bank mitra facilitator can run the session, while only the owner can approve.
3. **Citations a CA can audit:** every eligibility line links to the exact clause with a "last verified" date; the rule table published as data in this repo; MUDRA's guarantee shown correctly as CGFMU (not CGTMSE); PMFME added for micro food processors.
4. **One real external action:** an Account Aggregator sandbox consent-and-fetch feeding the affordability check.
5. **Assurance pack:** model card, fairness audit with stated limits, red-team results, threat model and audit log.
6. **Telugu flow** and a funnel view (eligible → complete → owner-approved → bank-requested).
7. **Field evidence:** interviews with owners and branch managers on the brief's field questions.

## Data sources and resources

**Figures used in the pitch**

- MSME count (6.33 crore): National Sample Survey 73rd round, reported in the [Ministry of MSME Annual Report](https://msme.gov.in/).
- Udyam and Udyam Assist registrations (7.30 crore by 17 Dec 2025): Ministry of MSME, Year End Review 2025, published by [PIB](https://pib.gov.in/).
- Credit gap (₹30 lakh crore, 24% of demand; women-owned 35% vs 20%): [SIDBI and Crisil, *Understanding Indian MSME Sector: Progress and Challenges*, May 2025](https://www.sidbi.in/blog/the-msme-credit-gap-in-india-what-does-the-data-say).
- Average MUDRA Kishore loan (₹1,20,111 in FY25): [Business Standard, April 2025](https://www.business-standard.com/amp/finance/news/average-loan-size-falls-in-kishor-rises-in-shishu-and-tarun-categories-125040700997_1.html).
- DSA commissions on business loans (about 0.5–3% of the disbursed amount): [Lendingkart](https://www.lendingkart.com/), [MyMudra](https://www.mymudra.com/blog/dsa-commission-in-india).
- AI cost per conversation: worked out from [OpenAI's list prices](https://openai.com/api/pricing/) for `gpt-4o-mini`.

**Rules we design against**: [RBI (Digital Lending) Directions, 2025](https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=12848), [RBI FREE-AI framework, August 2025](https://rbi.org.in/Scripts/PublicationReportDetails.aspx?ID=1306), [UIDAI Authentication and Offline Verification Regulations 2021](https://uidai.gov.in/images/The_Aadhaar_Authentication_and_Offline_Verifications_Regulations_2021-_Clean_copy-30122025.pdf), the Digital Personal Data Protection Act 2023 and Rules 2025, CERT-In directions (April 2022), and the [Tech4Bharat problem statements](https://thegavshackathon.com/docs/Tech4Bharat-2026-Problem-Statements.pdf).

**Platforms compared**: JanSamarth ([PIB, June 2026](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jun/doc202665884401.pdf)), myScheme, Udyam Assist, the Unified Lending Interface, Account Aggregators ([Sahamati](https://sahamati.org.in/)), Haqdarshak and private MSME lenders.

**Scheme rules** (linked from every eligibility check): [PMMY / MUDRA](https://www.mudra.org.in/), [PMEGP (KVIC)](https://www.kviconline.gov.in/pmegpeportal/), [Stand-Up India](https://www.standupmitra.in/), [CGTMSE](https://www.cgtmse.in/).

**Services and libraries**: [OpenAI API](https://platform.openai.com/), [Google Gemini API](https://ai.google.dev/) (optional), [Vercel](https://vercel.com/), [Upstash Redis](https://upstash.com/), the browser [Web Speech API](https://developer.mozilla.org/docs/Web/API/Web_Speech_API), [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0, for covering ID numbers on the phone), and Google Fonts (Bricolage Grotesque, Inter, Noto Sans Kannada, IBM Plex Mono).

All people, businesses and sample documents are fictional. The sample Aadhaar number starts with 1, which no real Aadhaar number does.
