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

## Contents

1. [Live on AWS](#live-on-aws-mumbai-ap-south-1)
2. [What's in it](#whats-in-it)
3. [System design](#system-design)
4. [Run it locally](#run-it-locally-2-minutes)
5. [Deploy to AWS](#deploy-to-aws)
6. [Demo video](#demo-video)

## Live on AWS (Mumbai, ap-south-1)

[![PramanSetu on AWS: animated architecture with live numbers from the running stack](docs/aws-architecture.gif)](demo-video/scene10-aws-architecture-animated-25s.mp4)

*The animation follows a real request through the stack. The "Measured live from AWS" panel was filled by calling the deployed API while recording. Click it for the 1080p video, or watch [the AWS console walkthrough](demo-video/scene12-aws-backend-live-16s.mp4).*

| | |
|---|---|
| **App** | https://main.d3ldemri3r9v9c.amplifyapp.com |
| **API health** | https://sx52y5pf9l.execute-api.ap-south-1.amazonaws.com/api/health |
| **Region** | Asia Pacific (Mumbai), `ap-south-1`, close to the users |
| **Infrastructure as code** | One AWS SAM template, [template.yaml](template.yaml), deployed as the CloudFormation stack `pramansetu` |

### AWS services and why we chose each one

| AWS service | How we use it | How it helped |
|---|---|---|
| **AWS Amplify Hosting** | Hosts the React single-page app over HTTPS | Families, coordinators and agents open it on any phone or laptop, served from India |
| **Amazon API Gateway** (HTTP API) | One route, `ANY /api/{proxy+}`, with CORS, in front of the backend | Secure public entry point that scales by itself; cheaper and faster than a REST API for this use |
| **AWS Lambda** (Node.js 22, arm64) | All backend logic: priority scoring, capacity planner, keypad and voice intake, doorstep routing, roles, privacy guard, scam rules | No server to manage or keep awake; about 0.1–0.3 s warm responses; pay only per request |
| **Amazon DynamoDB** (on-demand) | Single table for cases, districts, rounds and weather | Data is permanent and fast; a case logged by phone appears to the coordinator immediately |
| **Amazon EventBridge Scheduler** | Runs the weather Lambda every day at 05:00 IST | Cold-wave risk is fresh before seniors would queue at dawn, with no one pressing a button |
| **Amazon Polly** | Speaks prompts and results (Kajal, Hindi and English) | Seniors who cannot read a screen still hear what to do |
| **AWS CloudFormation + AWS SAM** | Creates every resource above, plus IAM roles, from one template | The whole backend can be rebuilt identically in about 2 minutes |
| **Amazon S3** | Holds the Lambda code package for CloudFormation | Deploys without a local toolchain |
| **Amazon CloudWatch Logs** | Logs from both Lambdas | We check errors and confirm the daily weather run |
| **Amazon Bedrock** (Nova Lite, APAC inference profile) | Written into the code for briefings and spoken-intake parsing | **Not live yet.** Our new account's verification was still pending at submission time, so AWS refused Bedrock calls and the app used its rule-based fallback. The in-app **Live Status** page shows "Fallback", not "Live". |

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

## System design

### 1. High-level architecture

```mermaid
flowchart LR
    subgraph Users["Users"]
        S["Senior / family<br/>phone or laptop"]
        C["District coordinator"]
        A["IPPB agent (postman)"]
        V["Referral volunteer"]
    end

    subgraph AWS["AWS Cloud · ap-south-1 (Mumbai)"]
        AMP["AWS Amplify Hosting<br/>React SPA"]
        APIGW["Amazon API Gateway<br/>HTTP API · /api/{proxy+}"]
        L1["AWS Lambda · ApiFunction<br/>Node.js 22 · arm64"]
        DDB[("Amazon DynamoDB<br/>single table · on-demand")]
        POLLY["Amazon Polly<br/>hi-IN / en-IN"]
        BR["Amazon Bedrock<br/>Nova Lite (pending verification)"]
        SCH["EventBridge Scheduler<br/>cron 05:00 IST"]
        L2["AWS Lambda · ColdWaveFunction"]
        CW["CloudWatch Logs"]
    end

    subgraph Ext["External (free, open data)"]
        OM["Open-Meteo<br/>MET Norway backup"]
        OSM["OpenStreetMap tiles"]
    end

    S & C & A & V -->|HTTPS| AMP
    AMP -->|"fetch · JSON"| APIGW
    APIGW -->|proxy integration| L1
    L1 -->|"Get / Put / Scan"| DDB
    L1 -->|SynthesizeSpeech| POLLY
    L1 -.->|"Converse API<br/>falls back to rules"| BR
    SCH -->|daily| L2
    L2 -->|forecast| OM
    L2 -->|tonight's minimum| DDB
    L1 & L2 --> CW
    AMP -.->|map tiles| OSM
```

### 2. Request flow: a senior calls the keypad line

```mermaid
sequenceDiagram
    autonumber
    actor Senior as Senior (keypad phone)
    participant Web as Amplify · React app
    participant GW as API Gateway
    participant Fn as Lambda (ApiFunction)
    participant DB as DynamoDB
    participant Polly as Amazon Polly

    Senior->>Web: Calls Praman Saathi, presses 2-1-1-2
    Web->>GW: POST /api/ivr {digits, lang}
    GW->>Fn: invoke (HTTP API proxy event)
    Fn->>Fn: Privacy guard rejects Aadhaar / OTP / PIN
    Fn->>Fn: Triage + 3-factor priority score
    Fn->>DB: PutItem CASE#id (status Requested)
    Fn-->>Web: case, queue rank, 4-digit safety code
    Web->>GW: POST /api/tts {text, lang}
    GW->>Fn: invoke
    Fn->>Polly: SynthesizeSpeech
    Polly-->>Fn: MP3 audio
    Fn-->>Web: audioBase64
    Web-->>Senior: Spoken confirmation + SMS preview
```

### 3. Scheduled job: morning cold-wave refresh

```mermaid
sequenceDiagram
    participant EB as EventBridge Scheduler
    participant Fn as Lambda (ColdWaveFunction)
    participant WX as Open-Meteo / MET Norway
    participant DB as DynamoDB
    EB->>Fn: 05:00 IST every day
    loop 7 districts
        Fn->>WX: Forecast for district lat/lon
        WX-->>Fn: Tonight's minimum, heat, rain
    end
    Fn->>DB: Update DISTRICT#* weather
    Note over DB: Next queue read re-ranks every case<br/>by today's travel risk
```

### 4. Case lifecycle (state machine)

```mermaid
stateDiagram-v2
    [*] --> Requested
    Requested --> Reviewed
    Reviewed --> Assigned: coordinator picks a path
    Assigned --> VisitScheduled: agent claims a round
    VisitScheduled --> AtDoor
    AtDoor --> CertificateGenerated: safety code matches
    AtDoor --> VisitScheduled: visit failed, rescheduled
    CertificateGenerated --> Accepted: pension office accepts
    CertificateGenerated --> Requested: not accepted, escalated
    Accepted --> PaymentConfirmed: coordinator confirms payment
    PaymentConfirmed --> [*]
```

A case counts as done only when the payment is confirmed, not when the certificate is generated.

### 5. Data model (DynamoDB single table)

| Partition key `pk` | Item | Main attributes |
|---|---|---|
| `CASE#<id>` | One pensioner case | name, age, district, ward, language, channel, needs, status, safety code (never sent to agents), audit timeline |
| `DISTRICT#<code>` | One of 7 districts | lat/lon, tonight's minimum, heat, rain, weather source, updated at |
| `CLAIM#<round>` | A doorstep round an agent has claimed | agent, claimed at |
| `META#<key>` | Seed marker and settings | version, seeded at |

Doorstep rounds (up to 6 homes, 11:30–14:30, grouped by ward) and priority scores are computed in Lambda on each read, so they always reflect today's weather. On-demand billing, so there is no capacity to plan. The table is seeded on first use and survives redeploys.

### 6. API surface

| Method and path | Purpose | Who |
|---|---|---|
| `GET /api/health` | Platform, region, store, AI and voice mode, weather coverage, call counts | Anyone |
| `GET /api/cases` · `PATCH /api/cases/{id}` | Ranked queue; assign, verify, accept, payment and wellness actions | Role-checked on the server |
| `POST /api/ivr` · `/api/voice-parse` · `/api/intake/parse` | Keypad, spoken and typed intake | Public lines |
| `POST /api/homecheck` | Family Home-Verify questions → safest route | Anyone |
| `POST /api/planner` | District capacity plan (simulated seniors) | Coordinator view |
| `GET /api/batches` | Doorstep rounds for the map, computed from the queue | Agent, coordinator |
| `POST /api/districts/refresh` | Refresh district weather on demand | Coordinator |
| `POST /api/scamcheck` | Scam verdict with reasons; nothing stored | Anyone |
| `POST /api/tts` · `/api/stt` | Polly or Sarvam voice; speech-to-text | Anyone |
| `GET /api/track/{token}` | Signed, read-only family tracking view | Link holder |

### 7. Security and privacy

- **Least-privilege IAM** generated by SAM: the API Lambda can only use its own table, `polly:SynthesizeSpeech` and `bedrock:InvokeModel`. The weather Lambda can only use the table.
- **No secrets in the browser.** Optional keys (Sarvam, Gemini) are Lambda environment variables; the Sarvam key is a `NoEcho` CloudFormation parameter.
- **Privacy guard on the server** rejects Aadhaar numbers, OTPs, PINs and account numbers before anything is stored or sent to a model. Numbers and links are masked before any AI call.
- **Role checks on the server** (coordinator, agent, volunteer), not just hidden buttons.
- **Trust Pass:** the agent must type the senior's 4-digit code, and sees the senior's name only on a match.
- **Signed family links** (`/api/track/<token>`) reveal milestones only; forged tokens get 404.
- **Audit timeline** on every case.

### 8. Reliability and graceful degradation

| If this fails | The app does this |
|---|---|
| Amazon Bedrock refuses or times out | Rule-based briefings and scam rules; Live Status shows "Fallback" |
| Open-Meteo hits its free limit | MET Norway is used instead; the source is shown |
| Polly or Sarvam is unavailable | Browser voices, then large read-aloud subtitles |
| No microphone | The voice box takes typed text |
| Agent has no signal | Visits recorded offline and synced later |

Each fallback is labelled in the UI, so the app never shows a "Live" badge for something that is not working.

### 9. Key design decisions

| Decision | Why | Trade-off |
|---|---|---|
| Serverless (Lambda + HTTP API) over a container or VM | Spiky, seasonal load (November), zero idle cost, no patching | Cold starts of about 1–2 s on the first call after idle |
| DynamoDB single table over a relational database | Simple key lookups; on-demand billing; no connections to manage from Lambda | Queue ranking is computed in Lambda, not by queries |
| Mumbai region | Users are in India; lowest latency | Some Bedrock models are served through the APAC inference profile |
| One handler for Lambda and a plain Node server | Same code runs locally and on backup hosting | Request translation layer in [handler.mjs](backend/src/handler.mjs) |
| AWS SAM / CloudFormation | Whole stack reproducible from one file, reviewable in Git | — |

### 10. Cost

All usage fits in the AWS Free Tier or a few cents a month for a district pilot: on-demand DynamoDB, Lambda per request, HTTP API per million calls, Polly per character. Nothing runs or bills while idle.

### Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Leaflet, Recharts, Rive (SOBO guide) |
| Backend | Node.js 22 (ES modules), AWS SDK for JavaScript v3 |
| Data | Amazon DynamoDB (JSON file locally) |
| Voice | Amazon Polly; Sarvam AI Bulbul (optional); browser speech as the last fallback |
| AI | Amazon Bedrock (Converse API), Google Gemini when Bedrock is not configured, rule-based templates otherwise |
| Infrastructure | AWS SAM, CloudFormation, Amplify Hosting ([amplify.yml](amplify.yml)) |

The same handler also runs as a plain Node server ([backend/dev-server.mjs](backend/dev-server.mjs)) for local use and the backup hosting.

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

Sign in to the AWS console, switch the region (top right) to **Asia Pacific (Mumbai) ap-south-1**, and open **CloudShell** (the `>_` icon in the top bar). Paste:

```bash
git clone https://github.com/bhargavi-46/PramanSetu.git && cd PramanSetu
sam deploy --template-file template.yaml --stack-name pramansetu --resolve-s3 \
  --capabilities CAPABILITY_IAM --region ap-south-1 --no-confirm-changeset \
  --parameter-overrides BedrockModelId=apac.amazon.nova-lite-v1:0
```

To add Sarvam voices, first save the key once in CloudShell's home folder (it stays there between sessions, outside the repo). Type it yourself:

```bash
read -s -p "Sarvam key: " K && echo "$K" > ~/.sarvam && chmod 600 ~/.sarvam
```

Then add `SarvamApiKey=$(cat ~/.sarvam)` to the `--parameter-overrides` line. Add it **every time** you deploy: without it the key goes back to empty and the app falls back to Polly.

It takes 2–4 minutes and ends with `Successfully created/updated stack`. Then print the API address and check it:

```bash
API=$(aws cloudformation describe-stacks --stack-name pramansetu --region ap-south-1 \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text); echo $API
curl -s $API/api/health
```

The health check should show `"platform":"aws-lambda"`, `"store":"dynamodb"` and `"tts":"polly"`. Copy the `ApiUrl`.

### Does it redeploy by itself?

| Part | After you push to `main` |
|---|---|
| **Frontend (Amplify)** | **Yes**, when the Amplify app is connected to GitHub. Ours was uploaded by hand (Deploy updates → drag and drop the built `dist` zip). |
| **Backend (SAM: Lambda, DynamoDB, API)** | **No.** Run this in CloudShell after each backend change (about 2 minutes): |

```bash
cd ~/PramanSetu && git pull
sam deploy --template-file template.yaml --stack-name pramansetu --resolve-s3 \
  --capabilities CAPABILITY_IAM --region ap-south-1 --no-confirm-changeset \
  --parameter-overrides BedrockModelId=apac.amazon.nova-lite-v1:0 SarvamApiKey=$(cat ~/.sarvam)
```

Frontend-only changes need nothing. The DynamoDB data survives redeploys.

### 2. Frontend (Amplify Hosting)

1. Open **AWS Amplify** → **Create new app** → **GitHub**, and authorize access to the `PramanSetu` repo and the `main` branch.
2. Tick **My app is a monorepo** and enter `frontend` as the root directory. Amplify picks up [amplify.yml](amplify.yml).
3. Under **Advanced settings → Environment variables**, add `VITE_API_URL` = the `ApiUrl` from step 1.
4. **Save and deploy.** After about 3 minutes you get a link like `https://main.xxxx.amplifyapp.com`.
5. Open it → **Live Status**. Deployment, Database, AI model and Voice should all say **Live**.

### If something goes wrong

- **The briefing says "Rule-based template":** open **Bedrock → Model catalog → Amazon Nova Lite** in ap-south-1 and request or confirm access, then try again. No redeploy needed. A brand-new account can be refused until AWS finishes verifying it.
- **The app says it cannot reach the API:** check `VITE_API_URL` in Amplify (no trailing slash), then **Redeploy this version**.
- **To delete everything:** run `sam delete --stack-name pramansetu --region ap-south-1` in CloudShell, and delete the app in Amplify.

### Cost

A few dollars at most, paid from your credits: on-demand DynamoDB, Lambda, HTTP API, and small Bedrock and Polly calls. Set a budget alert at **Billing → Budgets → Create budget → $5** to be safe.

## Demo video

The screen recordings used in the submission video are in [demo-video/](demo-video), including the two AWS clips:

| Clip | Shows |
|---|---|
| [scene10-aws-architecture-animated-25s.mp4](demo-video/scene10-aws-architecture-animated-25s.mp4) | Animated architecture with live numbers from the deployed API |
| [scene12-aws-backend-live-16s.mp4](demo-video/scene12-aws-backend-live-16s.mp4) | Live Status page, the CloudFormation stack, API Gateway → Lambda and the DynamoDB items in the AWS console |

To walk through the app yourself, press **Take flying guide tour** on the Overview (or **Guide me** in the toolbar): SOBO walks the main path in about a minute, in any of the 7 languages. Then try the keypad line (2 → 1 → 1 → 2 → 1 → 1), the What-if weather slider, the Capacity Planner, Scam Check and **Live Status**.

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
