# Krikbuzz Live — System Architecture

## 1. Architecture Overview

While building Krikbuzz Live, my main priority was to keep
the match running smoothly while supporting multiple users,
interactive features and AI-powered functionality.

I divided the application into smaller components so that
scoring, real-time communication, predictions and AI processing
could work independently without unnecessarily blocking
one another.

The application follows a client-server architecture with
persistent database storage, event-driven communication
and asynchronous AI processing.

## 2. System Architecture Diagram

```mermaid
flowchart TD
    U[Cricket Fans]
    F[React and TypeScript Frontend]
    A[Express REST API]
    W[WebSocket Hub]
    S[Match Simulator]
    C[Cricket Scoring Engine]
    P[Prediction Engine]
    D[(PostgreSQL)]
    R[(Redis)]
    AI[Asynchronous AI Layer]
    G[Groq API]
    M[Google Gemini API]
    N[Web Push Service]
    B[Second Backend Instance]

    U <--> F
    F <-->|HTTP REST| A
    F <-->|Live Events| W

    A --> D
    A --> R
    A --> AI

    S --> C
    C --> D
    C --> P
    P --> D
    C --> W
    C --> AI
    C --> N

    AI --> G
    AI --> M
    AI --> D
    AI --> W

    W <-->|Pub/Sub| R
    R <--> B
    B --> D

    N --> F
```

The diagram includes the second backend instance used
during local Redis scaling tests. The current public
Railway deployment runs a single application instance.

## 3. Main Components

### Frontend

The frontend is built using React, TypeScript, Vite and
Tailwind CSS.

It is responsible for displaying the scoreboard, commentary,
predictions, leaderboard, fan chat and AI match assistant.

A dedicated live-match hook manages the WebSocket connection,
sequence tracking, reconnection and local scorecard caching.

The interface is responsive and supports both desktop
and mobile devices.

### Backend

The backend is built using Node.js and Express.

I separated routes, services, middleware, the cricket engine
and AI processing into different modules to make the code
easier to maintain and test.

The backend handles:

- Authentication and authorization
- Cricket simulation and scoring
- Prediction submission and settlement
- Match data retrieval
- Fan chat and moderation
- AI question processing
- WebSocket event distribution
- Wicket notifications

### Database

PostgreSQL is the primary source of truth.

I chose a relational database because users, matches,
predictions, deliveries and chat messages have structured
relationships.

Prisma provides database access, schema management
and migrations.

### Redis

Redis serves two main purposes:

1. Distributing real-time events between backend instances
   using Pub/Sub.
2. Managing distributed chat rate limiting.

Redis is not used as the permanent source of match data.
Persistent information remains in PostgreSQL.

## 4. Data Model

```mermaid
erDiagram
    USER ||--o{ PREDICTION : submits
    USER ||--o{ CHAT : sends
    USER ||--o{ PUSH_SUBSCRIPTION : registers

    MATCH ||--o{ BALL : contains
    MATCH ||--o{ PREDICTION : receives
    MATCH ||--o{ CHAT : contains
    MATCH ||--o{ INNINGS_SUMMARY : produces

    USER {
        string id PK
        string email UK
        string name
        string passwordHash
        string role
        datetime createdAt
    }

    MATCH {
        string id PK
        int seq
        json state
    }

    BALL {
        string matchId PK
        int seq PK
        int cycle
        int innings
        int over
        json payload
        string commentary
        string commentarySource
        datetime createdAt
    }

    PREDICTION {
        string id PK
        string matchId FK
        string userId FK
        int cycle
        int innings
        int over
        string bucket
        int points
        string actual
        datetime createdAt
    }

    CHAT {
        string id PK
        string matchId FK
        string userId FK
        string text
        datetime createdAt
    }

    PUSH_SUBSCRIPTION {
        string id PK
        string userId FK
        string endpoint UK
        string p256dh
        string auth
        datetime createdAt
        datetime updatedAt
    }

    INNINGS_SUMMARY {
        string id PK
        string matchId FK
        int cycle
        int innings
        string summary
        json highlights
        string source
        datetime createdAt
    }
```

This diagram shows the main entities and their relationships.
The complete field definitions, indexes and constraints are
available in `prisma/schema.prisma`.

