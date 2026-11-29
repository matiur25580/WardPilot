# WardPilot

**Hospital Operations & Capacity Intelligence Platform**

WardPilot is a multi-tenant hospital operations platform for coordinating facility resources, bed capacity, patient-flow handoffs, workforce shifts and critical non-clinical inventory. It combines a React + TypeScript web application with an Express + TypeScript API and MongoDB persistence.

> One governed operational workspace for hospital teams—without pretending to be a clinical EHR.

## Project status

**Milestones 1–7 are merged into `main`.** Pull requests #1–#5 delivered the foundation through audit governance. A separate bed-status atomicity hardening PR (#6) is open and is not part of `main` until merged.

| Milestone | Status | Implemented scope |
| --- | --- | --- |
| 1. Foundation | Merged | MERN TypeScript monorepo, environment validation, API health/readiness, Dockerfiles/Compose, tests and GitHub Actions CI |
| 2. Identity & tenancy | Implemented on `main` | Registration/login, bcrypt password hashing, access/refresh token lifecycle, tenant-bound membership and role-based access |
| 3. Hospital & resource registry | Merged — PR #1 | Tenant-scoped facilities, departments, buildings, wards and beds; validated bed status transitions |
| 4. Patient-flow operations | Merged — PR #2 | Operational admissions, bed transfers, discharge handoffs and append-only patient-flow events |
| 5. Workforce & inventory | Merged — PR #3 | Shift scheduling with overlap prevention, critical-supply catalogue and transaction-backed stock movement ledger |
| 6. Operational intelligence | Merged — PR #4 | Tenant-scoped capacity, patient-flow, workforce and inventory aggregates with deterministic operational signals |
| 7. Audit & governance | Merged — PR #5 | Role-restricted, tenant-scoped operational audit history with privacy allow-listing |

A merged milestone indicates repository implementation, not a clinical certification, independent security audit or production-readiness approval. The open PR #6 is a separate hardening change; this README documents the current `main` branch.

## Who WardPilot is for

- **Hospital operations leaders** reviewing facility capacity and operational bottlenecks.
- **Facility and resource administrators** maintaining buildings, wards, beds and bed-state workflows.
- **Patient-flow coordinators** recording operational admission, transfer and discharge handoffs.
- **Workforce managers** scheduling shifts and preventing overlapping assignments.
- **Inventory coordinators** tracking non-clinical supply balances, stock movements and reorder thresholds.
- **Organization administrators** managing tenant membership and role-based access.

## Core capabilities on `main`

### Enterprise identity and tenant access

- Organization creation alongside user registration and an initial owner membership.
- bcryptjs password hashing (12 rounds); password hashes are excluded from default model selection.
- Short-lived signed access JWTs and rotating refresh credentials stored as SHA-256 hashes.
- Refresh credentials delivered through an HttpOnly, same-site cookie; access tokens remain in browser memory.
- Access tokens are bound to their refresh-session record, allowing session rotation/revocation to invalidate associated access.
- Active organization membership and role are resolved server-side; clients cannot choose their tenant by submitting an organization ID.
- Roles: `owner`, `admin`, `manager`, `staff` and `viewer`.

### Hospital and resource registry

- Tenant-scoped facilities, departments, buildings, wards and bed inventory.
- Facility codes unique within an organization; department/building/ward codes unique within a facility; bed labels unique within a ward.
- Ward creation validates its building and optional department against the same facility and tenant.
- Bed states: `available`, `reserved`, `occupied`, `cleaning` and `maintenance`.
- State transitions are validated to enforce safe operational handoffs, including cleaning after occupancy and preventing assignment while under maintenance.

### Patient-flow operations

- Operational admissions with tenant-scoped patient identifiers and minimal identity fields.
- Bed allocation, transfer and discharge workflows use MongoDB transactions.
- Transfers reserve an available destination bed and move the prior bed to cleaning within the transaction.
- Discharge releases the occupied bed to cleaning and records the operational event.
- Admission event history is tenant-scoped and records actor, event type, timestamp and relevant bed handoff context.
- A partial unique index prevents more than one active admission for the same patient within an organization.

**Clinical boundary:** this is an operational prototype, not an EHR or clinical workflow engine. It does not provide diagnosis, medication, treatment plans, clinical notes, orders, clinical decision support, consent management, patient portals, billing or national health-system integrations. Do not use it as a substitute for clinical systems or professional judgment.

### Workforce scheduling

