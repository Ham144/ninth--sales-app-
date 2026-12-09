# MIDCSI HTTP tools

Bukan pintu chat. Chat, LLM, dan sesi staf ada di NexusCore.

Isi folder: executor yang NexusCore panggil lewat `POST /api/v1/apps/midcsi/tools/:name`. SOAP, `CSIOPEN_`, dan sales order tetap route Hub biasa.

Jangan pasang `/api/v1/agent`. Jangan loop model di proses ini.
