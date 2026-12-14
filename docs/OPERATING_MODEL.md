# Saathi operating model

Agreed by the team on 14 December 2026. This replaces the earlier business model in the PRD (section 12) and the earlier decision that there would be no portal.

> *Idea unna vaadu raju kaadu, daanni scale chesinavaadu raju.* Having the idea does not make you king; scaling it does.

## 1. Architecture

```mermaid
flowchart TD
  G["Government loan schemes<br/>(central and state)"] --> P
  B["Banks"] --> P
  P["Saathi portal + AI<br/>(eligibility rules, document reading, files, tracking)"] --> ASN
  ASN["Authorised Service Network (ASN)<br/>area-wise operators who run the portal"] --> N1["Area 1"]
  ASN --> N2["Area 2"]
  ASN --> N3["Area 3"]
  N1 --> O["Beneficiaries<br/>(micro business owners)"]
  N2 --> O
  N3 --> O
```

**What gets removed.** Separate implementing agencies and paid local agents. The ASN does their work through one portal: it takes schemes area by area to owners, collects documents, processes applications and tracks each one to a decision.

**Roles**

| Who | What they do | What Saathi gives them |
|---|---|---|
| Government (scheme departments) | Onboard their schemes, set eligibility rules, see applications and outcomes by area | Scheme onboarding, rules-based eligibility, application process, reports |
| Banks | Receive qualified, complete applications; sanction and disburse | Qualified leads, processed applications, AI software |
| ASN operators | Own an area: reach owners, run the application on the portal, keep the file current until disbursement | The portal and AI tools (eligibility, document reading on the owner's phone, name check, QR file) |
| Beneficiaries | Apply for the scheme or loan that fits | Business documentation, application processing, a complete file they control |

**The ASN.** The term is not an official government one (we found no scheme by that name). The nearest real model is the [Common Service Centres](https://en.wikipedia.org/wiki/Common_Service_Centres) network under MeitY, where local operators deliver government e-services for fixed fees. Saathi's ASN works on the same pattern, built only for business credit and schemes, with the portal as the single system everyone works in.

**The owner's own channel stays.** Owners can still start on WhatsApp themselves (what is built today); their file goes into the same portal and an ASN operator in their area picks it up.

**Built so far (14 December 2026).** The ASN portal's first version is the Saathi owner portal (`/portal`): one Saathi owner per village logs in, tracks every application from the village through its stages to a decision, and shares open schemes. Applicants stay on WhatsApp. Bank and government logins come later.

## 2. Who pays

Final pricing agreed by the team on 14 December 2026. These are the team's own proposed prices, not market rates; the only outside benchmark is noted below.

### Banks (B2B)

| Service | Price | Why they pay |
|---|---|---|
| Qualified lead | ₹150 per lead | Access to interested, preliminarily eligible borrowers |
| Application processing | ₹300 per application | Document extraction, validation and application preparation |
| Loan disbursement | 0.125% of the loan amount | Performance-based customer acquisition |
| AI software licensing | ₹50,000 per month | AI automation, dashboards and integrations |

What 0.125% earns per loan:

| Loan amount | Saathi earns |
|---|---|
| ₹1 lakh | ₹125 |
| ₹5 lakh | ₹625 |
| ₹10 lakh | ₹1,250 |
| ₹25 lakh | ₹3,125 |
| ₹50 lakh | ₹6,250 |

Benchmark: DSA commissions run about 0.25–2.5% of the loan, as self-reported by [Ruloans](https://www.ruloans.com/blog/?p=13538). At 0.125%, Saathi's share is half the bottom of that range.

### Government (B2G)

| Service | Price | Why they pay |
|---|---|---|
| Beneficiary onboarding | ₹50 per person | Digital profile creation and data collection |
| Eligibility assessment | ₹25 per person | Automated matching against scheme guidelines |
| Application processing | ₹250 per application | Document checks, form preparation and tracking |
| Annual technology licence | ₹10 lakh per department | AI infrastructure, policy monitoring, analytics and reporting |

Total per fully processed beneficiary: **₹325** (₹50 + ₹25 + ₹250) under the transactional model, subject to government procurement and authorisation.

### Beneficiaries (B2C)

| Service | Price | Why |
|---|---|---|
| Scheme discovery | Free | Accessibility |
| Eligibility checking | Free | Accessibility |
| Loan application processing | ₹0 | Paid for by the lender |
| Independent scheme application assistance | ₹199 per application | Form preparation and guidance, where permitted |
| Business documentation report | ₹299 per report | Structured business documentation |
| Detailed Project Report (DPR) | ₹499 per report | Independent business planning and financial projections |

Paid owner services must be optional, genuinely independent of loan processing, and permitted under the relevant scheme.

### For the pitch deck

| Banks | Government | Beneficiaries |
|---|---|---|
| ₹150 per qualified lead | ₹50 per onboarding | Free discovery |
| ₹300 per application | ₹25 per eligibility check | ₹199 per scheme application* |
| 0.125% of disbursement | ₹250 per application | ₹299 per business report* |
| ₹50,000 per month licence | ₹10 lakh per year licence | ₹499 per DPR* |

\* Optional, independent of loan processing, and only where the scheme permits it.

**Why each side pays.** Government schemes reach more people, so the money budgeted for them is actually used. Banks earn interest on loans that arrive complete and checked. The economy grows as small businesses get formal credit. ASN operators reach more owners, and the paperwork becomes simple.

## 3. Rules we must design for

These do not change the model. They change how it is built and worded.

1. **Owner fees and RBI's lending rules.** The [RBI (Digital Lending) Directions, 2025](https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12848) say fees payable to a lending service provider must be paid by the bank, not the borrower ([Legal500 summary](https://www.legal500.com/developments/thought-leadership/the-rbis-digital-lending-directions-2025-a-unified-code-for-a-fragmented-sector/)). The final pricing follows this: owners pay ₹0 for loan application processing, and paid owner services (scheme assistance, business report, DPR) are optional and separate from any loan. We must still check the exact clause in the RBI text before the finale.
2. **Percentage of disbursement.** A share of the loan amount rewards bigger loans. To show the panel this does not drive our advice, keep the safe-amount check (the rules engine, not the AI, recommends a smaller loan when the slowest month cannot carry the EMI) and show the owner what Saathi earns. This replaces the earlier "no commission" line given to the KAVMS panel.
3. **Fees shown up front.** Every owner fee is fixed, published and shown before work starts. Saathi and ASN operators still never ask for an OTP, a UPI PIN or a password.
4. **One payer per application.** Banks pay ₹300 per application and government pays ₹250 per application. Each application should be billed to one of them, not both: the bank for a bank loan application, the department for a scheme application it has licensed. To be confirmed by the team.

## 4. What changes in the product

| Earlier decision | Now |
|---|---|
| No portal for banks or scheme offices | One portal for government, banks and ASN operators |
| Free for owners, always | Discovery, eligibility and loan application processing stay free; owners may pay for optional scheme assistance (₹199), a business report (₹299) or a DPR (₹499) |
| Lender pays a flat fee per complete file, never per sanction | Banks pay for leads, processing, a % of disbursement and an AI licence |
| Facilitators (JanAI Café, bank mitra) earn per file | ASN operators run areas on the portal; local agents and implementing agencies are removed |
| Government not a paying customer | Government pays for onboarding, eligibility, application process and an annual licence |

Still to update: the trust opener in the bot ("Saathi is free. I will never ask for money"), the README, the privacy page, the PRD's compliance table (CR-1) and the pitch deck.