- Facility-level day, evening, night and on-call shifts.
- Assigned staff must be active, non-viewer organization members; optional departments must belong to the selected facility.
- Shift windows must be positive and no longer than 16 hours.
- Overlapping scheduled/confirmed shifts for the same staff member are rejected.
- A tenant/member schedule lock serializes concurrent scheduling writes within a MongoDB transaction.
- Controlled lifecycle: scheduled → confirmed/cancelled; confirmed → completed/cancelled.
- Shift changes append actor-attributed events to shift history.

### Critical-supply inventory

- Facility-scoped items with item code, category, unit, on-hand balance, reorder point and par level.
- Opening balance starts at zero; all stock changes use the movement ledger.
- Receive, consume and adjustment movements validate quantity direction and prevent negative stock.
- Stock balance updates and movement inserts occur in one MongoDB transaction.
- Tenant-scoped idempotency keys prevent duplicate processing; reusing a key with a different payload returns a conflict.
- Low-stock views identify items at or below their configured reorder point.

This is a non-clinical inventory ledger. It is not a pharmacy dispensing or medication administration system. Batch/lot and expiry tracking, supplier integration, purchase requisitions and controlled-substance workflows are not implemented.

### Operational intelligence

- `GET /api/v1/intelligence/overview` returns tenant-scoped aggregate summaries.
- Capacity: bed counts by operational status, occupancy and availability rates.
- Patient flow: active admissions, admissions/discharges in a selected reporting window and average stay for discharges in that window.
- Workforce: shift lifecycle counts and unique staff with overlapping shifts in the reporting window.
- Inventory: active items, low-stock items and zero-stock items.
- Deterministic threshold signals for occupancy at or above 90%, stock alerts, beds in maintenance and empty capacity scopes.

These are descriptive aggregates, not predictions, diagnoses, staffing recommendations or automated operational actions. Occupancy is a point-in-time snapshot; workforce counts represent shift records, not actual attendance or credentialed staffing adequacy.

### Audit and governance

- `GET /api/v1/audit/events` is restricted to owner, admin and manager memberships.
- Supports pagination and filters for action, entity type, facility and time window.
- Tenant scope is derived from the authenticated membership.
- Event coverage includes resource creation/bed status, patient-flow, workforce shifts and inventory movements.
- Patient names, medical record numbers, phone numbers, admission reasons, diagnoses and free-text clinical notes are excluded from audit metadata.
- Application-level update/delete operations are rejected for audit events.

The audit trail is application-level append-only, not a cryptographic tamper-proof ledger. Some resource and inventory creation audit writes occur after the underlying mutation; transaction-backed patient-flow, shift and stock-movement audit writes share their workflow transaction.

## Illustrative dashboard gallery

The original SVG concepts below communicate possible workflows and information hierarchy. **They are documentation mockups, not screenshots of a deployed dashboard.** All names, counts, status values and timestamps are synthetic examples. They do not show real patient information. The gallery does not imply that every depicted chart or screen exists in the current UI.

### 1. Hospital operations overview

<p><img src="docs/readme-dashboard/01-hospital-operations-overview.svg" alt="Illustrative WardPilot hospital operations overview with synthetic aggregate metrics" width="100%"/></p>

### 2. Facility and resource directory

<p><img src="docs/readme-dashboard/02-facility-resource-directory.svg" alt="Illustrative facility, department, building and ward directory" width="100%"/></p>

### 3. Bed capacity and status

<p><img src="docs/readme-dashboard/03-bed-capacity-and-status.svg" alt="Illustrative bed capacity and validated operational status view" width="100%"/></p>

### 4. Patient-flow coordination

<p><img src="docs/readme-dashboard/04-patient-flow-coordination.svg" alt="Illustrative operational patient-flow coordination view" width="100%"/></p>

### 5. Admission and transfer workflow

<p><img src="docs/readme-dashboard/05-admission-and-transfer-workflow.svg" alt="Illustrative admission, bed allocation, transfer and discharge workflow" width="100%"/></p>

### 6. Workforce shift scheduling

<p><img src="docs/readme-dashboard/06-workforce-shift-scheduling.svg" alt="Illustrative workforce shift scheduling and coverage view" width="100%"/></p>

### 7. Critical-supply inventory

<p><img src="docs/readme-dashboard/07-critical-supply-inventory.svg" alt="Illustrative non-clinical critical supply inventory dashboard" width="100%"/></p>

