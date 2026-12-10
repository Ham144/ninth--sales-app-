import { Router } from "express";
import nodemailer from "nodemailer";
import Org from "../models/Organization.model.js";
import { runSoapProbe, SOAP_PROBES } from "../utils/soapProbe.js";
import { buildSoapXml, NAV_SOAP_OPERATIONS } from "../utils/navSoapXml.js";
import {
  SOAP_CATALOG_BY_ID,
  publicSoapCatalog,
} from "../utils/soapCatalog.js";
import {
  ORG_CONFIG_PASSWORD_FIELDS,
  ORG_CONFIG_PUBLIC_SELECT,
  ORG_SMTP_SELECT,
  getPasswordConfiguredFlags,
  pickAllowedConfigUpdate,
  stripOrgPasswordFields,
} from "../utils/orgConfigFields.js";

const router = Router();

router.get("/all", async (req, res) => {
  try {
    const org = await Org.findById(req.user.org).select(ORG_CONFIG_PUBLIC_SELECT);
    const passwordSource = await Org.findById(req.user.org).select(
      ORG_CONFIG_PASSWORD_FIELDS.join(" "),
    );

    if (!org) {
      return res.status(404).json({ message: "Organisasi tidak ditemukan." });
    }

    return res.status(200).json({
      message: "Berhasil mengambil konfigurasi LDAP organisasi.",
      data: org,
      passwordConfigured: getPasswordConfiguredFlags(passwordSource),
      soapCatalog: publicSoapCatalog(),
    });
  } catch (error) {
    return res.status(500).json({ message: "Gagal, internal server error." });
  }
});

router.put("/all", async (req, res) => {
  try {
    const orgId = req.user.org;
    const filteredData = pickAllowedConfigUpdate(req.body);

    if (!Object.keys(filteredData).length) {
      return res.status(400).json({
        message: "Tidak ada field konfigurasi yang diperbarui.",
      });
    }

    const updatedOrg = await Org.findOneAndUpdate(
      { _id: orgId },
      { $set: filteredData },
      { new: true },
    ).select(ORG_CONFIG_PUBLIC_SELECT);

    if (!updatedOrg) {
      return res.status(404).json({ message: "Organisasi tidak ditemukan." });
    }

    return res.json({
      message: "Berhasil mengubah konfigurasi organisasi.",
      data: stripOrgPasswordFields(updatedOrg),
    });
  } catch (error) {
    return res.status(500).json({ message: "Gagal, internal server error." });
  }
});

/** Verify SMTP settings (and optionally send a short test mail). */
router.post("/smtp/test", async (req, res) => {
  try {
    const org = await Org.findById(req.user.org).select(ORG_SMTP_SELECT);
    if (!org) {
      return res.status(404).json({ message: "Organisasi tidak ditemukan." });
    }
    if (!org.EMAIL_HOST || !org.EMAIL_USER || !org.EMAIL_PASS) {
      return res.status(400).json({
        message: "SMTP belum lengkap (HOST / USER / PASS).",
      });
    }

    const to = String(req.body?.to || org.EMAIL_USER).trim();
    const transporter = nodemailer.createTransport({
      host: org.EMAIL_HOST,
      port: Number(org.EMAIL_PORT) || 587,
      secure: Boolean(org.EMAIL_SECURE),
      auth: { user: org.EMAIL_USER, pass: org.EMAIL_PASS },
      tls: { rejectUnauthorized: false },
      connectionTimeout: 10000,
      family: 4,
    });

    await transporter.verify();
    const info = await transporter.sendMail({
      from: org.EMAIL_USER,
      to,
      subject: `[CSI System Hub] Uji SMTP — ${org.organizationName || "org"}`,
      text: `Ini email uji dari System Hub.\nWaktu: ${new Date().toISOString()}`,
    });

    return res.json({
      message: `SMTP OK — email uji dikirim ke ${to}`,
      data: { messageId: info.messageId, to },
    });
  } catch (error) {
    return res.status(500).json({
      message: error?.message || "Uji SMTP gagal",
    });
  }
});

/** Call the saved (or unsaved form) SOAP endpoint and return the raw XML. */
router.post("/soap/test", async (req, res) => {
  try {
    const service = String(req.body?.service || "").trim();
    if (!SOAP_PROBES[service]) {
      return res.status(400).json({ message: "Layanan SOAP tidak dikenal." });
    }
    const baseCred = SOAP_CATALOG_BY_ID[service]?.credentialKey || service;
    const cred =
      req.body?.credentialKey === "SOAP_WSNAV_BEZTRO" && baseCred === "SOAP_WSNAV_JE"
        ? "SOAP_WSNAV_BEZTRO"
        : baseCred;
    const select = [
      `${cred}_URL`,
      `${cred}_USERNAME`,
      `${cred}_PASSWORD`,
      `${cred}_SOAPACTION`,
      `${cred}_XMLNS`,
    ].join(" ");
    const org = await Org.findById(req.user.org).select(select);
    if (!org) {
      return res.status(404).json({ message: "Organisasi tidak ditemukan." });
    }

    const result = await runSoapProbe(org, req.body || {});
    const message = result.ok
      ? `${result.service} menjawab HTTP ${result.statusCode}`
      : result.fault
        ? `${result.service} menjawab SOAP Fault (HTTP ${result.statusCode ?? "?"})`
        : `${result.service} tidak OK (HTTP ${result.statusCode ?? "?"})`;

    return res.json({ message, ...result });
  } catch (error) {
    return res.status(error.status || 500).json({
      message: error?.message || "Uji SOAP gagal",
    });
  }
});

/** Build SOAP XML only. Tidak memanggil NAV. */
router.post("/soap/build", async (req, res) => {
  try {
    const operationKey = String(req.body?.operationKey || "").trim();
    const payload = req.body?.payload || {};
    if (!operationKey) {
      return res.status(400).json({ message: "Isi operationKey." });
    }
    const xml = buildSoapXml(operationKey, payload);
    return res.json({
      message: "XML siap",
      operationKey,
      operations: NAV_SOAP_OPERATIONS,
      xml,
    });
  } catch (error) {
    return res.status(400).json({
      message: error?.message || "Gagal membangun SOAP XML",
    });
  }
});

export default router;
