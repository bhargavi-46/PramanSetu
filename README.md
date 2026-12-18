# PramanSetu

**Don't make an 82-year-old stand in a 6 AM winter bank queue. Bring the life certificate to her.**

Every November, India's pensioners must prove they are alive (*Jeevan Pramaan*, the annual life certificate). Anyone who misses it has their pension held from 1 December, right as the cold wave arrives. The people most likely to miss it are the ones least able to fix it: widows living alone, people over 80, people whose worn fingertips fail the bank's fingerprint scanner, and people with only a keypad phone. Their option today is a freezing early-morning queue.

PramanSetu finds these people, ranks them by how dangerous that queue would be for them, and routes each one to a way out:

| Way out | For whom |
|---|---|
| **Face auth at home** | A smartphone is available: the family does Jeevan Pramaan face authentication from home |
| **Authorized IPPB doorstep visit** | Housebound, or keypad-only and 80+ / living alone: an authorized IPPB agent comes between 11:30 and 14:30 |
| **Midday bank slot** | Can travel with help: go at 12–3 PM, the warmest hours, and ask for iris/face if fingerprints fail |

Built for **WeMakeDevs Winter Hacks (Dec 17–20, 2026)** by team **Kairo**: Bhargavi Piridi and Devraj Singh.

## What's in it

- **Rescue Queue**: one ranked queue for every intake channel. Each score (0–100) lists its reasons: tonight's minimum temperature in the district, age, living alone, widowhood, failed fingerprints, keypad-only phone, and days without pension.
- **Praman Saathi keypad line**: a simulated keypad-phone IVR in Hindi and English. Press 2, answer four yes/no questions, and the caller appears in the queue with an SMS confirmation. Prompts are spoken by **Amazon Polly** (Kajal, neural) when deployed.
- **Doorstep Routes**: doorstep visits grouped by ward pin code into afternoon rounds of up to 6 homes, most urgent first. Authorized agents claim a round and record each certificate.
- **Home-Verify**: a 4-question check a son or daughter can run to find the right path, with step-by-step instructions.
- **AI preparation briefing**: **Amazon Bedrock** writes a bilingual (Hindi + English) checklist, winter biometric tips and an arrival script for the agent.
- **Live cold wave**: **EventBridge Scheduler** runs a Lambda at 05:00 IST that pulls tonight's minimum temperature per district from Open-Meteo, so the ranking follows the real weather.

### Guardrails
- The API **refuses** anything that looks like an Aadhaar number, OTP, PIN or account number, before it is stored or sent to the model.
- **Role checks run on the server.** Referral volunteers refer and escalate. Only the district coordinator assigns paths. Only authorized agents claim rounds and record certificates.
- PramanSetu **never generates the Digital Life Certificate**. Authorized IPPB agents do that on their own authorized devices; PramanSetu plans the visit and records the outcome. There is no live government or IPPB integration in this prototype.
- All people in the demo are fictional.

## Architecture

```
React + Framer Motion  ──(AWS Amplify Hosting)
        │
        ▼
API Gateway HTTP API  /api/{proxy+}
        │
        ▼
AWS Lambda (Node.js 22): queue · scoring · IVR intake · routes · roles · privacy guard
        ├── Amazon DynamoDB      cases, districts, claimed rounds (single table)
        ├── Amazon Bedrock       bilingual briefings (Converse API)
        └── Amazon Polly         IVR voice (Kajal, hi-IN / en-IN)

EventBridge Scheduler (05:00 IST) ──► Lambda ──► Open-Meteo ──► DynamoDB
```

Everything is defined in [template.yaml](template.yaml) (AWS SAM).

## Run it locally (2 minutes)

Needs Node.js 20+.

```powershell
cd backend; npm install; npm run dev
```

In a second terminal:

```powershell
cd frontend; npm install; npm run dev
```

Open http://localhost:5173. Locally, data is kept in memory, briefings come from a rule-based template, and the IVR uses the browser's voice. The **Runs on AWS** page shows which mode is live.

Tests: `cd backend; npm test`

## Deploy to AWS

1. Install the tools (once):

```powershell
winget install Amazon.AWSCLI
```

```powershell
winget install Amazon.SAM-CLI
```

2. Run `aws configure` with an IAM user's access key. Use region `us-east-1`, which has the widest Bedrock and Polly coverage.
3. In the AWS console, open **Bedrock → Model access** and enable a model, e.g. **Amazon Nova Lite**.
4. Deploy the backend from the repo root:

```powershell
sam build; sam deploy --guided
```

Accept the defaults. If Bedrock says the model needs an inference profile, redeploy with `--parameter-overrides BedrockModelId=us.amazon.nova-lite-v1:0`. Copy the `ApiUrl` output.

5. Host the frontend on **AWS Amplify**: New app → GitHub → this repo. Amplify reads [amplify.yml](amplify.yml). Add the environment variable `VITE_API_URL` = the `ApiUrl` from step 4, then deploy.
6. Open the Amplify URL → **Runs on AWS**. All four tiles should show "Live on AWS".

Cost: a few dollars at most on the free tier and credits (on-demand DynamoDB, Lambda, HTTP API, small Bedrock and Polly calls).

## Demo video plan (under 3 minutes)

1. **0:00** The problem: an 82-year-old widow, pension stopped on 1 Dec, 6°C, 6 AM bank queue, fingerprint fails.
2. **0:25** Rescue Queue: press *Live cold-wave data*, open Kamla Devi, show *Why this score*.
3. **0:55** Praman Saathi: call from the keypad phone in Hindi, press 2-1-1-1-1-1, the SMS appears, she joins the queue at #3.
4. **1:35** Coordinator assigns *IPPB doorstep* → *Generate AI briefing* (Bedrock, Hindi + English).
5. **2:00** Switch to Authorized Agent → Doorstep Routes → claim the round → *DLC done* → "Pensions restored" goes up.
6. **2:25** AWS: the **Runs on AWS** page, then the Lambda, DynamoDB table, EventBridge schedule and Bedrock in the AWS console.
7. **2:50** Closing line.

## AI tools used

Code and documentation were written with help from **Claude Code** (Anthropic). Bedrock is used at runtime for briefings.

## Credits and licences

- Weather: [Open-Meteo](https://open-meteo.com/) (free, CC BY 4.0 data)
- React, Vite, Tailwind CSS, Framer Motion, lucide-react (MIT / ISC)
- AWS SDK for JavaScript v3 (Apache-2.0)