### 8. Inventory movement ledger

<p><img src="docs/readme-dashboard/08-inventory-movement-ledger.svg" alt="Illustrative idempotent inventory movement ledger" width="100%"/></p>

### 9. Capacity and operational intelligence

<p><img src="docs/readme-dashboard/09-capacity-and-operational-intelligence.svg" alt="Illustrative aggregate capacity and deterministic operational signals" width="100%"/></p>

### 10. Audit and governance

<p><img src="docs/readme-dashboard/10-audit-and-governance.svg" alt="Illustrative role-restricted operational audit history" width="100%"/></p>

### 11. Tenant access and security

<p><img src="docs/readme-dashboard/11-tenant-access-and-security.svg" alt="Illustrative tenant-scoped membership and access control view" width="100%"/></p>

### 12. Platform governance and roadmap

<p><img src="docs/readme-dashboard/12-platform-governance-and-roadmap.svg" alt="Illustrative WardPilot platform governance and clinical scope boundaries" width="100%"/></p>

## Architecture

WardPilot is a modular monorepo with a React web client and an Express API. Domain logic is separated into authentication, resource, patient-flow, workforce/inventory operations, intelligence and audit modules.

```text
WardPilot/
├── apps/
│   ├── api/
│   │   └── src/
│   │       ├── auth/              # Authentication and role middleware
│   │       ├── config/            # Validated environment and MongoDB
│   │       ├── middleware/        # Origin checks and API errors
│   │       ├── models/            # Tenant-scoped Mongoose models
│   │       ├── routes/            # Resource, patient-flow, operations, intelligence, audit
│   │       └── services/          # Domain rules and transactional workflows
│   └── web/src/                   # React workspace and operational panels
├── docs/                          # Domain, security and governance documentation
├── .github/workflows/             # GitHub Actions CI
├── Dockerfile.api
├── Dockerfile.web
├── docker-compose.yml
└── package.json                   # npm workspaces and shared scripts
```

**Request flow:** React client → versioned REST API (`/api/v1`) → origin/authentication/role checks and Zod validation → domain services → MongoDB.

Tenant-owned queries derive organization scope from verified membership context. Never trust an organization ID or role supplied by a client.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 18, TypeScript, Vite |
| Backend | Node.js 20+, Express 4, TypeScript |
| Database | MongoDB 7, Mongoose 8 |
| Validation | Zod |
| Authentication | bcryptjs, JWT, HttpOnly refresh cookie |
| API security | Helmet, CORS allow-list, rate limiting, request-size limits, trusted-origin checks |
| Testing | Vitest, Supertest, Testing Library |
| Tooling | npm workspaces, ESLint, Prettier |
| Containers | Docker, Docker Compose |
| CI | GitHub Actions, MongoDB replica-set test service |

## Getting started

### Prerequisites

- Node.js 20.11 or newer
- npm 10.2 or newer
- MongoDB 7+
- Docker Engine and Docker Compose plugin (optional)

### 1. Clone and install

```bash
git clone https://github.com/matiur25580/WardPilot.git
cd WardPilot
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Replace both JWT secret placeholders with different, randomly generated values of at least 32 characters. Never commit real secrets. Production startup rejects the development secret defaults.

### 3. Start the services

For a standard local run, start MongoDB and run:

```bash
npm run dev
```

- Web: `http://localhost:5173`
- API liveness: `http://localhost:4000/health`
- API readiness: `http://localhost:4000/api/v1/health`

The API connects to MongoDB before listening; readiness returns HTTP 503 when MongoDB is disconnected.

### MongoDB transaction requirement

Admission, transfer, discharge, shift scheduling and inventory movement workflows use MongoDB transactions and require a replica-set-capable MongoDB deployment. The committed `docker-compose.yml` provides a simple MongoDB container and does **not** initialize a replica set; configure a replica set for local testing of transaction-backed flows. The GitHub Actions workflow explicitly starts and initializes a MongoDB replica set for integration tests.

### Docker Compose

```bash
docker compose up --build
```

Stop with `docker compose down`. Running `docker compose down -v` permanently removes the local MongoDB volume and its data.

## Environment variables

The committed `.env.example` is the source of truth:

