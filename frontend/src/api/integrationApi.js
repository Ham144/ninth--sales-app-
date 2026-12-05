import { http } from "./http";

export const IntegrationAPI = {
  list: () => http("/api/asThirdParty/integration"),
  catalog: () => http("/api/asThirdParty/integration/catalog"),
  delete: (id) => http(`/api/asThirdParty/integration/${id}`, { method: "DELETE" }),
  generate: (formData) =>
    http("/api/asThirdParty/integration", { method: "POST", body: formData }),
  update: (id, body) =>
    http(`/api/asThirdParty/integration/${id}`, { method: "PATCH", body }),
};
