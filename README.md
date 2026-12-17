# MIDCSI

SOAP/NAV, REST key, sales order. Bukan chatbot. Agentic GTM, katalog aplikasi, dan Knowledge ada di NexusCore; MIDCSI hanya tool HTTP.

## Alur

```mermaid
flowchart LR
  UI[NexusCore UI] --> Core[NexusCore :8000]
  Core --> LLM[LLM]
  Core --> Qdrant[(Qdrant)]
  Core -->|POST /api/v1/apps/midcsi/tools| Midcsi[MIDCSI :7047]
  Midcsi --> Mongo[(Mongo)]
  Midcsi --> NAV[NAV SOAP]
  Core -->|POST /api/apps/petty-cash/tools| PC[petty-cash Nest]
```

| Proses | Isi |
|---|---|
| `frontend-midcsi/` | Konsol developer: key, SOAP |
| `backend-midsci/` | Auth konsol MIDCSI, CRUD, SOAP, REST, HTTP tool (`tools/`) |
| `backend-nexuscore/` | Chat staf, login LDAP, sesi, katalog aplikasi, Knowledge |
| `frontend-nexuscore/` | UI chat staf |

## Jalanin

```bash
# MIDCSI SOAP/REST
cd backend-midsci && npm run dev
# Chat staf
cd backend-nexuscore && .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
