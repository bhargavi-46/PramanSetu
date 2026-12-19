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

The easiest way is **AWS CloudShell**, a terminal inside the AWS console. It is already signed in and already has the AWS CLI and SAM CLI, so nothing is installed and no access keys are needed.

### 1. Backend (Lambda, API Gateway, DynamoDB, EventBridge)

Sign in to the AWS console, switch the region (top right) to **US East (N. Virginia) us-east-1**, and open **CloudShell** (the `>_` icon in the top bar). Paste:

```bash
git clone https://github.com/bhargavi-46/PramanSetu.git && cd PramanSetu
sam deploy --template-file template.yaml --stack-name pramansetu --resolve-s3 \
  --capabilities CAPABILITY_IAM --region us-east-1 --no-confirm-changeset
```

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
5. Open it → **Runs on AWS**. All four tiles should say "Live on AWS".

### If something goes wrong

- **The briefing says "Rule-based template (Bedrock unavailable)":** open **Bedrock → Model catalog → Amazon Nova Lite** in us-east-1 and request or confirm access, then try again. No redeploy needed.
- **The app says it cannot reach the API:** check `VITE_API_URL` in Amplify (no trailing slash), then **Redeploy this version**.
- **To delete everything:** run `sam delete --stack-name pramansetu --region us-east-1` in CloudShell, and delete the app in Amplify.

### Cost

A few dollars at most, paid from your credits: on-demand DynamoDB, Lambda, HTTP API, and small Bedrock and Polly calls. Set a budget alert at **Billing → Budgets → Create budget → $5** to be safe.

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