### User

Stores account information, hashed passwords and user roles.

The two supported roles are fan and admin.

### Match

Stores the latest match state and delivery sequence.

The state includes scoring information, innings progress,
batting statistics, bowling statistics and other information
required by the cricket engine.

### Ball

Stores every generated delivery.

The combination of match ID and sequence number uniquely
identifies each delivery.

This persistent history is important for reconnecting clients
and retrieving previous match events.

### Prediction

Stores a user's prediction for a particular match cycle,
innings and over.

A database uniqueness constraint prevents a user from
submitting multiple predictions for the same target over.

The actual result and awarded points are stored after
the prediction is settled.

### Chat

Stores fan messages and their associated users and matches.

### Push Subscription

Stores browser subscription information required for
sending wicket notifications.

### Innings Summary

Stores completed innings summaries and important highlights
so that they can be retrieved later.

## 5. Cricket Simulation and Data Consistency

The demo match generates a delivery approximately every
2.4 seconds.

The cricket engine processes the outcome and calculates
the updated state according to the simulation rules.

It handles:

- Runs and boundaries
- Wickets
- Wides and no-balls
- Free hits
- Legal delivery counts
- Over completion
- Innings transitions
- Target calculations

The match uses five-over innings and continuously starts
new match cycles.

### Delivery Processing

```mermaid
sequenceDiagram
    participant S as Simulator
    participant E as Cricket Engine
    participant D as PostgreSQL
    participant W as WebSocket Hub
    participant R as Redis
    participant C as Connected Clients

    S->>E: Generate delivery
    E->>D: Lock match and read current state
    E->>E: Calculate updated state
    E->>D: Save ball and match state
    E->>D: Settle predictions if required
    D-->>E: Transaction committed
    E->>W: Emit committed ball event
    W-->>C: Broadcast live update
    W->>R: Publish event to other instances
```

A database transaction is used to keep the delivery record
and updated match state consistent.

The match row is locked while the new sequence and state
are calculated.

I chose to broadcast events only after the transaction
commits successfully. This avoids showing users a delivery
that has not been permanently recorded.

## 6. WebSocket Communication and Reconnection

I used native WebSockets because the application needs
continuous server-to-client updates.

Each delivery has a monotonically increasing sequence number.

The frontend remembers the last received sequence and sends
it when reconnecting.

Example connection:

```text
ws://localhost:4000/ws?matchId=demo&since=100
```

If the match has progressed to sequence 105, the server
retrieves the missing deliveries from PostgreSQL.

```mermaid
sequenceDiagram
    participant C as Client
    participant W as WebSocket Server
    participant D as PostgreSQL

    C->>W: Connect with since=100
    W->>D: Retrieve missing deliveries
    D-->>W: Deliveries 101 to 105
    W-->>C: Ball 101
    W-->>C: Ball 102
    W-->>C: Ball 103
    W-->>C: Ball 104
    W-->>C: Ball 105
    W-->>C: Ready
    W-->>C: Continue live events
```

New events arriving during the replay process are buffered
until the historical deliveries have been sent.

The system also includes duplicate prevention, sequence-gap
detection, heartbeat monitoring and slow-client protection.

This was an important design decision because receiving
correct and ordered information matters just as much
as receiving it quickly.

## 7. Redis Multi-Instance Architecture

A single backend can broadcast events to its own connected
WebSocket clients.

However, when multiple backend instances are running,
each instance maintains a separate set of connections.

I introduced Redis Pub/Sub to solve this problem.

```mermaid
flowchart TD
    S[Automatic Match Simulator]
    A[Backend A]
    B[Backend B]
    R[(Redis Pub/Sub)]
    D[(Shared PostgreSQL)]
    C1[25 WebSocket Clients]
    C2[25 WebSocket Clients]

    S --> A
    A --> D
    B --> D
    A <-->|Publish and Subscribe| R
    B <-->|Publish and Subscribe| R
    A --> C1
    B --> C2
```

Every backend instance has a unique identifier.

When an instance generates an event, it broadcasts it
locally and publishes it to Redis.

Other subscribed instances receive the event and broadcast
it to their connected clients.