| Variable | Purpose | Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode | `development` |
| `API_PORT` | API listening port | `4000` |
| `API_HOST` | API bind address | `0.0.0.0` |
| `API_BASE_PATH` | Versioned API prefix | `/api/v1` |
| `CLIENT_ORIGIN` | Exact allowed browser origin | `http://localhost:5173` |
| `LOG_LEVEL` | Log verbosity | `info` |
| `MONGODB_URI` | MongoDB connection string | Local WardPilot database |
| `JWT_ACCESS_SECRET` | Access-token signing secret | Development placeholder only |
| `JWT_REFRESH_SECRET` | Separate refresh-token signing secret | Development placeholder only |
| `JWT_ACCESS_TTL` | Access-token lifetime | `15m` |
| `JWT_REFRESH_TTL` | Refresh-session lifetime | `7d` |
| `VITE_API_BASE_URL` | Browser-visible API base URL | `http://localhost:4000/api/v1` |

Only `VITE_` variables are exposed to browser code. Never put secrets in Vite variables.

## API surface

All domain endpoints are mounted beneath `/api/v1`.

| Base path | Purpose | Reference |
| --- | --- | --- |
| `/auth` | Registration, login, refresh, logout and current identity | [Auth routes](apps/api/src/auth/auth.routes.ts) |
| `/organizations` | Current organization and membership directory | [Organization routes](apps/api/src/routes/organization.routes.ts) |
| `/resources` | Facilities, departments, buildings, wards and beds | [Resource routes](apps/api/src/routes/resource.routes.ts) |
| `/patient-flow` | Admissions, transfers, discharges and event history | [Patient-flow routes](apps/api/src/routes/patient-flow.routes.ts) |
| `/operations` | Workforce shifts, inventory and movement history | [Workforce & inventory](docs/workforce-and-inventory.md) |
| `/intelligence` | Aggregate capacity and operational signals | [Operational intelligence](docs/operational-intelligence.md) |
| `/audit` | Role-restricted operational audit events | [Audit governance](docs/audit-governance.md) |

Consult the domain documentation and route schemas for exact methods, validation, permissions and response behavior.

## Security, privacy and production boundaries

Implemented controls include:

- Password hashing, short-lived access tokens and rotating hashed refresh sessions.
- HttpOnly refresh cookies and browser-origin checks for authentication mutations.
- Active membership and role resolution on protected requests.
- Tenant-scoped queries for organization-owned resources and operational aggregates.
- Zod validation, Helmet, CORS allow-list, rate limits and request-size limits.
- Transaction-backed patient-flow, shift and stock movement workflows.
- Audit metadata allow-listing that excludes patient-identifiable and clinical free text.

Before real deployment, the project still needs independent security and privacy review, TLS/deployment hardening, CSRF protections appropriate to the final domain topology, email verification, password reset, MFA, session/device administration, distributed rate-limit storage, backup/restore and incident-response runbooks, and regulatory/domain-expert assessment. Registration currently uses compensating cleanup rather than a multi-document transaction. The audit history is not cryptographically tamper-proof. These are material limitations, not claims of completed production readiness.

## Testing and quality checks

Run from the repository root:

```bash
npm run lint
npm run typecheck
npm run test
npm run build
npm run check
```

- API tests use Vitest and Supertest.
- Web tests use Vitest and Testing Library.
- The CI workflow starts MongoDB 7 as a replica set, installs dependencies, then runs lint, type-check, tests and builds.
- Transaction-backed integration tests are enabled in CI using `WARDPILOT_INTEGRATION_TESTS=true`.

A defined CI workflow is not proof that a particular commit has passed. Check the GitHub Actions run attached to the commit you intend to evaluate.

## Roadmap

Future work includes deeper operational hardening, improved organization administration and deployment/observability runbooks. Clinical EHR functionality, diagnosis, medication, orders and treatment recommendations are explicitly outside the current product scope. See the domain documents for detailed constraints and follow-up test requirements.

## Engineering documentation

- [Workforce scheduling and critical inventory](docs/workforce-and-inventory.md)
- [Operational intelligence and metric definitions](docs/operational-intelligence.md)
- [Audit trail, privacy boundaries and governance](docs/audit-governance.md)
- [CI workflow](.github/workflows/ci.yml)
- [Environment example](.env.example)

## Contributing

Use a focused branch, keep changes within the relevant domain, add tests for expected and failure paths (especially tenant and authorization boundaries), update documentation and environment examples, and never commit secrets or personal data. Keep clinical functionality out of scope unless the product boundary and domain safety requirements are explicitly reviewed.

## License

No open-source license is currently declared. All rights reserved unless and until a license is explicitly selected.
