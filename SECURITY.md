# Security policy

Saathi handles personal and financial information for small business owners, so we take security reports seriously.

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Instead, use GitHub's private reporting: open the repository's **Security** tab and choose **Report a vulnerability**. Include what you found, how to reproduce it, and what data could be affected.

We aim to acknowledge reports within 3 working days.

## What we design against

- Document photos are read on the owner's phone and never uploaded. Only details the owner confirms are sent, with the last 4 digits of any ID.
- The owner's QR file opens only with a 4-digit PIN, locks for 15 minutes after 5 wrong attempts, and expires after 30 days.
- WhatsApp webhooks check Twilio's or Meta's signature when the secret is configured.
- Keys and tokens live only in the hosting environment, never in the code or the browser.

## In scope

The code in this repository and the deployed site at https://saathi-sand-gamma.vercel.app.

Out of scope: Twilio, Meta, Vercel and Upstash themselves (report to them), and attacks that need physical access to an unlocked phone.