The originating instance ignores its own published event
to prevent duplicate broadcasting.

The event bus distributes ball, commentary, chat,
leaderboard and innings summary events.

### Simulator Ownership

During multi-instance testing, only one backend runs
the automatic match simulator.

The second backend uses:

```env
DISABLE_SIMULATOR=1
```

This prevents multiple automatic simulators from
independently advancing the same match.

Automatic leader election is not implemented in the
current version.

## 8. AI Processing Architecture

One challenge during development was balancing frequent
match updates with external AI provider limits.

The simulator generates deliveries every few seconds,
but AI responses may take longer.

I decided to keep AI processing separate from the
main scoring transaction.

```mermaid
flowchart TD
    A[New Delivery]
    B[Immediate Factual Commentary]
    C[Save and Broadcast Delivery]
    D[Asynchronous Commentary Queue]
    E{Matching Cached Commentary?}
    F[Reuse Validated Commentary]
    G[Batch AI Request]
    H{Provider Available?}
    I[Try Alternate Provider]
    J[Validate AI Selection]
    K[Update Stored Commentary]
    L[Broadcast Commentary Update]
    M[Retain Fallback Commentary]

    A --> B
    B --> C
    C --> D
    D --> E
    E -->|Yes| F
    E -->|No| G
    G --> H
    H -->|Yes| J
    H -->|No| I
    I -->|Success| J
    I -->|Failure| M
    F --> K
    J --> K
    K --> L
```

### Hybrid AI Providers

The application integrates Groq and Google Gemini.

The AI client supports provider failover, timeouts
and rate-limit cooldowns.

Commentary requests are processed in batches, and
validated AI-selected commentary can be cached and
reused for matching delivery contexts.

This reduces API consumption while keeping the
scoreboard independent of AI response times.

The AI selects from factually valid commentary options
rather than generating unrestricted text for every ball.

### Grounded Match Questions

For Ask the Match, AI is primarily used to identify
the user's question intent.

The backend then calculates the answer from stored
match statistics.

For example, if a user asks who the top scorer is,
the backend compares the available batting statistics
and returns the relevant result.

This approach reduces hallucinations compared with
asking an AI model to independently invent an answer.

Unsupported questions are handled separately rather
than returning fabricated match information.

### Chat Moderation

AI-assisted moderation helps distinguish normal
cricket-related discussion from inappropriate messages.

Redis-based rate limiting restricts each user to five
messages within ten seconds.

If safe moderation cannot be completed, a message
may be temporarily refused.

### Innings Summaries

When an innings finishes, recorded match statistics
are used to produce a summary and three key highlights.

A statistics-based fallback is available if AI
generation is unsuccessful.

## 9. Prediction Processing

Predictions are associated with a specific match cycle,
innings and over.

The backend validates the target over before accepting
a prediction.

Once the target over starts, new predictions for that
over are rejected.

When the over is completed, the actual run bucket
is calculated.

| Result | Points |
|---|---:|
| Correct prediction | 10 |
| Adjacent prediction | 3 |
| Incorrect non-adjacent prediction | 0 |

Prediction settlement is performed within the match
transaction when required.

The leaderboard is then updated and distributed to
connected users.

## 10. Authentication and Security

The application uses JWT-based authentication.

Passwords are hashed using bcrypt before being stored.

Protected endpoints validate the JWT and identify
the corresponding user.

The admin simulation endpoint also checks the
user's role before allowing access.

Other security measures include:

- Zod-based request validation
- Helmet HTTP security headers
- Authentication rate limiting
- Redis-based chat rate limiting
- AI-assisted chat moderation
- Database uniqueness constraints
- Environment-based credential management

Actual API keys, JWT secrets and database credentials
are not intended to be committed to the repository.

The `.env.example` file contains configuration
templates and local development defaults.

## 11. Offline Support and Notifications

### Offline PWA

The application uses a service worker to cache
the application shell.

The latest scorecard is stored locally.

When the internet connection is lost, the last-known
scorecard remains visible with an offline indicator.

Once connectivity returns, the frontend reconnects
and synchronizes with the current match.

### Wicket Notifications

Web Push subscriptions are stored in the database.

When a wicket occurs, the notification service sends
alerts to registered subscriptions using VAPID.

