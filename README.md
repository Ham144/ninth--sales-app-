# MIDCSI System Hub

Shared ERP integration platform for Microsoft Dynamics NAV: one multi-tenant backend that internal applications and external vendor companies integrate against, instead of every app talking to NAV directly.

The API surface is documented in the generated OpenAPI spec (`backend-midsci/tools/swagger-autogen.json`, served at `/api/docs`, `/api/openapi.json`, and `/api/postman.json`): **98 paths, 101 operations** across auth, sales orders, NAV SOAP operations, master-data sync, organizations, and third-party integration keys.

## What it does

- **Dynamics NAV over SOAP/NTLM** (`httpntlm` + hand-built SOAP XML): two NAV web-service surfaces (`wsnav-je`, `wsnav-beztro`) exposing shipment, ship-by-type, post-invoice, cash receipt, inventory, shipment lines, and undo-shipment operations as REST.
- **Sales orders**: create/read/update flows plus live NAV sales-order status on demand, temporary/draft orders, and requestor tracking.
- **Nightly master-data sync** (`node-cron`): customers, products, and overdue receivables synced from NAV into MongoDB on schedule, so downstream apps read fast local data instead of hammering the ERP.
- **Multi-tenant organizations**: org CRUD, super-tenant administration, per-org configuration (SOAP credentials, SMTP), and request-org resolution.
- **Identity for every consumer app**: JWT access/refresh tokens, LDAP/Active Directory login, TOTP two-factor (speakeasy), WhatsApp OTP, session revocation, and admin user management including account takeover for support.
- **Third-party integration keys**: scoped X-API-key issuance, expiry, and revocation for external vendors (`/api/asThirdParty/integration`), plus a public product catalog endpoint behind its own key.
- **Source-of-truth APIs** (`/api/v1/sot/*`, API-key authenticated): user and organization data other internal apps consume.
- **NexusCore tool surface**: `POST /api/v1/apps/midcsi/tools/:name` exposes MIDCSI operations as HTTP tools for the NexusCore agent layer. Chat, LLM, and RAG live in NexusCore; MIDCSI stays the system of record.
- **Developer console** (`frontend-midcsi/`, React 19 + Vite + Zustand): API-key management and SOAP operations UI, served by the same backend process in production.

## API map (from the OpenAPI spec)

| Area | Paths | Contents |
|---|---|---|
| `/api/auth` | 23 | Login, refresh, logout, 2FA TOTP, WhatsApp OTP, user admin, session revoke |
| `/api/v1/salesOrder` | 11 | Sales order CRUD, NAV status, temporary orders |
| `/api/v1/sot` | 9 | Source-of-truth user/organization APIs (API key) |
| `/api/v1/wsnav-je`, `/api/v1/wsnav-beztro` | 16 | NAV SOAP operations: ship, invoice, cash receipt, inventory, undo |
| `/api/org` | 6 | Organization CRUD, super-tenant views, disable/delete |
| `/api/v1/product` | 5 | Product catalog from synced NAV data |
| `/api/v1/overdue`, `/api/v1/public` | 8 | Overdue receivables, public catalog |
| `/api/v1/customer`, `/api/asThirdParty/integration` | 6 | Customers, third-party integration keys |
| `/api/config`, `/api/v1/apps` | 6 | SOAP/SMTP config, NexusCore tool endpoints |
| `/api/file`, `/api/bulk`, `/api/v1/location`, `/api/v1/inventory`, `/api/v1/dimension` | 5 | Upload, bulk init, locations, inventory, dimensions |
| `/api/docs`, `/api/openapi.json`, `/api/postman.json` | 3 | Swagger UI, OpenAPI spec, Postman collection |

## Architecture

```mermaid
flowchart LR
  Apps[Internal apps + external vendors] -->|REST + X-API-key / JWT| API[MIDCSI backend<br/>Node.js + Express]
  Console[Developer console<br/>React 19 + Vite] --> API
  Nexus[NexusCore agent] -->|POST /api/v1/apps/midcsi/tools| API
  API --> Mongo[(MongoDB<br/>synced master data)]
  API --> Redis[(Redis)]
  API -->|SOAP / NTLM| NAV[Microsoft Dynamics NAV]
  API --> LDAP[LDAP / Active Directory]
  Cron[node-cron nightly sync] --> API
```

## Stack

Node.js, Express 4, MongoDB (Mongoose, 14 models), Redis (ioredis), SOAP/NTLM (`httpntlm`, `xml2js`), JWT, LDAP (`ldapjs-client`), TOTP (`speakeasy`), WhatsApp OTP, Nodemailer, node-cron, React 19 + Vite + Tailwind 4 + Zustand, swagger-autogen. Tests run on the Node test runner (`npm test`, 14 test files).

## Run

```bash
# Backend (regenerates the OpenAPI spec, then starts with nodemon)
cd backend-midsci
cp .env.example .env   # fill in values, see below
npm install
npm run dev

# Developer console (dev)
cd frontend-midcsi
npm install
npm run dev

# Production: build the console, the backend serves API + static on one PORT
cd backend-midsci && npm run build:hub && npm start
```

Environment variables (names only): `MONGO_URI`, `PORT`, `NODE_ENV`, `JWT_SECRET`, `JWT_SECRET_REFRESH`, `ENCRYPTION_KEY`, `BASE_URL`, `AI_SERVICE_KEY`, `LDAP_USERNAME`, `LDAP_PASSWORD`, `WA_OTP_API_KEY_N`, `BYPASS_TURNSTILE_KEY`, `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_SECURE`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_SERVICE`. Per-organization SOAP credentials are managed through `/api/config`, not env.

## Layout

| Path | Contents |
|---|---|
| `backend-midsci/routes/` | 19 route modules (auth, salesOrder, wsnav, org, product, customer, overdue, integration, config, public catalog, ...) |
| `backend-midsci/models/` | 14 Mongoose models (User, Organization, IntegrationKey, SalesOrder, Customer, Product, OverDue, Location, ...) |
| `backend-midsci/utils/` | NAV SOAP client/XML, cron sync jobs, Redis, JWT, email, WhatsApp, route/soap catalogs |
| `backend-midsci/tools/` | NexusCore HTTP tool executors + OpenAPI generation (`genSwagger.js`, `swagger-autogen.json`) |
| `backend-midsci/middlewares/` | JWT auth, API-key auth, authorization, super-tenant, IT-only, upload |
| `frontend-midcsi/` | Developer console (React 19 + Vite) |
| `infra/qdrant/` | Qdrant compose for the NexusCore knowledge layer |
