# PramanSetu

**Don't make an 82-year-old stand in a 6 AM winter bank queue. Bring the life certificate to her.**

Every November, India's pensioners must prove they are alive (*Jeevan Pramaan*, the annual life certificate). Anyone who misses it has their pension held from 1 December, right as the cold wave arrives. The people most likely to miss it are the ones least able to fix it: widows living alone, people over 80, people whose worn fingertips fail the bank's fingerprint scanner, and people with only a keypad phone. Their option today is a freezing early-morning queue.

PramanSetu finds these people, ranks them by how dangerous that queue would be for them today, and routes each one to a way out:

| Way out | For whom |
|---|---|
| **Face auth at home** | A smartphone is available: the family does Jeevan Pramaan face authentication from home |
| **Authorized IPPB doorstep visit** | Housebound, or keypad-only and 80+ / living alone: an authorized IPPB postman comes between 11:30 and 14:30 |
| **Midday bank slot** | Can travel with help: go at 12–3 PM, the safest hours, and ask for iris/face if fingerprints fail |

Built for **WeMakeDevs Winter Hacks (Dec 17–20, 2026)** by team **Kairo**: Bhargavi Piridi and Devraj Singh.

## What's in it

- **7 languages, end to end**: English, Telugu, Hindi, Tamil, Kannada, Bengali and Marathi. One switch changes every screen, the keypad-line prompts, SMS text, briefings and the Trust Pass. Seniors are addressed respectfully (for example *గారు* in Telugu, *जी* in Hindi).
- **Overview**: a before/after slider (6 AM queue vs. midday doorstep visit), live pilot counters, district risk vs. weather charts, hours / km / rupees saved, and CSV export.
- **Rescue Queue**: one ranked queue for every intake channel across 7 districts. Each score (0–100) is a stacked bar of its reasons: tonight's cold, today's heat or heavy rain, age, living alone, widowhood, failed fingerprints, keypad-only phone, and days without pension. A **What-if weather** slider (2–44 °C) re-ranks the queue live.
- **Saathi, a flying guide**: SOBO, an animated character, flies around the app on a 6-step spotlight tour that switches screens by itself and reads each step aloud in the chosen language. His mouth moves with the voice. He reacts live: he warns if someone types an Aadhaar number, OTP or PIN, celebrates when a postman's safety code matches, and flags a cold wave when the What-if weather drops to 5 °C or below. Tap him any time for *Take flying tour*, *Explain this page*, *Voice on/off* or *Hide guide*.
- **Praman Saathi line**: a simulated keypad phone with DTMF tones and a waveform. Four demo callers (Lakshmi Narayana, 83, Warangal and Venkamma, 86, Vijayawada in Telugu; Shanti Devi in Hindi; Murugan in Tamil) or a custom caller. **Speak naturally**: the senior just says what happened (*"నా పెన్షన్ ఆగిపోయింది, బ్యాంకులో వేలిముద్ర పడలేదు..."*). The server pulls out pension stopped, fingerprint failed, housebound, living alone and the district, creates the case and sends an SMS with the 4-digit safety code. Where the browser has no microphone, the same box takes typed text.
- **Natural Indian voices**: with a Sarvam AI key, every prompt is spoken by **Sarvam AI Bulbul** in all 7 languages (te-IN, hi-IN, ta-IN, kn-IN, bn-IN, mr-IN, en-IN), and speech input uses Sarvam's speech-to-text. Without a key the app falls back to the browser's voices, and to large karaoke-style subtitles where no voice exists.
- **Doorstep Map**: visits grouped by ward into afternoon rounds of up to 6 homes, drawn on an OpenStreetMap map with urgency markers and the route line. Press **Simulate postman dispatch** to watch the postman travel the route. Map, List and Split views.
- **Anti-scam Trust Pass**: each visit gets a 4-digit safety code, the postman's initials and badge, the visit window and a QR. Download as PNG, print, or send on WhatsApp. **The postman must type the senior's code before the certificate can be recorded**; agents never see the code.
- **Missed visits and offline mode**: if a visit fails (dry fingers, face mismatch, not home, low light), it is rescheduled and a WhatsApp/SMS goes to the senior. Agents can record visits offline and sync later.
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
| `GEMINI_API_KEY` | Google Gemini writes briefings and reads spoken intake when Bedrock is not configured (`GEMINI_MODEL`, default `gemini-flash-latest`). |

