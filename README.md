# Saathi: a WhatsApp helper that gets small businesses loan-ready

[![tests](https://github.com/geethatigulla/saathi/actions/workflows/test.yml/badge.svg)](https://github.com/geethatigulla/saathi/actions/workflows/test.yml) ![Node 20+](https://img.shields.io/badge/node-%E2%89%A520-339933) [![Live](https://img.shields.io/badge/live-saathi--sand--gamma.vercel.app-008069)](https://saathi-sand-gamma.vercel.app/wa-sim.html)

**Team Olelama · Tech4Bharat (GAVS 2026) · Problem 3.2: viable small businesses cannot reach formal credit or the schemes meant for them**

| | |
|---|---|
| **Try it on WhatsApp** | Saathi runs on WhatsApp through Twilio's sandbox: send the team's join code to **+1 415 523 8886**, then **hi**, or the village code shown on the dashboard |
| **Village dashboard** | https://saathi-sand-gamma.vercel.app (opens the open demo village, Koramangala in Bengaluru, with no login; real applicants come first, followed by 9 fictional people tagged **Sample** whose chats were run through the real bot; real villages log in at /#/login) · admin: /admin |
| **Try the chat in the browser** | https://saathi-sand-gamma.vercel.app/chat (the same bot as on WhatsApp) |
| **Code** | https://github.com/geethatigulla/saathi |
| **Docs** | [Product requirements](docs/PRD.md) · [Build plan](docs/BUILD_PLAN.md) · [Operating model](docs/OPERATING_MODEL.md) · [WhatsApp setup](docs/WHATSAPP_SETUP.md) · [Privacy](public/privacy.html) |

A tailor, fabricator, dairy farmer or SHG member says **hi** to Saathi on WhatsApp, in Kannada, Hindi or English. Saathi asks a few questions with tap or numbered options, checks which government schemes they may be eligible for using fixed rules with official sources, tells them a loan size their slowest month can carry, reads their documents **on their own phone**, and gives them a **QR code with a PIN** to show wherever they apply. The person filling the form gets the details with copy buttons and a **documents PDF** (Aadhaar number hidden except the last 4), locked on the owner's phone and unlocked only in that person's browser. Nothing is shared without the owner's approval.

---

## Contents

- [The problem](#the-problem)
- [What Saathi does](#what-saathi-does)
- [How personal data is protected](#how-personal-data-is-protected)
- [Where Saathi fits](#where-saathi-fits)
- [How it meets the brief](#how-it-meets-the-brief)
- [Architecture](#architecture)
- [Code structure](#code-structure)
- [Run it locally](#run-it-locally)
- [Deploy](#deploy)
- [Environment variables](#environment-variables)
- [Trust and compliance](#trust-and-compliance)
- [What is real and what is simulated](#what-is-real-and-what-is-simulated)
- [Next steps](#next-steps)
- [Data sources and resources](#data-sources-and-resources)
- [Licence](#licence)

## The problem

India has about **6.33 crore MSMEs**, almost all of them micro enterprises (NSS 73rd round, Ministry of MSME). SIDBI and Crisil estimate the sector's **addressable credit gap at about ₹30 lakh crore, 24% of its credit demand**; for women-owned MSMEs the gap is 35%, against 20% for men (May 2025).

The money and the schemes exist. What stops a viable business is the path from "you may be eligible" to a complete application: scheme rules nobody explains, documents collected over months, names that don't match across documents, and agents who charge for help. Many end up with a moneylender at up to 36% a year (Tech4Bharat brief).

## What Saathi does

**On WhatsApp (the main channel):**

1. **Hello.** The owner sends "hi". Saathi asks the language and says plainly: *I am an AI. I am not the government and not a bank. Saathi is free. I will never ask for money, an OTP or a PIN. I cannot promise a loan; the bank decides.* Then it asks for consent.
2. **Questions.** Business, running or new, place (filled in by the village code; without one, the owner chooses the state, then the district, then the village), monthly income, how customers pay, bank history, loan amount and purpose, existing loans, and (only where a scheme rule needs them) gender, category, age, SHG membership, earlier scheme loans and family income. Amounts are read back in words and digits before they are used.
3. **Schemes.** Fixed rules (not AI) check 8 central schemes plus the owner's state schemes (Karnataka and Andhra Pradesh for now) and show which are **open now and fit**, which **open later**, which are **paused**, and which do not apply. The owner picks the scheme they want to apply for. Each scheme in `public/schemes.js` has its status, rules, benefit, where to apply and official sources (status checked 1 Dec 2026).
4. **Safe amount.** If the slowest month cannot carry the instalment, Saathi recommends a smaller loan and the owner chooses.
5. **Documents.** Only the documents the chosen scheme needs (for example PM SVANidhi: Aadhaar, passbook, vending certificate), and a safe link. The page reads Aadhaar, PAN, passbook and quotation **on the owner's phone**; the owner confirms the few details (name, last 4 digits, year of birth, seller and amount) and only that text is sent. On Finish the phone makes one PDF of the photos, hides the Aadhaar number except the last 4 digits (the owner checks it), locks the PDF on the phone and sends only the locked copy.
6. **Name check.** One loan takes one person's documents. The names on the Aadhaar, PAN and passbook are compared with the owner's name and with each other (swapped order, initials and small spelling differences are allowed). Another person's document is refused on the page, on the server and in the chat, and there is no "it is mine" button. If the owner changes the name that was read from a photo, the village Saathi and whoever opens the QR see both names.
7. **Approve.** The application is read back; the owner approves.
8. **QR and PIN.** Saathi sends a QR image and a 4-digit PIN. Whoever fills the scheme form (bank branch, DIC, CSC or JanAI Café) scans it, types the PIN the owner says out loud, and sees the details in form order with copy buttons, plus a **Download PDF** button for the documents. The QR itself is a Saathi card with the owner's name and scheme. The owner is told every time it is opened.
9. **Ready-to-upload set.** For portals that ask for uploads, the document page makes copies **on the owner's phone**, compressed to the portal's size limit and named clearly (or one PDF), with an option to cover the Aadhaar number. The owner shares them directly; Saathi never receives them.

Commands at any time: **help**, **qr**, **stop** (stop sharing), **details**, **delete**.

**In the browser:** the village dashboard is the home page, and its **Try the chat** button opens the same conversation without a phone. An earlier voice version and scripted demo are in the code but switched off.

## Saathi owner portal

Each village has a **Saathi owner**: the local person who tells people about loans and follows every application from the village until the bank decides. Only Saathi owners log in; applicants keep using WhatsApp.

- **Applicants join by village code**: Saathi asks for it on WhatsApp, or they scan the dashboard's Share QR. Their answers, conversation, documents, approval and timeline then follow the chat live.
- **Log in** at `/#/login` with a mobile number and password (5 wrong tries lock the account for 15 minutes; the session lasts 12 hours).
- **My village**: how many applications are at each stage (Interested, Documents ready, Applied, Under review, Sanctioned, Disbursed, Not approved), money sanctioned and paid out, a split by scheme, and who to follow up with today.
- **Add an application**: the applicant shows their Saathi QR and says their PIN; on the QR page the Saathi owner taps **Track in my village**. Walk-ins without WhatsApp can be added by hand.
- **Each application**: move it to the next stage (each stage asks for what it needs: the bank, the reference number, the sanctioned and paid-out amounts), set a follow-up date, add notes, see who changed what and when, or delete it if the applicant asks.
- **Inform people**: the schemes open now for the village's state, with a Share on WhatsApp button.
- **Admin** (`/admin`, needs `ADMIN_KEY`): the Saathi team adds villages and creates Saathi owner logins.
- A Saathi owner sees only their own villages; the server checks this on every request. Closed applications are deleted 180 days after they close.
- Demo data: `node scripts/seed-demo.mjs` adds one village (Kodagahalli, Mandya) with 8 applications marked **Sample** (fictional people).

## How personal data is protected

| Data | What happens |
|---|---|
| Document photos | Read on the owner's phone and never uploaded. Only the details the owner confirms are sent |
| Aadhaar and account numbers | Only the last 4 digits are ever sent or kept |
| The QR file | Details only (no photos), opens only with the owner's PIN, locks after 5 wrong PINs, stops on "stop", deleted after 30 days |
| Documents PDF | Locked on the owner's phone. Saathi stores the locked copy; its key is kept only until the QR is made, then exists only in the QR link. Deleted with that QR ("stop", a new QR, "delete" or after 30 days) |
| Conversation | Saved for 30 days in India (Upstash Redis, Mumbai) so the owner can continue later; "delete" removes everything |
| Voice notes | Turned into text and discarded; never stored |
| Identity | Saathi pre-fills; it is not KYC. The bank checks the original documents |

## Where Saathi fits

India's public credit platforms are large but stop early for a micro owner. **JanSamarth** (16 schemes, 269 lenders, 54.10 lakh applications by June 2026) ends at an in-principle approval routed to a branch; **myScheme** stops at discovery; **Udyam Assist** registers informal units but registration is not a loan; the **Unified Lending Interface** and **Account Aggregators** serve regulated lenders and cannot see cash. Private lenders and payment apps sell their own or one partner's loan, and loan agents are paid per loan.

Nobody prepares the owner and the application before they apply. Saathi does that last mile and **feeds** the existing system: the owner arrives at any branch, CSC or JanAI Café with a complete, cited file. There is no portal for banks or scheme offices to adopt.

**What Saathi refuses to do** is the core of the design:

- It never decides eligibility with AI. Fixed rules decide, and every claim links to its official rule.
- It never takes money from the owner, and never asks for an OTP or a UPI PIN.
- It never shares the file without the owner's approval and PIN.
- It never pushes the biggest loan. If the slowest month can't carry the EMI, it says borrow less.
- It never stores unlocked document photos or full Aadhaar numbers: the documents PDF is locked on the owner's phone (AES-GCM, a new key each time). Saathi keeps the key only until the owner approves, puts it into the owner's QR link and then deletes it, so after that it holds only the locked copy. A later QR ("qr") cannot carry the PDF; Saathi asks first, then deletes the locked copy.

## How it meets the brief

| The brief asks | How Saathi does it |
|---|---|
| Every eligibility claim cites its source | A deterministic rules engine decides eligibility; every check links to the scheme's official page. The AI never decides eligibility |
| Risk assessment that is calibrated, fair and explainable | A readiness guide with plain-language reasons (labelled "not a credit decision"); gender, caste, religion, region and name are never inputs; calibration and fairness audit on synthetic data in the web version |
| Financial data used only with consent | Consent at the start; income comes from what the owner says (labelled as an estimate) or a statement they upload; "delete" removes everything |
| The entrepreneur approves every application | Read-back and approval; the file opens only with the owner's PIN |
| Voice-first, vernacular, low-literacy, entry-level phones | WhatsApp, Kannada/Hindi/English, tap or numbered options, voice notes understood, nothing to install |
| Agentic: plans, acts, remembers, recovers, asks before acting | Keeps the case for 30 days and resumes; re-asks unclear answers; catches wrong documents; pauses for approval before the QR is made |
| Assisted path through a JanAI Café | The QR and the ready-to-upload set are made for whoever fills the form; a dedicated facilitator mode is planned |

## Architecture

```mermaid
flowchart LR
  O["Owner's WhatsApp"] -->|messages| T["Twilio (or Meta Cloud API)"]
  T --> W["/api/twilio · /api/whatsapp"]
  W --> B["lib/bot.js<br/>conversation"]
  B --> R["public/engine.js<br/>fixed rules: schemes, EMI, names"]
  B --> S[("Upstash Redis<br/>Mumbai")]
  O -->|safe link| D["Document page<br/>reads photos on the phone"]
  D -->|confirmed details only| S
  B -->|QR + PIN| O
  Q["Person filling the form<br/>scans QR, enters PIN"] --> F["/file.html"] --> S
```

AI is used only to turn WhatsApp voice notes into text (and, in the web version, for conversation and coaching). If the AI service is out of credit, rate-limited or down, the web version carries on by itself: the same questions with buttons, fixed wording, and documents read on the phone. Every decision and every number comes from `public/engine.js`, which is deterministic and tested.

## Code structure

About 3,900 lines of plain JavaScript, no framework and no build step.

| Path | What it is |
|---|---|
| `public/schemes.js` | **Scheme catalog**: live, closed and paused central and state schemes, eligibility rules, benefit, where to apply, mandatory documents, sources |
| `public/engine.js` | **Rules engine**: scheme eligibility with sources, safe amount, EMI, readiness, name matching. Used by the phone and the server |
| `public/docs.html`, `docs.js`, `docread.js`, `pdf.js` | **Safe document page**: reads photos on the phone, owner confirms, name check, ready-to-upload set and PDF |
| `public/plain.js` | **Web chat without AI**: questions with buttons and fixed wording in three languages, used when the AI service cannot answer |
| `public/mask.js` | On-phone text reader (Tesseract.js) and the cover-the-number tool |
| `public/file.html`, `file.js` | **Page opened from the QR**: PIN screen, then the details for the application form |
| `public/docs.css` | Design of the safe document page; colours, type and buttons come from `village.css`, the village dashboard |
| `public/sheet.css` | Design of the QR page, the bank page and the team pages |
| `public/wa-sim.html` | Test chat that talks to the same bot as WhatsApp |
| `public/privacy.html` | Privacy, retention, processors and complaints |
| `public/web.html`, `app.js`, `styles.css`, `wa.css`, `demo.html` | Earlier web version and scripted demo; switched off, their addresses forward to the dashboard (`vercel.json`) |
| `lib/bot.js` | **The WhatsApp conversation**: questions, buttons, messages in three languages, document checklist, name check, QR |
| `lib/channel.js` | Saves each owner's chat, maps numbered replies, delivers to Twilio, Meta or the test chat |
| `lib/twilio.js`, `lib/wa.js` | Twilio and Meta WhatsApp clients |
| `lib/files.js`, `lib/qrpng.js` | The QR file (PIN, expiry, stop sharing) and the QR image |
| `public/index.html`, `portal.js`, `village.css` | **Saathi owner portal**: login, My village, application stages, add from QR or by hand, inform people |
| `public/admin.html`, `admin.js` | Saathi team admin: villages and Saathi owner logins |
| `lib/portal.js`, `api/portal.js` | Portal accounts, sessions, villages, applications, stage rules and totals |
| `scripts/seed-demo.mjs` | Demo village with sample applications (run by hand) |
| `lib/store.js` | Storage: Upstash Redis when deployed, a local file on your computer |
| `lib/ai.js` | AI calls (Claude, OpenAI or Gemini, each the backup for the others), limits, mock mode |
| `api/twilio.js`, `api/whatsapp.js` | WhatsApp webhooks (Twilio sandbox; Meta Cloud API) |
| `api/wa-docs.js`, `api/wa-sim.js`, `api/qr.js` | Document page endpoint, test chat endpoint, QR image for Twilio |
| `api/session.js` | QR file and PIN check; web version's saved chats and complaints |
| `api/agent.js`, `read-doc.js`, `transcribe.js`, `speak.js`, `config.js` | Web version's AI endpoints and settings |
| `tests/` | 100 automated tests (rules, names, document reading, PDF, the full WhatsApp chat, Twilio, QR and PIN, the Saathi owner portal) |
| `docs/` | PRD, build plan, WhatsApp setup |
| `dev-server.js` | Runs everything locally the way Vercel does |
| `scripts/complaints.mjs` | Lists complaints for the grievance officer |

**Where to change what:** questions and messages in `lib/bot.js`; the scheme list, rules and document lists in `public/schemes.js`; loan sizing and EMI in `public/engine.js`; how documents are read in `public/docread.js`; page design in `public/village.css` (dashboard), `public/docs.css` (document page) and `public/sheet.css` (Apply and QR pages).

## Run it locally

You need [Node.js 20 or newer](https://nodejs.org/).

```bash
npm install     # one library: the Claude SDK
npm run mock    # no AI key needed; canned replies
npm test        # 100 automated tests
```

Open http://localhost:3000/ for the village dashboard and http://localhost:3000/chat for the WhatsApp bot. For live AI, copy `.env.example` to `.env`, add one AI key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY` or `GEMINI_API_KEY`), and run `npm run dev`.

## Deploy

1. Import this repository in Vercel (framework preset **Other**, no build command).
2. Add Upstash Redis under **Storage** (free plan, Mumbai region) and connect it to the project.
3. Add the environment variables below and redeploy.
4. Connect WhatsApp: [docs/WHATSAPP_SETUP.md](docs/WHATSAPP_SETUP.md) (Twilio sandbox in about 10 minutes, or Meta's Cloud API).

## Environment variables

| Name | Needed | What it does |
|---|---|---|
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Yes | Upstash Redis (added by Vercel when you connect it) |
| `PUBLIC_URL` | Recommended | The site address used in links sent on WhatsApp |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | For Twilio | Checks that messages come from Twilio; sends notices outside a reply |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | For Meta | Meta WhatsApp Cloud API |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | At least one, for the web version | AI providers; if one fails the next is tried. Voice notes need OpenAI or Gemini, because Claude does not take sound |
| `AI_PROVIDER` | Optional | Which to use first: `claude`, `openai` or `gemini`. Without it, the first one in that order that has a key |
| `CLAUDE_MODEL`, `CLAUDE_FAST_MODEL` | Optional | Claude model for everything (default `claude-opus-5-5`), and a different one for short replies |
| `GRIEVANCE_OFFICER`, `GRIEVANCE_EMAIL` | Recommended | Named grievance officer on the privacy page |
| `ADMIN_KEY` | For the admin page | Lets the Saathi team add villages and Saathi owner logins at /admin; leave empty to switch the page off |
| `ALLOWED_ORIGIN`, `RATE_PER_IP_HOUR`, `DAILY_CALL_CAP`, `SERVER_TTS`, `MOCK_AI` | Optional | Origin check, limits, voice, mock mode |

## Trust and compliance

Under the **RBI (Digital Lending) Directions, 2025**, Saathi would be a Lending Service Provider once a lender partners with it. This table shows where each requirement stands today.

| Requirement | Source | Status |
|---|---|---|
| The lender, never the borrower, pays the service provider | Directions para 9(iv) | **Done**: free for owners |
| Consent for a specific purpose; data kept to what is needed | Directions paras 12, 13 | **Done**: consent at the start; documents read on the phone; the PDF is locked on the phone with the Aadhaar number hidden; only last 4 digits kept as text; 30-day retention; "delete" |
| No access to contacts, call logs or photo gallery | Directions para 12(i) | **Done** |
| Aadhaar kept only with the first 8 digits hidden | UIDAI Regulations 2021 | **Done**: only the last 4 digits are ever sent or stored; UIDAI masked Aadhaar accepted |
| Data stored in India | Directions para 13(iv) | **Done for storage and server functions** (Upstash and Vercel, Mumbai). Twilio or Meta carry WhatsApp messages; voice notes go to the AI provider for transcription, outside India |
| Owner approves every application | Problem 3.2 brief | **Done**: read-back, approval, PIN to open |
| Every eligibility claim cites its source | Problem 3.2 brief | **Done** |
| Tell users it is an AI; offer a person | RBI FREE-AI framework (Aug 2025) | **Done**: opener in every language; "help" lists how to reach a person and complain |
| Grievance officer and complaints | Directions para 11 | **Done, name pending**: complaint path, RBI CMS and Sachet links; officer named with `GRIEVANCE_OFFICER` |
| Published privacy and retention policy naming processors | Directions paras 13(ii), 14 | **Done**: [privacy page](public/privacy.html) |
| DPDP notice, erasure, breach reporting | DPDP Act 2023 and Rules 2025 | **Partly**: notice and erasure done; breach runbook planned |
| KYC, lending, Key Fact Statement, cooling-off | RBI rules for lenders | **The lender's job**: Saathi pre-fills; it does not do KYC or lend |

## What is real and what is simulated

The Tech4Bharat rules allow simulated integrations if they are disclosed.

| Part | Status |
|---|---|
| WhatsApp conversation, Kannada/Hindi/English | **Real** (Twilio's sandbox number; a dedicated business number needs Meta approval) |
| Scheme rules with sources, safe amount, readiness | **Real** rules and calculations |
| Reading documents on the phone, name check, ready-to-upload set | **Real** |
| QR file with PIN, open notices, stop sharing, delete | **Real** |
| Income | An **estimate** from what the owner says, labelled as one (or a statement the owner uploads in the web version). Account Aggregator data needs a partner lender |
| Bank and scheme offices | **Not connected**, by design: the owner shows the QR where they apply |
| Fairness and calibration data (web version) | **Synthetic**: 4,000 generated applicants |

## Next steps

See [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md). In short: correct the guarantee label for MUDRA loans (CGFMU, not CGTMSE) and link each rule to its exact clause; add PMFME for food processors; a facilitator mode for JanAI Cafés; Telugu; and field interviews with owners and branch managers.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) (report vulnerabilities privately) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Data sources and resources

**Figures**

- MSME count (6.33 crore): National Sample Survey 73rd round, reported in the [Ministry of MSME Annual Report](https://msme.gov.in/).
- Credit gap (₹30 lakh crore, 24% of demand; women-owned 35% vs 20%): [SIDBI and Crisil, May 2025](https://www.sidbi.in/blog/the-msme-credit-gap-in-india-what-does-the-data-say).
- JanSamarth figures: [PIB, June 2026](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2026/jun/doc202665884401.pdf).
- Moneylender rates and the problem statement: [Tech4Bharat problem statements](https://thegavshackathon.com/docs/Tech4Bharat-2026-Problem-Statements.pdf).

**Rules we design against**: [RBI (Digital Lending) Directions, 2025](https://www.rbi.org.in/Scripts/BS_CircularIndexDisplay.aspx?Id=12848), [RBI FREE-AI framework, August 2025](https://rbi.org.in/Scripts/PublicationReportDetails.aspx?ID=1306), [UIDAI Authentication and Offline Verification Regulations 2021](https://uidai.gov.in/images/The_Aadhaar_Authentication_and_Offline_Verifications_Regulations_2021-_Clean_copy-30122025.pdf), the Digital Personal Data Protection Act 2023 and Rules 2025, and CERT-In directions (April 2022).

**Scheme rules and document checklists**: [PMMY / MUDRA](https://www.mudra.org.in/) and [myScheme PMMY](https://www.myscheme.gov.in/schemes/pmmy), [PMEGP (KVIC)](https://www.kviconline.gov.in/pmegpeportal/) and [Goa MSME PMEGP page](https://msme.goa.gov.in/home/Scheme-Details/Prime-Minister's-Employment-Generation-Programme-(PMEGP)), [Stand-Up India](https://www.standupmitra.in/), [CGTMSE](https://www.cgtmse.in/). Also [PM SVANidhi](https://pmsvanidhi.mohua.gov.in/), [PM Vishwakarma](https://pmvishwakarma.gov.in/), [RBI master circular on SHG lending (DAY-NRLM)](https://www.rbi.org.in/Scripts/BS_ViewMasCirculardetails.aspx?id=12806), [PMFME](https://pmfme.mofpi.gov.in/), [NSFDC](https://nsfdc.nic.in/), [NSTFDC](https://nstfdc.tribal.gov.in/), [NBCFDC](https://nbcfdc.gov.in/), [NMDFC](https://nmdfc.org/); Karnataka [KSWDC Udyogini](https://kswdc.karnataka.gov.in/21/udyogini/en), [KMDC Shramashakthi](https://kmdc.karnataka.gov.in/22/shrama-shakthi/en), [Dr. B.R. Ambedkar Development Corporation](https://adcl.karnataka.gov.in/); Andhra Pradesh [MSME and Food Processing Policy 4.0 guidelines (APMSME ONE)](https://apmsmeone.ap.gov.in/), [AP SC Corporation](https://apsccorporation.ap.gov.in), [AP BC Corporation portal](https://apobmms.apcfss.in). Every link is also in `public/schemes.js`.

**Services and libraries**: [Twilio](https://www.twilio.com/) and [Meta WhatsApp Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started), [Vercel](https://vercel.com/), [Upstash Redis](https://upstash.com/), [Claude API](https://platform.claude.com/), [OpenAI API](https://platform.openai.com/) and [Google Gemini API](https://ai.google.dev/), [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache-2.0, reads documents on the phone), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT), the browser [Web Speech API](https://developer.mozilla.org/docs/Web/API/Web_Speech_API), and Google Fonts (Inter, IBM Plex Mono, Noto Sans Kannada, Noto Sans Devanagari, Bricolage Grotesque).

All people, businesses and sample documents are fictional. The sample Aadhaar number starts with 1, which no real Aadhaar number does.

## Licence

Copyright © 2026 Team Olelama. All rights reserved. No licence is granted yet: you are welcome to read the code and try the live demo, but please ask the team before reusing it.
