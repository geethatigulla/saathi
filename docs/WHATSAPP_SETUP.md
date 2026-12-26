# Putting Saathi on WhatsApp

Saathi works with two official routes to WhatsApp: **Twilio's WhatsApp sandbox** (fastest, no Meta account) and **Meta's WhatsApp Cloud API** (tap buttons, needs a Meta developer account). Both are free for testing.

Until this is set up, you can try the exact same bot in the browser at **/chat** (for example http://localhost:3000/chat with `npm run mock`).

## Fastest route: Twilio's WhatsApp sandbox (no Meta account, about 10 minutes)

Twilio is an official Meta partner. Its free sandbox lets your phones chat with Saathi on real WhatsApp without a Meta developer account or a business number. Options appear as a numbered list ("Reply 1, 2 or 3") instead of tap buttons.

1. Sign up at https://www.twilio.com/try-twilio (email, then a code to your phone). If it asks for a payment card, stop: the trial should not need one.
2. In the Twilio Console, open **Messaging → Try it out → Send a WhatsApp message**. It shows the sandbox number and a join code like `join two-words`.
3. On your phone, send that exact `join …` message to the sandbox number on WhatsApp. Each tester does this once. If Saathi stops replying after a few days, send the join message again.
4. Open the **Sandbox settings** tab. In **When a message comes in**, put `https://saathi-sand-gamma.vercel.app/api/twilio`, method **POST**, and save.
5. Send **hi** to the sandbox number. Saathi replies.
6. Recommended: in Vercel, add `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` (Twilio Console home, "Account Info"), then redeploy. This makes Saathi check that messages really come from Twilio, and lets it send notices outside a reply (documents received, QR opened).

## Meta's own Cloud API (tap buttons; needs a Meta developer account)

## 1. Create the Meta app (about 20 minutes)

1. Go to https://developers.facebook.com and sign in with a Facebook account (any team member's).
2. Click **My Apps → Create app**. Choose the **Business** type (or "Other → Business" if asked). Give it a name such as "Saathi".
3. In the app, find **WhatsApp** and click **Set up**. Meta creates a business account and a **test phone number** for you.
4. Open **WhatsApp → API Setup**. Under "To", click **Manage phone number list** and add up to 5 team phones. Each phone gets a code on WhatsApp to confirm.
5. On the same page, note down:
   - the **Phone number ID** (a long number under the test number), and
   - the **temporary access token** (click Generate access token). It lasts 24 hours; step 4 below makes a permanent one.
6. Open **App settings → Basic** and copy the **App secret** (click Show).

## 2. Put the values in Vercel

In Vercel, open the project, then **Settings → Environment Variables**, and add:

| Name | Value |
|---|---|
| `WHATSAPP_TOKEN` | The access token |
| `WHATSAPP_PHONE_ID` | The Phone number ID |
| `WHATSAPP_VERIFY_TOKEN` | Any long random word you make up (you will paste it into Meta in step 3) |
| `WHATSAPP_APP_SECRET` | The App secret (lets Saathi check that messages really come from Meta) |
| `PUBLIC_URL` | The site address, for example `https://saathi-sand-gamma.vercel.app` |

Redeploy after adding them. Saving conversations also needs Upstash Redis connected (see the README), or chats are forgotten when the server restarts.

## 3. Connect the webhook

1. In the Meta app, open **WhatsApp → Configuration**.
2. Under **Webhook**, click **Edit**:
   - Callback URL: `https://<your site>/api/whatsapp`
   - Verify token: the same word as `WHATSAPP_VERIFY_TOKEN`
3. Click **Verify and save**. If it fails, check the word matches and that the site was redeployed.
4. Under **Webhook fields**, click **Manage** and subscribe to **messages**.

Now send **hi** from one of your added phones to the test number. Saathi replies.

## 4. A token that does not expire

The temporary token stops after 24 hours. For a lasting one:

1. Go to https://business.facebook.com → **Settings → Users → System users**, add a system user (Admin).
2. **Add assets**: give it your app (full control) and your WhatsApp account.
3. **Generate new token** for your app with the permissions `whatsapp_business_messaging` and `whatsapp_business_management`.
4. Replace `WHATSAPP_TOKEN` in Vercel with it and redeploy.

## 5. Later: a real number for the public

- Add a real phone number in **WhatsApp → API Setup → Add phone number**. It must be able to receive an SMS or call, and must not be in use on the WhatsApp app (a new SIM is simplest).
- Meta reviews the display name. A plain "Saathi" may be refused as too generic; "Saathi by Olelama" is more likely to pass.
- Meta charges per message for business messages. Check Meta's current rate card for India before going public: https://developers.facebook.com/docs/whatsapp/pricing

## How Saathi behaves on WhatsApp

- Owners start with any greeting ("hi", "namaste", "ನಮಸ್ಕಾರ"). Saathi asks the language, says it is an AI (not the government, not a bank, free, never asks for money or an OTP), and asks for consent.
- Questions are tap buttons and lists. Amounts are read back in words and digits before they are used.
- Fixed rules (`public/js/shared/engine.js`) decide the schemes and a safe loan amount. AI turns voice notes into text, works out replies in people's own words and answers extra questions from Saathi's own scheme list; it decides nothing.
- Document photos are **not** taken in WhatsApp. Saathi sends a safe link where the photo is read on the owner's own phone; only the details the owner confirms are sent, and no photo leaves the phone. Photos sent into the chat are not downloaded.
- After the read-back and "Approve", Saathi sends a QR image and a 4-digit PIN. The owner is told on WhatsApp whenever the file is opened.
- Commands any time: **help**, **qr**, **stop** (stop sharing the QR; before there is one, stop the questions), **details**, **delete**.
