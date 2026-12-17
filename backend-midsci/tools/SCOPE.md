# MIDCSI HTTP tools

Bukan pintu chat. Center-nya NexusCore. Chat, LLM, sesi staf, katalog aplikasi, Daftar Ruang, dan Knowledge RAG ada di NexusCore.

Isi folder: executor yang NexusCore panggil lewat `POST /api/v1/apps/midcsi/tools/:name`. SOAP, `CSIOPEN_`, dan sales order tetap route MIDCSI. Katalog aplikasi (`recommend_apps`), Knowledge, indeks, embedding, dan `search_knowledge` milik NexusCore.

Jangan pasang `/api/v1/agent`. Jangan loop model di proses ini. Jangan indeks Qdrant dari MIDCSI. Jangan pasang `/api/v1/hub` atau katalog aplikasi staf. Jangan salin UI chat NexusCore ke `frontend-midcsi`.
