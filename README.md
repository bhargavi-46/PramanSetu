# PramanSetu

**Don't make an 82-year-old stand in a 6 AM winter bank queue. Bring the life certificate to her.**

Every November, India's pensioners must prove they are alive (*Jeevan Pramaan*, the annual life certificate). Anyone who misses it has their pension held from 1 December, right as the cold wave arrives. The people most likely to miss it are the ones least able to fix it: widows living alone, people over 80, people whose worn fingertips fail the bank's fingerprint scanner, and people with only a keypad phone. Their option today is a freezing early-morning queue.

PramanSetu is a **coordination layer** that works alongside the services that already exist: the IPPB doorstep service, Jeevan Pramaan face authentication and the Elderline 14567 helpline. It finds these people, ranks them by how dangerous that queue would be for them today, routes each one to a way out, and follows the case until the pension office accepts the certificate:

| Way out | For whom |
|---|---|
| **Face auth at home** | A smartphone is available: the family does Jeevan Pramaan face authentication from home |
| **Authorized IPPB doorstep visit** | Housebound, or keypad-only and 80+ / living alone: an authorized IPPB postman comes between 11:30 and 14:30 |
| **Midday bank slot** | Can travel with help: go at 12–3 PM, the safest hours, and ask for iris/face if fingerprints fail |

Built for **WeMakeDevs Winter Hacks (Dec 17–20, 2026)** by team **Kairo**: Bhargavi Piridi and Devraj Singh.

## Live on AWS (Mumbai, ap-south-1)

- **App:** https://main.d3ldemri3r9v9c.amplifyapp.com (AWS Amplify Hosting)
- **API:** https://sx52y5pf9l.execute-api.ap-south-1.amazonaws.com/api/health (API Gateway HTTP API + AWS Lambda, Node 22)
- **Data:** Amazon DynamoDB (on-demand, kept permanently)
- **Weather job:** Amazon EventBridge Scheduler runs a Lambda every day at 05:00 IST
- **Voice:** Amazon Polly (Kajal, Hindi and English)
- **AI:** Amazon Bedrock (Nova Lite, APAC inference profile) is wired in. Our new account's verification was still pending at submission time, so Bedrock calls were refused and the app used its built-in rules; the Live Status page shows this honestly.

The whole backend is the CloudFormation stack `pramansetu`, built from [template.yaml](template.yaml).

## What's in it

