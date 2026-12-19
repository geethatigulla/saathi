# Contributing to Saathi

Thank you for helping. Saathi is Team Olelama's entry to Tech4Bharat (GAVS 2026), Problem 3.2. It helps small business owners get loan-ready on WhatsApp while keeping their documents on their own phone.

## Ground rules

These are the product's promises. A change that breaks one will not be merged.

- **Fixed rules decide.** Eligibility, amounts and scores come from `public/engine.js`, never from AI.
- **Documents stay on the phone.** Never upload, store or log document photos or full ID numbers. Only the last 4 digits may leave the phone.
- **The owner approves.** Nothing is shared without the owner's approval and PIN.
- **Real data only.** Any figure or rule needs a source. Label estimates as estimates.
- **No money, no OTPs.** Saathi never asks for either.

## Getting started

You need Node.js 20 or newer. The only library is the Claude SDK.

```bash
npm install
npm run mock    # run locally without an AI key: http://localhost:3000/wa-sim.html
npm test        # all tests must pass
```

## Where things live

- Questions and WhatsApp messages: `lib/bot.js`
- Scheme rules and sources: `public/engine.js`
- Reading documents on the phone: `public/docread.js`
- Page design: `public/sheet.css`

The README has the full code structure.

## Making a change

1. Create a branch from `main`.
2. Keep changes small and focused. Add or update a test in `tests/` for any logic you change.
3. Run `npm test`.
4. Open a pull request using the template, and say how you tested it.

**Writing style:**
- User-facing text should be plain and short, and available in English, Kannada and Hindi where the owner sees it.
- New Kannada or Hindi text should be checked by a native speaker before release.

**Secrets:** never commit `.env`, keys or tokens. They belong in Vercel's environment variables.