Notification delivery depends on browser support,
permissions and connectivity.

### Voice Input

The match assistant supports speech recognition
through the browser's Web Speech API.

The recognized text is passed to the same match
question interface used for typed questions.

## 12. Performance and Validation

I tested the distributed architecture locally using
two backend instances sharing PostgreSQL and Redis.

| Metric | Observed Result |
|---|---:|
| Backend instances | 2 |
| WebSocket clients | 50 |
| Expected deliveries | 250 |
| Successful deliveries | 250 |
| Maximum delivery latency | 393 ms |
| Maximum arrival spread | 166 ms |
| Duplicate deliveries | 0 |
| Missing sequences | 0 |

Cross-instance chat was also tested successfully.

All ten cricket engine unit tests passed, and the
TypeScript and Vite production build completed.

The public deployment has also been tested with
50 WebSocket clients. Ordered delivery and reconnect
replay worked in the latest test, but public delivery
latency exceeded the one-second target.

The local benchmark should not be interpreted as a
production latency guarantee.

## 13. Technical Decisions and Trade-offs

| Decision | Reason | Trade-off |
|---|---|---|
| Native WebSockets | Lightweight real-time communication and direct protocol control | Reconnection, replay and heartbeat logic must be implemented manually |
| PostgreSQL | Durable storage and transactional consistency | Frequent writes require careful database management |
| Prisma | Easier database access and migrations | Adds an ORM abstraction layer |
| Redis Pub/Sub | Simple cross-instance event distribution | Events are not durably retained by Pub/Sub |
| JSON match state | Flexible representation of cricket state | Some statistics are harder to query directly using SQL |
| Database row locking | Protects sequence and state consistency | Concurrent writes to the same match are serialized |
| Asynchronous AI | Prevents AI latency from blocking scoring | AI commentary may arrive after the delivery |
| AI commentary caching | Reduces repeated API requests | Commentary variety can be reduced |
| Grounded Q&A | Keeps answers based on recorded statistics | Supports a limited set of recognized question intents |
| Single automatic simulator | Avoids competing simulation processes | No automatic simulator failover |
| Simulated cricket feed | Provides an always-running demonstration | Does not represent real-world cricket matches |
| PWA caching | Allows users to view the last-known score offline | Offline information cannot remain live |

These decisions were made to balance reliability,
development time, available infrastructure and
external API limitations.

## 14. Deployment Architecture

The public application is hosted on Railway.

```mermaid
flowchart TD
    U[Public Users]
    A[Railway Application]
    P[(Railway PostgreSQL)]
    R[(Railway Redis)]
    G[Groq API]
    M[Google Gemini API]

    U <-->|HTTPS and WSS| A
    A --> P
    A --> R
    A --> G
    A --> M
```

The Express server serves the compiled React frontend,
REST API and WebSocket connections.

The production deployment uses one application instance.
The two-instance Redis architecture was verified in
the local development environment.

## 15. Current Limitations and Future Improvements

Although the core application is functional, there are
several areas I would like to improve:

- Reduce public deployment latency.
- Introduce automatic simulator leader election.
- Explore durable event streaming for distributed recovery.
- Improve AI commentary diversity and quota management.
- Expand supported match question types.
- Integrate real-world cricket data.
- Improve frontend bundle optimization.
- Perform larger and longer-duration load tests.
- Test more browsers and devices for PWA, voice and push support.

Redis Pub/Sub currently provides transient event
distribution. Missed ball events can be recovered
through persistent database replay when a client reconnects.

Fresh AI processing remains dependent on provider
availability and API quotas.

## 16. Final Thoughts

Building Krikbuzz Live helped me understand that a
real-time application is not simply about updating
the interface quickly.

It is also about maintaining correct data, recovering
from disconnections, handling multiple users and
making sure external services do not unnecessarily
interrupt the core experience.

The architecture reflects these priorities while
leaving room for further improvements.

---

**Project:** Krikbuzz Live

**Developer:** Amisha Kumari

**Live Application:**
https://krikbuzz-live-production-1e2108f0.up.railway.app

**GitHub Repository:**
https://github.com/AmishaK43/krikbuzz-live