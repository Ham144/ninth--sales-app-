# CSI System Hub (MIDCSI)

MIDCSI Hub: SOAP/NAV, REST key, sales order. Bukan chatbot. Copilot staf ada di NexusCore; Hub hanya tool HTTP.

## Alur

```mermaid
flowchart LR
  UI[NexusCore UI] --> Core[NexusCore :8000]
  Core --> LLM[LLM]
  Core --> Qdrant[(Qdrant)]
  Core -->|POST /api/v1/apps/midcsi/tools| Hub[MIDCSI :7047]
  Hub --> Mongo[(Mongo)]
  Hub --> NAV[NAV SOAP]
  Core -->|POST /api/apps/petty-cash/tools| PC[petty-cash Nest]
```

| Proses | Isi |
|---|---|
| `frontend-midcsi/` | Konsol developer: key, SOAP |
| `backend-midsci/` | Auth Hub, CRUD, SOAP, REST, HTTP tool (`tools/`) |
| `backend-nexuscore/` | Chat staf, login LDAP, sesi, Knowledge |
| `frontend-nexuscore/` | UI chat staf |

## Jalanin

```bash
# Hub SOAP/REST
cd backend-midsci && npm run dev
# Chat staf
cd backend-nexuscore && .venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
