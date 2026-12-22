# HookRelay - Webhook Delivery Platform

A reliable webhook delivery and debugging platform built with Next.js, Express, PostgreSQL, Redis, and Docker.

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Sender    │────▶│  Ingest API │────▶│  PostgreSQL │────▶│    Redis    │
│  (Webhook)  │     │  (Express)  │     │  (Events)   │     │  (BullMQ)   │
└─────────────┘     └─────────────┘     └─────────────┘     └──────┬──────┘
                                                                     │
                              ┌─────────────────────────────────────┘
                              ▼
                     ┌─────────────────┐
                     │  Worker (BullMQ)│
                     │  - Retry logic  │
                     │  - SSRF protect │
                     │  - Signing      │
                     └────────┬────────┘
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
            ┌─────────────┐      ┌─────────────┐
            │ Destination │      │  PostgreSQL │
            │   (Your API)│      │  (Attempts) │
            └─────────────┘      └─────────────┘
```

## Features

- **Authentication**: JWT access tokens (15min) + rotating refresh tokens (7 days) in httpOnly cookies
- **Endpoints**: Create, edit, pause, delete with unique ingest URLs and encrypted secrets
- **Ingest**: Accept webhooks up to 256KB, HMAC verification, idempotency keys, rate limiting
- **Delivery**: Exponential backoff retries (10s, 1m, 5m, 30m, 2h + jitter), max 6 attempts
- **Monitoring**: Real-time dashboard with charts (volume, success rate, p50/p95 latency)
- **Security**: SSRF protection, signature verification, encrypted secrets, no redirect following
- **Replay**: Manual replay of failed events or bulk replay of dead events

## Quick Start

### Prerequisites

- Docker & Docker Compose
- Node.js 20+ (for local development)

### Development

```bash
# Clone and enter directory
cd HookRelay

# Start databases
docker-compose up -d

# Install dependencies
npm install

# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# Start all services
npm run dev
```

Access:
- Web: http://localhost:3000
- API: http://localhost:4000
- Ingest: http://localhost:4000/in/:slug

### Production

```bash
# Create .env file from example
cp .env.example .env
# Edit .env with production values

# Start with production compose
docker-compose -f docker-compose.prod.yml up -d
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://hookrelay:hookrelay@localhost:5432/hookrelay` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `JWT_ACCESS_SECRET` | Access token secret (min 32 chars) | Required |
| `JWT_REFRESH_SECRET` | Refresh token secret (min 32 chars) | Required |
| `ENCRYPTION_KEY` | Encryption key for secrets (32 chars) | Required |
| `CORS_ORIGIN` | Frontend origin | `http://localhost:3000` |
| `NODE_ENV` | Environment | `development` |

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout
- `GET /api/auth/me` - Get current user

### Endpoints
- `GET /api/endpoints` - List endpoints
- `POST /api/endpoints` - Create endpoint
- `GET /api/endpoints/:id` - Get endpoint
- `PATCH /api/endpoints/:id` - Update endpoint
- `DELETE /api/endpoints/:id` - Delete endpoint
- `GET /api/endpoints/:id/secret` - Get signing secret
- `POST /api/endpoints/:id/rotate-secret` - Rotate secret

### Events
- `GET /api/events` - List events (with filters)
- `GET /api/events/:id` - Get event details
- `POST /api/events/:id/replay` - Replay event

### Stats
- `GET /api/stats` - Dashboard statistics
- `GET /api/stats/charts` - Chart data (7 days default)

### Ingest
- `POST /in/:slug` - Receive webhook (public, no auth)

## Webhook Format

### Sending Events

```bash
curl -X POST http://localhost:4000/in/your-slug \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: unique-key" \
  -d '{"event": "payment.succeeded", "data": {...}}'
```

### With HMAC Signature

```bash
# Generate signature
timestamp=$(date +%s)
body='{"event":"test"}'
signature=$(echo -n "${timestamp}.${body}" | openssl dgst -sha256 -hmac "your-secret" | cut -d' ' -f2)

curl -X POST http://localhost:4000/in/your-slug \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Signature: ${signature}" \
  -H "X-Webhook-Timestamp: ${timestamp}" \
  -d "${body}"
```

### Delivery Payload

Your destination receives:

```json
{
  "eventId": "clxxx...",
  "attempt": 1,
  "timestamp": 1234567890,
  "payload": { ...original body... }
}
```

Headers:
- `X-HookRelay-Event-ID`: Stable event ID
- `X-HookRelay-Attempt`: Attempt number
- `X-HookRelay-Timestamp`: Unix timestamp
- `X-HookRelay-Signature`: HMAC SHA-256 (if enabled)

## Retry Schedule

| Attempt | Delay (base) | With jitter (±10%) |
|---------|-------------|-------------------|
| 1       | 10 seconds  | 9-11 seconds      |
| 2       | 1 minute    | 54-66 seconds     |
| 3       | 5 minutes   | 4.5-5.5 minutes   |
| 4       | 30 minutes  | 27-33 minutes     |
| 5       | 2 hours     | 1.8-2.2 hours     |
| 6       | —           | Marked DEAD       |

## SSRF Protection

Destinations resolving to these are blocked:
- Private IPs (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16)
- Loopback (127.0.0.0/8, ::1)
- Link-local (169.254.0.0/16, fe80::/10)
- Cloud metadata (169.254.169.254, fd00:ec2::254)

DNS is re-resolved at send time. No redirects followed.

## Development Commands

```bash
# Run tests
npm run test

# Lint
npm run lint

# Type check
npx tsc --noEmit

# Database studio
npm run db:studio

# Seed database
npm run db:seed
```

## Project Structure

```
HookRelay/
├── apps/
│   ├── api/          # Express REST API + Ingest
│   ├── web/          # Next.js frontend
│   └── worker/       # BullMQ delivery worker
├── packages/
│   ├── db/           # Prisma schema + repositories
│   └── shared/       # Shared types (Zod schemas)
├── nginx/            # Reverse proxy config
├── docker-compose.yml
└── docker-compose.prod.yml
```

## License

MIT