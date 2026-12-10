#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import net from "node:net";
import process from "node:process";
import "dotenv/config";
import mongoose from "mongoose";
import Redis from "ioredis";

let fail = 0;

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
const adHost = String(process.env.AD_HOST || "").trim();
const adPort = String(process.env.AD_PORT || "389").replace(/[^\d].*/, "") || "389";

const apps = pm2Apps();
{
  const backend = pm2Status("backend", apps);
  if (backend.ok) ok("pm2 backend", backend.extra);
  else bad("pm2 backend", backend.extra);
}

try {
  const hub = await httpGet(`http://127.0.0.1:${port}/`, 5000);
  if (hub.ok) ok(`hub :${port}`, String(hub.status));
  else bad(`hub :${port}`, String(hub.status));
} catch (error) {
  bad(`hub :${port}`, error.message);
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

if (adHost) {
  if (await tcp(adHost, adPort)) ok(`LDAP ${adHost}:${adPort}`);
  else bad(`LDAP ${adHost}:${adPort}`, "tidak merespons");
}

console.log("");
console.log(`Cek Hub: gagal=${fail}`);
if (fail) {
  console.log("Ada layanan Hub yang ❌. NexusCore tidak dicek di sini.");
  process.exit(1);
}
console.log("✅ Hub lulus");
