import swaggerAutogen from "swagger-autogen";

const outputFile = "./tools/swagger-autogen.json";
const endpointsFiles = ["./index.js"];

const doc = {
  info: {
    title: "CSI Hub API",
    version: "1.0.0",
    description:
      "Server: Staging http://192.168.169.12:7047 dan Production https://s-bit2.muara.co.id/open. Klik Authorize → paste x-api-key (CSIOPEN_…).",
  },
  servers: [
    { url: "http://192.168.169.12:7047", description: "Staging" },
    { url: "https://s-bit2.muara.co.id/open", description: "Production" },
  ],
  components: {
    securitySchemes: {
      apiKey: {
        type: "apiKey",
        in: "header",
        name: "x-api-key",
        description: "Dari tab Integrasi → Generate. Scope full untuk REST/WSNav.",
      },
    },
  },
  security: [{ apiKey: [] }],
};

await swaggerAutogen({ openapi: "3.0.3" })(outputFile, endpointsFiles, doc);