- **7 languages, end to end**: English, Telugu, Hindi, Tamil, Kannada, Bengali and Marathi. One switch changes every screen, the keypad-line prompts, SMS text, briefings and the Trust Pass. Seniors are addressed respectfully (for example *గారు* in Telugu, *जी* in Hindi).
- **Overview**: a before/after slider (6 AM queue vs. midday doorstep visit), a *Works alongside* row (IPPB doorstep, Jeevan Pramaan face authentication, Elderline 14567), a four-step *How PramanSetu coordinates* strip (Find → Prioritise → Coordinate → Follow up), district risk vs. weather charts and hours / km / rupees saved.
- **Honest numbers**: every headline number carries a label that says how sure it is: **Confirmed** (certificates the pension office accepted, and pension payments the coordinator confirmed), **Demo roster** (agents on duty in this demo), **Waiting** (certificates waiting for acceptance), **Unresolved** (cases past the 48-hour deadline) or **Estimate** (hours saved). The phone line says *Demo number · calls are simulated* and the SMS is a *preview, not sent*. Only a signed-in coordinator can export the CSV. The Overview dashboard shows requests received, seniors waiting, agents on duty, confirmed appointments, overdue cases, certificates generated and accepted, payments confirmed, failed visits and estimated hours saved, and says that every senior in the demo is fictional. The weather refreshes by itself every 3 hours (EventBridge on AWS, a timer on other hosts) and shows when it was last updated.
- **Full case lifecycle**: each case shows Requested → Assigned → Visit scheduled → Agent at the door → Certificate generated → Pension office accepted. A coordinator records **Accepted** or **Not accepted**. A rejected certificate sends the case back to the queue as escalated, with a priority retry and, for doorstep visits, a new safety code.
- **Priority review**: a coordinator can raise or lower a score by 10 or 20 points, but only with a reason (field report, medical, family help, already done, duplicate, other). The change shows in the score breakdown and the audit timeline, and can be cleared.
- **Capacity panel**: the Doorstep Map shows agents on duty, visits possible today (6 per round), seniors waiting, the longest wait and anyone past the **48-hour escalation deadline**, with waiting vs. capacity for each district.
- **Rescue Queue**: one ranked queue for every intake channel across 7 districts. Each score (0–100) is a stacked bar of its reasons: tonight's cold, today's heat or heavy rain, age, living alone, widowhood, failed fingerprints, keypad-only phone, and days without pension. A **What-if weather** slider (2–44 °C) re-ranks the queue live.
- **Saathi, a flying guide**: SOBO, an animated character with its own bright, cheerful Sarvam voice (separate from the calm voice the phone line uses for seniors), flies around the app on a 6-step spotlight tour that switches screens by itself and reads each step aloud in the chosen language. His mouth moves with the voice. He reacts live: he warns if someone types an Aadhaar number, OTP or PIN, celebrates when a postman's safety code matches, and flags a cold wave when the What-if weather drops to 5 °C or below. Tap him any time for *Take flying tour*, *Explain this page*, *Voice on/off* or *Hide guide*.
- **Praman Saathi line**: a simulated keypad phone with DTMF tones and a waveform. Four demo callers (Lakshmi Narayana, 83, Warangal and Venkamma, 86, Vijayawada in Telugu; Shanti Devi in Hindi; Murugan in Tamil) or a custom caller. **Speak naturally**: the senior just says what happened (*"నా పెన్షన్ ఆగిపోయింది, బ్యాంకులో వేలిముద్ర పడలేదు..."*). The server pulls out pension stopped, fingerprint failed, housebound, living alone and the district, creates the case and sends an SMS with the 4-digit safety code. Where the browser has no microphone, the same box takes typed text.
- **Natural Indian voices**: with a Sarvam AI key, every prompt is spoken by **Sarvam AI Bulbul** in all 7 languages (te-IN, hi-IN, ta-IN, kn-IN, bn-IN, mr-IN, en-IN), and speech input uses Sarvam's speech-to-text. Without a key the app falls back to the browser's voices, and to large karaoke-style subtitles where no voice exists.
- **Doorstep Map**: visits grouped by ward into afternoon rounds of up to 6 homes, drawn on an OpenStreetMap map with urgency markers and the route line. Press **Simulate postman dispatch** to watch the postman travel the route. Map, List and Split views.
- **Anti-scam Trust Pass**: each visit gets a 4-digit safety code, the agency (India Post Payments Bank), the postman's initials and badge, the visit day and window, and a QR. The pass says *Not valid until a visit is scheduled* before a round is claimed and *Expired* after the window. It carries *Not sure? Call Elderline 14567 before you open the door*. A coordinator can **cancel the visit and void the code**, which issues a new one. Download as PNG, print, or send on WhatsApp. **The postman must type the senior's code before the certificate can be recorded**; agents never see the code.
- **Missed visits and offline mode**: if a visit fails (dry fingers, face mismatch, not home, low light), it is rescheduled and a WhatsApp/SMS goes to the senior. Agents can record visits offline and sync later.
- **District capacity planner (the main demo)**: a district with 200 pending requests, 5 agents and 6 visits each has 30 visits today. The planner finds who truly needs a doorstep visit (housebound, no smartphone and no family help, or a visit that already failed), scores everyone, gives the 30 visits to the highest priorities in ward-grouped rounds (Agent 1 · wards 1–2 · 11:30–14:30), offers everyone else a suitable path (face authentication with a family phone, a midday bank slot, or a volunteer for people with no phone), keeps the remaining doorstep cases visible in order with an expected day, and escalates anyone waiting over 48 hours, near their deadline or without pension for two weeks. It also says how many extra agents would clear the list tomorrow. Sliders change agents and visits live. The seniors are fictional and labelled *Simulated*; the weather is the district's real reading.
- **Fair, explainable priority in three factors**: *Assistance needed* (mobility, failed authentication, no smartphone or phone, living alone), *Time pressure* (days without pension, days waiting, failed visits, certificate deadline) and *Travel risk* (the district's cold, heat or heavy rain). Mobility outweighs age, so a housebound 65-year-old ranks above an 85-year-old who can do face authentication with family. Every point is shown, and a coordinator can move a score only with a recorded reason.
- **Lifecycle, with payment tracked separately**: Request received → Reviewed → Service assigned → Appointment confirmed → Verification completed → Certificate generated → Certificate accepted. *Pension payment* is a separate step the coordinator confirms from the passbook or bank SMS; if the certificate is accepted but the money still does not come, the case says to refer it to the pension disbursing authority. A failed visit (for example, dry fingerprints) keeps the case open and shows the reason and the next step.
- **Home-Verify asks about the pension** (active, delayed, stopped or don't know) and accepts *No phone*, instead of assuming the pension has stopped.
- **Scam Check**: paste or say any SMS or call script ("your pension is blocked, share the OTP"). Red-flag rules in all 7 languages catch OTP/PIN requests, AnyDesk/TeamViewer/APK installs, UPI collect requests, "blocked in 2 hours" threats, links, KYC updates, fake officers and prize offers. When an AI model is configured (Bedrock on AWS, Gemini elsewhere) it gives a second opinion and explains why in the elder's language; it can raise a warning but never clear a red flag. The answer is a plain verdict (*Do NOT reply. This is a scam.*), two reasons, a **Listen** button, and one-tap **Cybercrime 1930**, **Elderline 14567** and **Alert family** (WhatsApp). Nothing is stored, and every number and link is masked before the model sees the text.
- **Winter wellness check**: when a postman completes a visit, two quick questions: enough warm clothes, blankets or heating? Medicines for the next 7 days? A "No" opens a **wellness referral** in the Rescue Queue for a ward volunteer, ASHA worker or blanket drive to close, with no second visit.
- **Family tracking link**: each case has a read-only link (`/?track=<token>`, signed, no login) a son or daughter can open in another city. It shows the first name, district and each milestone (Requested → Postman assigned → Safety code matched → Certificate submitted → Accepted), a **cold-wave warning** when the district's overnight low is below 6 °C, and the SMS alerts they would get (clearly labelled as a simulated preview). It never shows Aadhaar, phone, PPO, ward pin code or the safety code, and agents never see the link.
- **Service outcomes (measured)**: first-attempt completion rate, the share saved by face/iris after fingerprints failed, average hours from request to accepted certificate, seniors left unserved by today's postman slots, and wellness referrals open/resolved. All are counted from recorded events and also go into the coordinator's CSV export.
- **Home-Verify**: a 4-question check a son or daughter can run to find the right path, with steps, a checklist and a WhatsApp share.
- **AI preparation briefing**: **Amazon Bedrock** writes a checklist, weather tips and an arrival script in the senior's language, with an English copy for the officer.
- **Accessibility**: A/A+ text size, high-contrast mode, keyboard-friendly dialogs, reduced-motion support, and large read-aloud subtitles wherever a spoken voice is not available.
- **Live Status**: an honest page showing what is running right now (host, database, AI, voice, weather, API latency), next to the AWS target.

### Guardrails
- A **live privacy guard** warns while you type, and the API **refuses** anything that looks like an Aadhaar number, OTP, PIN or account number before it is stored or sent to the model.
- **Role checks run on the server**, with a demo badge PIN for each signed-in role. Referral volunteers refer and escalate. Only the district coordinator assigns paths and opens Trust Passes. Only authorized agents claim rounds and record certificates.
- Every step is written to a **consent and audit timeline** on the case.
- PramanSetu **never generates the Digital Life Certificate**. Authorized IPPB agents do that on their own authorized devices; PramanSetu plans the visit and records the outcome. There is no live government or IPPB integration in this prototype.
- All people in the demo are fictional.

### Demo sign-in
| Role | Badge PIN |
|---|---|
| District coordinator | `2580` |
| IPPB agent | `4826` |
| Referral volunteer, Praman Saathi line | none |

The PINs are shown in the sign-in dialog for judges. Change them with `COORDINATOR_PIN` and `AGENT_PIN`.

## Architecture

```
React + Tailwind + Framer Motion + Leaflet + Recharts  ──(AWS Amplify Hosting)
        │
        ▼
API Gateway HTTP API  /api/{proxy+}
        │
        ▼
AWS Lambda (Node.js 22): queue · scoring · IVR intake · routes · roles · privacy guard · audit
        ├── Amazon DynamoDB      cases, districts, claimed rounds (single table)
        ├── Amazon Bedrock       briefings and spoken-intake parsing (Converse API)
        ├── Amazon Polly         phone-line voice (Kajal, hi-IN / en-IN)
        └── Sarvam AI (optional) Bulbul voices for all 7 languages, Saaras speech to text

EventBridge Scheduler (05:00 IST) ──► Lambda ──► Open-Meteo ──► DynamoDB
```

Everything is defined in [template.yaml](template.yaml) (AWS SAM). The same handler also runs as a plain Node server ([backend/dev-server.mjs](backend/dev-server.mjs)) for local use and for temporary hosting.

## Run it locally (2 minutes)

Needs Node.js 20+.

```powershell
cd backend; npm install; npm run dev
```

In a second terminal:

```powershell
cd frontend; npm install; npm run dev
```

Open http://localhost:5173. Locally, data is kept in a JSON file (`backend/data/`), briefings come from a rule-based template, and voices come from the browser. The **Live Status** page shows which mode is live. All settings are optional and listed in [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example).

Tests: `cd backend; npm test`

### Optional keys (server only)

Keys live only on the server, never in the browser. Put them in `backend/.env` locally, or in the host's environment settings.

| Variable | What it turns on |
|---|---|
| `SARVAM_API_KEY` | Sarvam AI voices for all 7 languages and speech-to-text. Get a key at [dashboard.sarvam.ai](https://dashboard.sarvam.ai). |
| `SARVAM_TTS_MODEL` | Voice model, default `bulbul:v3`. |
| `SARVAM_SPEAKER` | Voice, default `priya`. Must be a `bulbul:v3` speaker (for example `priya`, `kavya`, `ritu`, `rahul`); `anushka` belonged to `bulbul:v2`. |
| `SARVAM_GUIDE_SPEAKER` | SOBO's voice, default `ritu`. `SARVAM_GUIDE_PITCH` (−0.5 to 0.5, default `0.3`) and `SARVAM_GUIDE_PACE` (default `1.08`) make it brighter or calmer. |
| `GEMINI_API_KEY` | Google Gemini writes briefings and reads spoken intake when Bedrock is not configured (`GEMINI_MODEL`, default `gemini-flash-latest`). |

AI order: Amazon Bedrock if `BEDROCK_MODEL_ID` is set, else Gemini if `GEMINI_API_KEY` is set, else rule-based templates. **Live Status** always shows which one is answering.

### API routes added for voice

- `POST /api/tts` `{text, lang, voice}` (`voice` is `calm` or `guide`) → `{ok:true, provider, audioBase64, mimeType}` or `{ok:false, fallback:true, error}`. Answers are cached in memory.
- `POST /api/stt` `{audioBase64, mimeType, lang}` → `{ok, transcript}` (Sarvam speech-to-text).
- `POST /api/voice-parse` `{text, lang, name, age, district, ...}` → the parsed fields, the new case, its queue rank and the SMS safety code. Send `create:false` to parse without creating a case.

All three refuse Aadhaar numbers, OTPs, PINs and account numbers.

### Other routes

- `POST /api/planner` `{district, agents, perAgent, requests}` → a simulated district plan: summary, agent rounds and every fictional senior with their three-factor score and decision. Nothing is stored.
- `PATCH /api/cases/<id>` `{action:'payment', status:'restored'|'still_stopped'}` (coordinator) records the pension payment after the certificate is accepted.

- `POST /api/scamcheck` `{text, lang}` → `{verdict: scam|suspicious|no_flags, flags, reasons, source}`. Nothing is stored; numbers and links are masked before any model call.
- `GET /api/track/<token>` → the read-only family view (first name, district, milestones, cold-wave warning). Forged tokens get 404.
- `PATCH /api/cases/<id>` `{action:'verify', safetyCode, wellness:{warm, meds}}` records the wellness check; `{action:'wellnessResolve'}` (volunteer or coordinator) closes a referral.

## Backup hosting (Render + Vercel)

Before the AWS account was ready, the same code ran on free hosting, which stays up as a backup:

- **API**: Render web service, root `backend`, start command `node dev-server.mjs`.
- **Web**: Vercel, root `frontend`, environment variable `VITE_API_URL` = the Render URL.

For natural voices, add `SARVAM_API_KEY` (and optionally `GEMINI_API_KEY`) under the Render service's **Environment** tab; Render redeploys by itself.

Render's free disk is not permanent, so demo data resets when the service restarts or sleeps; the first request after a sleep takes up to a minute, and the app shows a "waking up" screen meanwhile. Real persistence is DynamoDB on AWS, below.

## Deploy to AWS

**How we deployed it (no terminal needed):** zip `backend/src` and `backend/package.json` (the AWS SDK is built into the Lambda runtime), upload the zip to an S3 bucket, change both `CodeUri` lines in `template.yaml` to `s3://<bucket>/<zip>`, then in **CloudFormation → Create stack → Upload a template file**, tick the three acknowledgements and submit. Use the Outputs tab's `ApiUrl` as `VITE_API_URL` for the frontend. This worked while CloudShell was still blocked by account verification.

Otherwise the easiest way is **AWS CloudShell**, a terminal inside the AWS console. It is already signed in and already has the AWS CLI and SAM CLI, so nothing is installed and no access keys are needed.

### 1. Backend (Lambda, API Gateway, DynamoDB, EventBridge)

Sign in to the AWS console, switch the region (top right) to **US East (N. Virginia) us-east-1**, and open **CloudShell** (the `>_` icon in the top bar). Paste:

```bash
git clone https://github.com/bhargavi-46/PramanSetu.git && cd PramanSetu
sam deploy --template-file template.yaml --stack-name pramansetu --resolve-s3 \
  --capabilities CAPABILITY_IAM --region us-east-1 --no-confirm-changeset
```

To add Sarvam voices, first save the key once in CloudShell's home folder (it stays there between sessions, outside the repo). Type it yourself:

```bash
read -s -p "Sarvam key: " K && echo "$K" > ~/.sarvam && chmod 600 ~/.sarvam
```

Then append `--parameter-overrides SarvamApiKey=$(cat ~/.sarvam)` to the `sam deploy` command. Add it **every time** you deploy: without it the key goes back to empty and the app falls back to Polly.

It takes 2–4 minutes and ends with `Successfully created/updated stack`. Then print the API address and check it:

```bash
API=$(aws cloudformation describe-stacks --stack-name pramansetu --region us-east-1 \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text); echo $API
curl -s $API/api/health
```

The health check should show `"store":"dynamodb"`, `"ai":"bedrock"` and `"tts":"polly"`. Copy the `ApiUrl`.

### Does it redeploy by itself?

| Part | After you push to `main` |
|---|---|
| **Frontend (Amplify)** | **Yes.** Amplify watches the `main` branch and rebuilds in about 3 minutes. |
| **Backend (SAM: Lambda, DynamoDB, API)** | **No.** Run this in CloudShell after each backend change (about 2 minutes): |

```bash
cd ~/PramanSetu && git pull
sam deploy --template-file template.yaml --stack-name pramansetu --resolve-s3 \
  --capabilities CAPABILITY_IAM --region us-east-1 --no-confirm-changeset \
  --parameter-overrides SarvamApiKey=$(cat ~/.sarvam)
```

Frontend-only changes need nothing. The DynamoDB data survives redeploys.

### 2. Frontend (Amplify Hosting)

1. Open **AWS Amplify** → **Create new app** → **GitHub**, and authorize access to the `PramanSetu` repo and the `main` branch.
2. Tick **My app is a monorepo** and enter `frontend` as the root directory. Amplify picks up [amplify.yml](amplify.yml).
3. Under **Advanced settings → Environment variables**, add `VITE_API_URL` = the `ApiUrl` from step 1.
4. **Save and deploy.** After about 3 minutes you get a link like `https://main.xxxx.amplifyapp.com`.
5. Open it → **Live Status**. Deployment, Database, AI model and Voice should all say **Live**.

### If something goes wrong

- **The briefing says "Rule-based template":** open **Bedrock → Model catalog → Amazon Nova Lite** in us-east-1 and request or confirm access, then try again. No redeploy needed.
- **The app says it cannot reach the API:** check `VITE_API_URL` in Amplify (no trailing slash), then **Redeploy this version**.
- **To delete everything:** run `sam delete --stack-name pramansetu --region us-east-1` in CloudShell, and delete the app in Amplify.

### Cost

A few dollars at most, paid from your credits: on-demand DynamoDB, Lambda, HTTP API, and small Bedrock and Polly calls. Set a budget alert at **Billing → Budgets → Create budget → $5** to be safe.

## Demo video plan (under 3 minutes)

Press **Take flying guide tour** on the Overview (or **Guide me** in the toolbar) and SOBO walks the same path in about a minute, in any of the 7 languages.

1. **0:00** The problem, on the before/after slider: 6 AM, 8 °C fog, 2.5 hours standing, fingerprint fails.
2. **0:25** Praman Saathi: Lakshmi Narayana presses **Speak naturally** and says her problem in Telugu (Sarvam voice answers). The SMS with her safety code appears and she lands in the queue. Or press 2 → 1 → 1 → 2 → 1 → 1 on the keypad.
3. **0:55** Rescue Queue: open her case, show the stacked score bar, then drag **What-if weather** to 2 °C and watch the queue re-rank.
4. **1:20** As coordinator (PIN 2580): dispatch *IPPB doorstep*, generate the Bedrock briefing in her language, open the **Trust Pass**.
5. **1:50** As IPPB agent (PIN 4826): Doorstep Map (point at the capacity panel and the case past 48 hours) → **Simulate postman dispatch** → claim the round → type the safety code → "Code matched — DLC recorded". Show that a wrong code is blocked, then as coordinator mark it **Accepted**, then confirm the **pension payment** as its own step.
4b. **1:40** **Capacity Planner**: 200 requests, 30 visits. Show the split bar, open one escalated person to show the three factors, then drag *Agents on duty* from 5 to 8 and watch who moves into today's visits.
5b. **2:05** Scam Check: tap the *OTP scam* example → "Do NOT reply. This is a scam." with two reasons and the 1930 button. Then open a case's **Family tracking link** to show the cold-wave warning a son or daughter sees.
6. **2:20** Switch the language to Telugu or Tamil to show the whole app change, and type a 12-digit number to show SOBO's privacy warning.
7. **2:35** AWS: the **Live Status** page, then Lambda, the DynamoDB table, the EventBridge schedule and Bedrock in the AWS console.
8. **2:55** Closing line.

## AI tools used

Code, translations and documentation were written with help from **Claude Code** (Anthropic). At runtime, **Amazon Bedrock** (or Google Gemini as a fallback) writes the preparation briefings and reads spoken intake, **Amazon Polly** and **Sarvam AI** speak the phone-line prompts, and Sarvam AI transcribes spoken requests.

## Credits and licences

- Guide character: **SOBO** by Patgrivet, from the Rive community, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([frontend/public/sobo.riv](frontend/public/sobo.riv)); animated with the Rive runtime (MIT)
- Voices and speech-to-text: [Sarvam AI](https://www.sarvam.ai/) (optional)
- Weather: [Open-Meteo](https://open-meteo.com/) (free, CC BY 4.0 data), with [MET Norway](https://api.met.no/) (free, CC BY 4.0 data) as the backup when Open-Meteo's free daily limit is used up on a shared cloud address
- Map tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL)
- React, Vite, Tailwind CSS, Framer Motion, lucide-react, Leaflet, react-leaflet, Recharts, qrcode.react (MIT / ISC / BSD)
- Fonts: Outfit, Plus Jakarta Sans, JetBrains Mono, Noto Sans (SIL Open Font License)
- AWS SDK for JavaScript v3 (Apache-2.0)
