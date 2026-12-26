# 🏏 Krikbuzz Live

> Don't just watch the match. Be part of it.

A real-time cricket experience where fans can follow every ball,
predict the next over, compete on a leaderboard, chat with other
fans and ask AI questions about the match.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-10%20Passed-brightgreen)
![Deployment](https://img.shields.io/badge/Deployed-Railway-blueviolet)

### [🚀 Explore the Live Application](https://krikbuzz-live-production-1e2108f0.up.railway.app)

No need to wait for a real cricket match. Our simulated match runs
continuously, so there is always something happening!

---

## 💡 The Idea Behind Krikbuzz Live

Cricket is more than just a scoreboard.

When watching a match, fans naturally make predictions, discuss
performances, celebrate wickets and ask questions about what is
happening on the field.

However, a traditional scoreboard mostly provides information.
It doesn't always give fans an opportunity to participate.

That's what I wanted to change with Krikbuzz Live.

The idea was to build a platform where live cricket, fan interaction
and artificial intelligence come together in one place.

I also wanted to make sure the experience remained reliable when
multiple users joined at the same time, lost their internet
connection or switched between devices.

Krikbuzz Live is my attempt to bring that experience to life.

---

## ✨ What Can You Do?

### 🔴 Follow Every Ball

Watch the match unfold in real time without refreshing the page.

The scoreboard displays runs, wickets, overs, run rate, extras,
recent deliveries and chase information. Behind the scenes,
a cricket simulation engine handles boundaries, wides, no-balls,
free hits, wickets and innings transitions.

### 🎯 Predict. Play. Compete.

Think the batting team will score big in the next over?

Choose one of three prediction buckets:

| Prediction | Runs in the next over |
|---|---|
| 🟢 Low | 0–5 |
| 🟡 Medium | 6–10 |
| 🔴 High | 11+ |

Earn 10 points for a correct prediction and 3 points for an
adjacent prediction.

Predictions automatically lock when the target over begins,
and the leaderboard updates after the results are calculated.

### 🤖 Commentary That Follows the Game

Every delivery receives immediate commentary.

An asynchronous AI layer selects factually accurate commentary
from validated options, while caching helps reduce repeated
API requests.

Even if an AI provider becomes unavailable, the match continues
without interruption using fallback commentary.

### 💬 Connect With Other Fans

Celebrate a boundary, discuss a player's performance or support
your favourite team through real-time fan chat.

AI-assisted moderation and Redis-based rate limiting help keep
the conversation respectful and enjoyable.

### ✨ Ask the Match

Curious about what's happening?

Try asking:

- Who is the top scorer?
- What is the current run rate?
- What happened on the last ball?
- How many wickets have fallen?
- What is the current score?

Instead of relying on an AI model to guess the answer, the
application uses AI to understand the question and retrieves
the relevant facts from stored match data.

You can also ask questions using your voice on supported browsers.

### 📊 Understand the Bigger Picture

At the end of an innings, Krikbuzz Live provides a summary
along with three key highlights.

This helps fans quickly understand the important moments
without reading the entire ball-by-ball history.

### 🔔 Never Miss a Wicket

Enable wicket notifications to receive Web Push alerts,
even when the application tab is closed, subject to browser
support and notification permissions.

### 📱 Stay Connected, Even Offline

Lost your internet connection?

The Progressive Web App stores the last-known scorecard locally
and displays it with an offline indicator.

Once connectivity returns, the application reconnects and
synchronizes with the live match.

---

## ⚡ More Than Just a Cricket Dashboard

One of the biggest challenges while building this project was
making sure that every connected fan received the correct
delivery in the correct order.

A cricket application becomes unreliable if users see different
scores, miss deliveries or receive duplicate events.

To address this, Krikbuzz Live uses:

- Persistent ball-by-ball history in PostgreSQL.
- Increasing sequence numbers for every delivery.
- WebSocket connections for real-time updates.
- Automatic reconnection and missed-event replay.
- Duplicate prevention and sequence-gap detection.
- Redis Pub/Sub for communication between backend instances.
- Heartbeat monitoring and slow-client protection.

PostgreSQL remains the source of truth, while WebSockets and
Redis handle real-time event distribution.

---

## 🏗️ How Everything Works

```mermaid
flowchart TD
    U[Cricket Fans]
    F[React and TypeScript Frontend]
    A[Express REST API]
    W[WebSocket Hub]
    S[Cricket Simulator]
    P[Prediction Engine]
    D[(PostgreSQL)]
    R[(Redis Pub/Sub)]
    AI[AI Processing Layer]
    G[Groq]
    M[Google Gemini]
    N[Web Push Notifications]
    B[Second Backend Instance]

    U <--> F
    F <-->|REST Requests| A
    F <-->|Live Updates| W
    A --> D
    S --> D
    S --> P
    P --> D
    S --> W
    S --> AI
    AI --> G
    AI --> M
    AI --> D
    AI --> W
    W <--> R
    R <--> B
    B --> D
    S --> N
    N --> F
    A --> AI
    A --> R
```

### From a Single Ball to Every Connected Fan

1. The simulator generates a new delivery.
2. The cricket engine calculates the updated match state.
3. The delivery and updated state are saved in PostgreSQL.
4. The WebSocket hub broadcasts the committed event.
5. Redis forwards the event to other backend instances.
6. Commentary is processed asynchronously.
7. Predictions are settled when an over ends.
8. Fans receive the updates without refreshing their screens.

The scoring engine does not wait for AI responses. This keeps
the live match independent of external AI response times.

---

## 🧠 Making AI Useful and Reliable

Rather than adding AI simply for the sake of using it,
I wanted it to solve meaningful problems within the application.

| AI Feature | Purpose |
|---|---|
| Commentary | Provide contextual descriptions of deliveries |
| Match Q&A | Help fans understand match statistics |
| Chat moderation | Identify inappropriate conversations |
| Innings summaries | Highlight important match events |

### Hybrid AI Approach

The application integrates Groq and Google Gemini with provider
failover, request timeouts and rate-limit cooldowns.

Commentary requests are processed in batches, and previously
validated commentary is cached for matching delivery contexts.

This reduces unnecessary API calls while keeping the match
experience independent of AI availability.

When a provider is unavailable, supported features use fallback
mechanisms. Chat moderation can reject or temporarily refuse
messages when safe moderation cannot be completed.

---

## 📈 Tested, Not Just Built

Building the features was only one part of the challenge.
I also wanted to see how the application behaved with multiple
simultaneous connections.

### Redis Multi-Instance Load Test

Two backend instances were connected to the same PostgreSQL
and Redis services, with 25 WebSocket clients on each instance.

Only one backend was responsible for automatic simulation.

| Metric | Observed Result |
|---|---:|
| Simultaneous WebSocket clients | 50 |
| Expected deliveries | 250 |
| Successful deliveries | 250 |
| Delivery success rate | 100% |
| Maximum delivery latency | 393 ms |
| Maximum arrival spread | 166 ms |
| Duplicate deliveries | 0 |
| Missing sequences | 0 |

Cross-instance chat was also tested successfully in both
directions, along with visible reconnection recovery.

These measurements were recorded in a local two-instance
environment, not a multi-instance production deployment.

### AI Commentary Coverage

On December 26, 2026, I inspected 528 persisted deliveries
from the deployed application.

| Metric | Result |
|---|---:|
| Deliveries inspected | 528 |
| AI-assisted commentary | 528 |
| Fallback-only commentary | 0 |
| Observed coverage | 100% |

This includes cached AI-selected commentary. It does not mean
that every delivery triggered a fresh LLM request.

### Cricket Engine Tests

All 10 unit tests passed successfully.

The tests cover:

- Boundary scoring
- Wide and no-ball handling
- Free-hit rules
- Wicket handling
- Over completion
- Prediction buckets and points
- Deterministic simulation
- Innings transitions

---

## 🛠️ Built With

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| UI and Animations | Tailwind CSS, Lucide React, Framer Motion |
| Backend | Node.js, Express.js |
| Real-Time Communication | Native WebSockets (ws) |
| Database | PostgreSQL, Prisma ORM |
| Distributed Events | Redis Pub/Sub |
| Artificial Intelligence | Groq, Google Gemini |
| Authentication | JWT, bcrypt |
| Input Validation | Zod |
| Offline Support | Progressive Web App, Service Worker |
| Notifications | Web Push, VAPID |
| Testing | Vitest, WebSocket integration scripts |
| Infrastructure | Docker Compose, Railway |
| Version Control | Git, GitHub |

---

## 🚀 Getting Started

Want to explore the code or run Krikbuzz Live on your own machine?

### Prerequisites

Make sure you have:

- Node.js 24 or a compatible version
- npm
- Git
- Docker Desktop with Docker Compose
- A Groq or Gemini API key for AI functionality

### 1. Clone the Repository

```bash
git clone https://github.com/AmishaK43/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Install Dependencies

```bash
npm ci
```

### 3. Start PostgreSQL and Redis

```bash
docker compose up -d
```

### 4. Configure Environment Variables

Create a local `.env` file using the provided template.

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Linux/macOS:

```bash
cp .env.example .env
```

Configure the database URL, Redis URL, JWT secret and AI
provider credentials inside `.env`.

Generate a secure JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

For optional wicket notifications, generate VAPID keys:

```bash
npx web-push generate-vapid-keys
```

Keep your credentials private. Never commit the actual `.env` file.

### 5. Initialize the Database

```bash
npx prisma generate
npx prisma migrate deploy
```

### 6. Start the Application

Start the backend:

```bash
npm run server
```

Open another terminal and start the frontend:

```bash
npm run client
```

Visit http://localhost:5173

### Run the Production Build Locally

```bash
npm run build
npm start
```

Visit http://localhost:4000

Stop the development backend first if it is already using
port 4000.

---

## 📂 A Quick Look at the Codebase

```text
krikbuzz-live/
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── server/
│   ├── ai/          # AI providers and processing
│   ├── config/      # Database and Redis connections
│   ├── engine/      # Cricket simulation and scoring
│   ├── middleware/  # Authentication and authorization
│   ├── routes/      # REST API endpoints
│   ├── services/    # Match, prediction and event services
│   ├── utils/       # Shared utilities
│   ├── websocket/   # Live broadcasting and replay
│   ├── app.js
│   └── index.js
│
├── src/
│   ├── components/  # Interactive UI components
│   ├── hooks/       # Live connection and match state
│   ├── services/    # Frontend API communication
│   ├── types/       # TypeScript definitions
│   ├── App.tsx
│   └── main.tsx
│
├── tests/
├── docker-compose.yml
├── .env.example
├── package.json
└── README.md
```

---

## 🔌 API Reference

The application exposes REST endpoints for authentication,
match information and fan interactions.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Check application health |
| POST | `/api/auth/signup` | Create a fan account |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/matches` | List available matches |
| GET | `/api/matches/demo` | Get current match state |
| GET | `/api/matches/demo/recent` | Get snapshot and recent balls |
| GET | `/api/matches/demo/balls?since=0` | Retrieve delivery history |
| POST | `/api/matches/demo/predictions` | Submit a prediction |
| GET | `/api/matches/demo/predictions` | Get prediction history |
| GET | `/api/matches/demo/leaderboard` | View fan rankings |
| POST | `/api/matches/demo/chat` | Send a chat message |
| POST | `/api/matches/demo/ask` | Ask a match question |
| GET | `/api/matches/demo/summaries` | View innings insights |
| POST | `/api/matches/demo/simulate` | Simulate a ball as admin |

Protected endpoints require a JWT bearer token.

### WebSocket Connection

```text
ws://localhost:4000/ws?matchId=demo&since=0
```

The `since` parameter represents the last received delivery
sequence, allowing clients to recover missed deliveries.

Supported events:

```text
ball
commentary
leaderboard
chat
summary
ready
```

---

## 🧪 Run the Tests

### Unit Tests

```bash
npm test
```

### Production Build

```bash
npm run build
```

### Redis Scaling Test

Start the first backend in PowerShell:

```powershell
$env:PORT="4000"
$env:DISABLE_SIMULATOR="0"
npm start
```

Start the second backend in a separate terminal:

```powershell
$env:PORT="4001"
$env:DISABLE_SIMULATOR="1"
npm start
```

Run the test from a third terminal:

```bash
node tests/redis-scaling.manual.js
```

Both instances share the same PostgreSQL and Redis services.
Only the first instance runs the automatic simulator.

---

## 🏆 Beyond the Core Requirements

Some of my favourite additions to this project are the features
that make it feel closer to a complete cricket application.

- [x] Redis-based multi-instance event distribution
- [x] AI-powered innings summaries with three highlights
- [x] Wicket push notifications
- [x] Offline PWA scorecard
- [x] Voice-based match questions
- [x] Responsive desktop and mobile interface

Multi-instance scaling was demonstrated locally, while push
notifications and voice input were tested on a supported
mobile browser.

---

## 🔐 Security and Responsible AI

Security was considered throughout the development process.

The application uses bcrypt for password hashing, JWT for
authentication, role-based authorization, Zod for input
validation and Helmet for HTTP security headers.

The simulation endpoint is restricted to administrators.

Chat messages are moderated and limited to five messages
within ten seconds per user.

AI-generated or AI-assisted content is based on available
match information, with deterministic fallbacks where supported.

---

## Demo Account

Want to explore the interactive features without creating
a new account? You can use the following demo credentials.

- Email: `judge.demo@example.com`
- Password: `KrikbuzzDemo@2026`
- Role: Fan

The demo account provides access to predictions, fan chat
and other standard fan features.

You can also create your own account to explore the
application independently.

## ☁️ Deployment

Krikbuzz Live is deployed on Railway with PostgreSQL and Redis.

The Express backend serves both the API and the compiled
React frontend.

Build command:

```bash
npm run build:prod
```

Start command:

```bash
npm run start:prod
```

[Open the deployed application](https://krikbuzz-live-production-1e2108f0.up.railway.app)

---

## 🌱 What I Learned and What Comes Next

This project taught me that building a real-time application
is not just about sending data quickly.

It is also about making sure the data is correct, arrives in
order, survives disconnections and remains consistent across
different users.

Integrating AI introduced another challenge: keeping the
experience useful even when external providers were slow,
rate-limited or unavailable.

These challenges shaped many of the architectural decisions
behind Krikbuzz Live.

### Current Limitations

There is still room for improvement:

- Matches are simulated rather than connected to real cricket feeds.
- Public deployment latency has exceeded one second in previous tests.
- Multi-instance scaling has been verified locally, but the public
  deployment currently runs one application instance.
- Automatic simulator leader election and failover are not implemented.
- Redis Pub/Sub is not durable; PostgreSQL replay recovers missed
  ball events when clients reconnect.
- Fresh AI commentary and summaries depend on provider availability
  and API quotas.
- Match Q&A supports recognized match-related question types.
- Push notifications and voice input depend on browser support.
- The production build reports a JavaScript chunk-size warning.

### Future Plans

- Integrate real-world cricket data.
- Improve public deployment latency.
- Add automatic simulator failover.
- Explore durable distributed event streaming.
- Introduce deeper player and team analytics.
- Improve commentary variety.
- Optimize frontend performance further.

---

## AI Usage Log

During the development of Krikbuzz Live, I used ChatGPT
as a development assistant to support implementation,
technical problem-solving, debugging and testing.

| Tool | Usage |
|---|---|
| ChatGPT | Architecture guidance, code generation and refinement, debugging, testing and documentation |
| Google Gemini | Match Q&A, commentary, chat moderation and innings summaries |
| Groq | AI commentary and alternative provider support |

AI-assisted code was integrated and tested in my local
development environment. I verified functionality through
unit tests, API testing, WebSocket load testing and manual
testing of the deployed application.

The application uses asynchronous AI processing, caching,
provider failover and data-grounded responses to improve
reliability and reduce unnecessary API requests.


## 👩‍💻 Meet the Developer

**Amisha Kumari**

Third-year B.Tech student  
Computer Science and Engineering  
OP Jindal University

I built Krikbuzz Live as a hackathon project to explore the
intersection of real-time systems, full-stack development,
artificial intelligence and interactive user experiences.

From designing the interface to implementing the cricket engine,
database, WebSocket infrastructure and AI features, this project
has been an exciting hands-on learning experience.

[GitHub Profile](https://github.com/AmishaK43)

---

<div align="center">

### Built for cricket fans. Designed for real-time interaction.

🏏 Every ball matters. Every fan belongs.

**Krikbuzz Live**

</div>