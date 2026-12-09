#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import net from "node:net";
import process from "node:process";
import { existsSync } from "node:fs";
import "dotenv/config";
import mongoose from "mongoose";
import Redis from "ioredis";

let fail = 0;
let warn = 0;

function clip(text) {
  return String(text || "")
    .replace(/sk-[^\s]+/g, "sk-***")
    .replace(/Bearer\s+[^\s]+/gi, "Bearer ***")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

function ok(name, extra = "") {
  console.log(`  ✅ ${name}${extra ? `  ${clip(extra)}` : ""}`);
}

function bad(name, extra = "") {
  fail += 1;
  console.log(`  ❌ ${name}${extra ? `  ${clip(extra)}` : ""}`);
}

function warnLine(name) {
  warn += 1;
  console.log(`  ⚠️  ${name}  (opsional / mesin lain)`);
}

function pm2Apps() {
  try {
    const raw = execFileSync("pm2", ["jlist"], {
      encoding: "utf8",
      env: process.env,
    });
    return JSON.parse(raw || "[]");
  } catch (error) {
    return { error: error.message };
  }
}

function pm2Status(name, apps) {
  if (apps?.error) return { ok: false, extra: apps.error };
  const row = (apps || []).find((item) => item.name === name);
  if (!row) {
    const names = (apps || []).map((item) => item.name).join(",") || "kosong";
    return { ok: false, extra: `tidak ada (pm2: ${names})` };
  }
  const status = row.pm2_env?.status || row.status || "?";
  return { ok: status === "online", extra: status };
}

async function tcp(host, port, ms = 4000) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port: Number(port), timeout: ms });
    socket.once("connect", () => {
      socket.end();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function httpGet(url, ms = 8000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms) });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

const port = String(process.env.PORT || "7047").trim() || "7047";
const petty = String(process.env.PETTY_CASH_BASE_URL || "").trim();
const adHost = String(process.env.AD_HOST || "").trim();
const adPort = String(process.env.AD_PORT || "389").replace(/[^\d].*/, "") || "389";

const apps = pm2Apps();
{
  const backend = pm2Status("backend", apps);
  if (backend.ok) ok("pm2 backend", backend.extra);
  else bad("pm2 backend", backend.extra);
}
{
  const aiUrl = String(process.env.AI_SERVICE_URL || "").trim();
  const localAi = !aiUrl || /127\.0\.0\.1|localhost/.test(aiUrl);
  const ai = pm2Status("ai-service", apps);
  if (localAi) {
    if (ai.ok) ok("pm2 ai-service", ai.extra);
    else warnLine("pm2 ai-service (NexusCore boleh di host lain)");
  } else if (ai.ok) {
    ok("pm2 ai-service", ai.extra);
  } else {
    warnLine("pm2 ai-service di mesin ini (AI_SERVICE_URL remote)");
  }
}

try {
  const hub = await httpGet(`http://127.0.0.1:${port}/`, 5000);
  if (hub.ok) ok(`hub :${port}`, String(hub.status));
  else bad(`hub :${port}`, String(hub.status));
} catch (error) {
  bad(`hub :${port}`, error.message);
}

if (
  existsSync("/home/ham/ai-service/.venv/bin/python") ||
  existsSync("/home/ham/nexuscore/backend-nexuscore/.venv/bin/python")
) {
  ok("python venv");
} else {
  warnLine("python venv (NexusCore di host lain)");
}

try {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.db.admin().command({ ping: 1 });
  ok("mongo ping", mongoose.connection.host || "ok");
  await mongoose.disconnect();
} catch (error) {
  bad("mongo ping", error.message);
}

try {
  const redis = new Redis({
    host: "127.0.0.1",
    port: 6379,
    connectTimeout: 4000,
    maxRetriesPerRequest: 1,
  });
  const pong = await redis.ping();
  if (pong === "PONG") ok("redis :6379", pong);
  else bad("redis :6379", String(pong));
  redis.disconnect();
} catch (error) {
  bad("redis :6379", error.message);
}

try {
  const qUrl = String(process.env.QDRANT_URL || "http://127.0.0.1:6333").replace(/\/$/, "");
  const q = await httpGet(`${qUrl}/readyz`, 5000);
  if (q.ok) ok("qdrant", q.text);
  else warnLine(`qdrant ${qUrl}`);
} catch (error) {
  warnLine(`qdrant ${error.message}`);
}

{
  const key = String(process.env.AI_SERVICE_KEY || "").trim();
  if (!key || key === "change-me") bad("AI_SERVICE_KEY terisi", "kosong atau placeholder");
  else ok("AI_SERVICE_KEY terisi", `len=${key.length}`);
}

{
  const aiUrl = String(process.env.AI_SERVICE_URL || "").trim();
  const aiBase = (aiUrl || "http://127.0.0.1:7080").replace(/\/$/, "");
  const localAi = !aiUrl || /127\.0\.0\.1|localhost/.test(aiUrl);
  try {
    const health = await httpGet(`${aiBase}/health`, 8000);
    if (!health.ok) {
      if (localAi) warnLine(`NexusCore /health ${health.status}`);
      else bad(`NexusCore /health remote ${health.status}`);
    } else {
      ok("NexusCore /health", health.text);
      const body = JSON.parse(health.text);
      if (body.has_llm_key) ok("NexusCore baca LLM key");
      else warnLine("NexusCore baca LLM key");
      if (String(body.qdrant || "").startsWith("ok")) ok("NexusCore → qdrant", body.qdrant);
      else warnLine(`NexusCore → qdrant ${body.qdrant}`);
    }
  } catch (error) {
    if (localAi) warnLine(`NexusCore /health ${error.message}`);
    else bad(`NexusCore /health remote ${error.message}`);
  }
}

try {
  const base = String(process.env.LLM_BASE_URL || "").replace(/\/$/, "");
  const key = String(process.env.LLM_API_KEY || "").trim();
  if (!base || !key) throw new Error("LLM_BASE_URL / LLM_API_KEY kosong");
  const res = await fetch(`${base}/models`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const n = Array.isArray(data?.data) ? data.data.length : 0;
  if (!n) throw new Error("daftar model kosong");
  ok("token LLM /models", `${n} model`);
} catch (error) {
  bad("token LLM /models", error.message);
}

if (adHost) {
  if (await tcp(adHost, adPort)) ok(`LDAP ${adHost}:${adPort}`);
  else warnLine(`LDAP ${adHost}:${adPort}`);
}

if (petty) {
  try {
    const res = await httpGet(petty, 5000);
    if (res.ok) ok("petty-cash");
    else warnLine("petty-cash");
  } catch {
    warnLine("petty-cash");
  }
}

console.log("");
console.log(`Cek: ✅ wajib gagal=${fail}  ⚠️ opsional=${warn}`);
if (fail) {
  console.log("Ada layanan wajib yang ❌. Perbaiki lalu deploy lagi.");
  process.exit(1);
}
console.log("✅ semua cek wajib lulus");