AI order: Amazon Bedrock if `BEDROCK_MODEL_ID` is set, else Gemini if `GEMINI_API_KEY` is set, else rule-based templates. **Live Status** always shows which one is answering.

### API routes added for voice

- `POST /api/tts` `{text, lang}` → `{ok:true, provider, audioBase64, mimeType}` or `{ok:false, fallback:true, error}`. Answers are cached in memory.
- `POST /api/stt` `{audioBase64, mimeType, lang}` → `{ok, transcript}` (Sarvam speech-to-text).
- `POST /api/voice-parse` `{text, lang, name, age, district, ...}` → the parsed fields, the new case, its queue rank and the SMS safety code. Send `create:false` to parse without creating a case.

All three refuse Aadhaar numbers, OTPs, PINs and account numbers.

## Temporary hosting (before AWS credits arrive)

While the AWS credits were pending, the same code runs on free hosting:

- **API**: Render web service, root `backend`, start command `node dev-server.mjs`.
- **Web**: Vercel, root `frontend`, environment variable `VITE_API_URL` = the Render URL.

For natural voices, add `SARVAM_API_KEY` (and optionally `GEMINI_API_KEY`) under the Render service's **Environment** tab; Render redeploys by itself.

Render's free disk is not permanent, so demo data resets when the service restarts or sleeps; the first request after a sleep takes up to a minute, and the app shows a "waking up" screen meanwhile. Real persistence is DynamoDB on AWS, below.

## Deploy to AWS

The easiest way is **AWS CloudShell**, a terminal inside the AWS console. It is already signed in and already has the AWS CLI and SAM CLI, so nothing is installed and no access keys are needed.

### 1. Backend (Lambda, API Gateway, DynamoDB, EventBridge)

Sign in to the AWS console, switch the region (top right) to **US East (N. Virginia) us-east-1**, and open **CloudShell** (the `>_` icon in the top bar). Paste:

```bash
git clone https://github.com/bhargavi-46/PramanSetu.git && cd PramanSetu
sam deploy --template-file template.yaml --stack-name pramansetu --resolve-s3 \
  --capabilities CAPABILITY_IAM --region us-east-1 --no-confirm-changeset
```

To add Sarvam voices, append `--parameter-overrides SarvamApiKey=<your key>` to that command (the key is stored as a hidden parameter).

It takes 2–4 minutes and ends with `Successfully created/updated stack`. Then print the API address and check it:

```bash
API=$(aws cloudformation describe-stacks --stack-name pramansetu --region us-east-1 \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text); echo $API
curl -s $API/api/health
```

The health check should show `"store":"dynamodb"`, `"ai":"bedrock"` and `"tts":"polly"`. Copy the `ApiUrl`.

To redeploy after a code change: `cd ~/PramanSetu && git pull` and run the same `sam deploy` command again.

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
5. **1:50** As IPPB agent (PIN 4826): Doorstep Map → **Simulate postman dispatch** to watch the postman → claim the round → type the safety code → "Code matched — DLC recorded". Show that a wrong code is blocked.
6. **2:20** Switch the language to Telugu or Tamil to show the whole app change, and type a 12-digit number to show SOBO's privacy warning.
7. **2:35** AWS: the **Live Status** page, then Lambda, the DynamoDB table, the EventBridge schedule and Bedrock in the AWS console.
8. **2:55** Closing line.

## AI tools used

Code, translations and documentation were written with help from **Claude Code** (Anthropic). At runtime, **Amazon Bedrock** (or Google Gemini as a fallback) writes the preparation briefings and reads spoken intake, **Amazon Polly** and **Sarvam AI** speak the phone-line prompts, and Sarvam AI transcribes spoken requests.

## Credits and licences

- Guide character: **SOBO** by Patgrivet, from the Rive community, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) ([frontend/public/sobo.riv](frontend/public/sobo.riv)); animated with the Rive runtime (MIT)
- Voices and speech-to-text: [Sarvam AI](https://www.sarvam.ai/) (optional)
- Weather: [Open-Meteo](https://open-meteo.com/) (free, CC BY 4.0 data)
- Map tiles: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL)
- React, Vite, Tailwind CSS, Framer Motion, lucide-react, Leaflet, react-leaflet, Recharts, qrcode.react (MIT / ISC / BSD)
- Fonts: Outfit, Plus Jakarta Sans, JetBrains Mono, Noto Sans (SIL Open Font License)
- AWS SDK for JavaScript v3 (Apache-2.0)
