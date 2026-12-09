import { useEffect, useState } from "react";
import configApi from "../api/configApi";

const PAGE_FIELDS = [
  { suffix: "URL", hint: "Endpoint WSDL / service" },
  { suffix: "USERNAME", hint: "NTLM / basic user" },
  { suffix: "PASSWORD", hint: "Kosongkan jika tidak diubah" },
  { suffix: "SOAPACTION", hint: "Header SOAPAction" },
  { suffix: "XMLNS", hint: "Namespace XML halaman NAV" },
];

const WSNAV_FIELDS = [
  { suffix: "URL", hint: "Endpoint codeunit WSNav (satu URL untuk semua op POS)" },
  { suffix: "USERNAME", hint: "NTLM / basic user" },
  { suffix: "PASSWORD", hint: "Kosongkan jika tidak diubah" },
];

const FALLBACK_CATALOG = [
  {
    id: "SOAP_PRODUCT",
    title: "Produk CSI",
    description: "ReadMultiple daftar item CSI. Dipakai cron sinkron produk ke hub.",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_PRODUCT",
    writes: false,
  },
  {
    id: "SOAP_PRODUCT_RIL",
    title: "Produk RIL",
    description: "ReadMultiple item sumber RIL. Jangan tertukar dengan SOAP_PRODUCT (CSI).",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_PRODUCT_RIL",
    writes: false,
  },
  {
    id: "SOAP_CUSTOMER",
    title: "Customer",
    description: "ReadMultiple master customer NAV. Dipakai cron customer.",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_CUSTOMER",
    writes: false,
  },
  {
    id: "SOAP_TRANSACTION",
    title: "Sales order (insert)",
    description:
      "SalesMobileInsert — menulis sales order ke NAV. Tester hanya GET endpoint.",
    navOp: "SalesMobileInsert",
    credentialKey: "SOAP_TRANSACTION",
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_PEMBAYARANTERTUNDA",
    title: "Pembayaran tertunda",
    description: "ReadMultiple piutang / overdue per customer (Customer_No).",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_PEMBAYARANTERTUNDA",
    writes: false,
  },
  {
    id: "SOAP_CHECKSTATUSNAV",
    title: "Status dokumen",
    description: "ReadMultiple status dokumen NAV by No.",
    navOp: "ReadMultiple",
    credentialKey: "SOAP_CHECKSTATUSNAV",
    writes: false,
  },
  {
    id: "SOAP_STOCK",
    title: "Stok bisa dijual",
    description: "GetInventoryByLocation — qty tersedia (tidak termasuk reserved).",
    navOp: "GetInventoryByLocation",
    credentialKey: "SOAP_STOCK",
    writes: false,
  },
  {
    id: "SOAP_INVENTORY",
    title: "Inventory gudang",
    description:
      "GetInventoryOnlyByLocation — total di lokasi termasuk reserved.",
    navOp: "GetInventoryOnlyByLocation",
    credentialKey: "SOAP_INVENTORY",
    writes: false,
  },
  {
    id: "SOAP_ITEM_DIMENSION",
    title: "Dimensi item",
    description: "GetItemDimension — panjang/lebar/berat/volume satu item.",
    navOp: "GetItemDimension",
    credentialKey: "SOAP_ITEM_DIMENSION",
    writes: false,
  },
  {
    id: "SOAP_SHIP",
    title: "Ship sales order",
    description:
      "SalesOrderAutoPostingShip — posting + ship SO. Tester hanya GET.",
    navOp: "SalesOrderAutoPostingShip",
    credentialKey: "SOAP_WSNAV",
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_CASH_RCPT",
    title: "Jurnal kas masuk",
    description: "CreateCashRcptJournal — pelunasan SI. Tester hanya GET.",
    navOp: "CreateCashRcptJournal",
    credentialKey: "SOAP_WSNAV",
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_INVENTORY_MULTI",
    title: "Stok banyak item",
    description: "GetInventoryByLocationMultiple — banyak SKU di satu lokasi.",
    navOp: "GetInventoryByLocationMultiple",
    credentialKey: "SOAP_WSNAV",
    writes: false,
  },
  {
    id: "SOAP_SHIPMENT_LINES",
    title: "Baris sales shipment",
    description:
      "GetSalesShipmentLines — baca baris SS/… (bukan DocumentNo SO).",
    navOp: "GetSalesShipmentLines",
    credentialKey: "SOAP_WSNAV",
    writes: false,
  },
  {
    id: "SOAP_UNDO_SHIPMENT",
    title: "Undo shipment",
    description: "WsUndoShipment — batalkan satu baris SS/…. Tester hanya GET.",
    navOp: "WsUndoShipment",
    credentialKey: "SOAP_WSNAV",
    writes: true,
    tester: "get",
  },
];

const AD_FIELDS = [
  { key: "AD_HOST", hint: "Host LDAP / Active Directory" },
  { key: "AD_PORT", hint: "Port LDAP (biasanya 389)" },
  { key: "AD_DOMAIN", hint: "Domain bind, mis. CSI" },
  { key: "AD_BASE_DN", hint: "Contoh: DC=csi,DC=my,DC=id" },
];

const SMTP_FIELDS = [
  { key: "EMAIL_HOST", hint: "SMTP host" },
  { key: "EMAIL_PORT", hint: "Biasanya 587 atau 465" },
  { key: "EMAIL_USER", hint: "Alamat pengirim / auth user" },
  { key: "EMAIL_PASS", hint: "Kosongkan jika tidak diubah" },
];

const emptyForm = {
  AD_HOST: "",
  AD_PORT: "",
  AD_DOMAIN: "",
  AD_BASE_DN: "",
  EMAIL_HOST: "",
  EMAIL_PORT: "",
  EMAIL_SECURE: false,
  EMAIL_USER: "",
  EMAIL_PASS: "",
  SOAP_WSNAV_URL: "",
  SOAP_WSNAV_USERNAME: "",
  SOAP_WSNAV_PASSWORD: "",
};

for (const service of FALLBACK_CATALOG.filter((row) => row.credentialKey !== "SOAP_WSNAV")) {
  for (const field of PAGE_FIELDS) {
    emptyForm[`${service.credentialKey}_${field.suffix}`] = "";
  }
}

function ProbeFields({ serviceId, probeParams, setProbeParams }) {
  const set = (key) => (e) =>
    setProbeParams((prev) => ({ ...prev, [key]: e.target.value }));

  if (serviceId === "SOAP_CHECKSTATUSNAV") {
    return (
      <div className="field">
        <label>
          <code>documentNo</code>
        </label>
        <input
          value={probeParams.documentNo}
          onChange={set("documentNo")}
          placeholder="Nomor dokumen NAV"
        />
      </div>
    );
  }
  if (serviceId === "SOAP_PEMBAYARANTERTUNDA") {
    return (
      <div className="field">
        <label>
          <code>customerNo</code>
        </label>
        <input
          value={probeParams.customerNo}
          onChange={set("customerNo")}
          placeholder="Kosong = *"
        />
      </div>
    );
  }
  if (serviceId === "SOAP_ITEM_DIMENSION") {
    return (
      <div className="field">
        <label>
          <code>itemNo</code>
        </label>
        <input value={probeParams.itemNo} onChange={set("itemNo")} placeholder="Nomor item" />
      </div>
    );
  }
  if (serviceId === "SOAP_SHIPMENT_LINES") {
    return (
      <div className="field">
        <label>
          <code>shipmentNo</code>
        </label>
        <input
          value={probeParams.shipmentNo}
          onChange={set("shipmentNo")}
          placeholder="No. Sales Shipment SS/…"
        />
      </div>
    );
  }
  if (
    serviceId === "SOAP_INVENTORY_MULTI" ||
    serviceId === "SOAP_STOCK" ||
    serviceId === "SOAP_INVENTORY"
  ) {
    return (
      <div className="config-grid">
        <div className="field">
          <label>
            <code>itemNo</code>
          </label>
          <input
            value={probeParams.itemNo}
            onChange={set("itemNo")}
            placeholder={
              serviceId === "SOAP_INVENTORY_MULTI"
                ? "Satu atau lebih, pisah koma"
                : "Nomor item"
            }
          />
        </div>
        <div className="field">
          <label>
            <code>locationCode</code>
          </label>
          <input
            value={probeParams.locationCode}
            onChange={set("locationCode")}
            placeholder="Kode lokasi"
          />
        </div>
      </div>
    );
  }
  return null;
}

function ProbeResult({ soapProbe }) {
  if (!soapProbe) return null;
  return (
    <>
      {soapProbe.requestXml ? (
        <>
          <p className="soap-xml-label">Request XML</p>
          <pre className="soap-xml">{soapProbe.requestXml}</pre>
        </>
      ) : null}
      {soapProbe.xml ? (
        <>
          <p className="soap-xml-label">
            Response XML
            {soapProbe.statusCode != null ? ` · HTTP ${soapProbe.statusCode}` : ""}
            {soapProbe.fault ? " · SOAP Fault" : ""}
            {soapProbe.truncated ? " · dipotong" : ""}
          </p>
          <pre className="soap-xml">{soapProbe.xml}</pre>
        </>
      ) : null}
    </>
  );
}

export default function KonfigurasiSoapPage() {
  const [form, setForm] = useState(emptyForm);
  const [catalog, setCatalog] = useState(FALLBACK_CATALOG);
  const [openIndex, setOpenIndex] = useState(0);
  const [passwordConfigured, setPasswordConfigured] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [testingSoap, setTestingSoap] = useState("");
  const [soapProbe, setSoapProbe] = useState(null);
  const [probeParams, setProbeParams] = useState({
    documentNo: "",
    customerNo: "",
    itemNo: "",
    locationCode: "",
    shipmentNo: "",
  });

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await configApi.getAllConfig();
        setForm((prev) => ({
          ...prev,
          ...(res?.data || {}),
          EMAIL_SECURE: Boolean(res?.data?.EMAIL_SECURE),
        }));
        setPasswordConfigured(res?.passwordConfigured || {});
        if (Array.isArray(res?.soapCatalog) && res.soapCatalog.length) {
          setCatalog(res.soapCatalog);
        }
      } catch (err) {
        setError(err.message || "Gagal memuat config");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const pageServices = catalog.filter((row) => row.credentialKey !== "SOAP_WSNAV");
  const wsnavOps = catalog.filter((row) => row.credentialKey === "SOAP_WSNAV");

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const onSave = async () => {
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const payload = Object.fromEntries(
        Object.entries(form).filter(([, value]) => {
          if (typeof value === "boolean") return true;
          return value !== "" && value !== null && value !== undefined;
        }),
      );
      const res = await configApi.updateAllConfig(payload);
      setMessage(res?.message || "Config tersimpan");
      setForm((prev) => ({
        ...prev,
        ...(res?.data || {}),
        EMAIL_SECURE: Boolean(res?.data?.EMAIL_SECURE ?? prev.EMAIL_SECURE),
      }));
    } catch (err) {
      setError(err.message || "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const onTestSoap = async (row) => {
    if (!row) return;
    setTestingSoap(row.id);
    setSoapProbe(null);
    setMessage("");
    setError("");
    try {
      const prefix = `${row.credentialKey}_`;
      const res = await configApi.testSoap({
        service: row.id,
        url: form[`${prefix}URL`],
        username: form[`${prefix}USERNAME`],
        password: form[`${prefix}PASSWORD`],
        soapAction: form[`${prefix}SOAPACTION`],
        xmlns: form[`${prefix}XMLNS`],
        documentNo: probeParams.documentNo,
        customerNo: probeParams.customerNo,
        itemNo: probeParams.itemNo,
        locationCode: probeParams.locationCode,
        shipmentNo: probeParams.shipmentNo,
      });
      setSoapProbe({ ...res, service: row.id });
      setMessage(res?.message || "SOAP menjawab");
    } catch (err) {
      setError(err.message || "Uji SOAP gagal");
      if (err.data?.xml) setSoapProbe({ ...err.data, service: row.id });
    } finally {
      setTestingSoap("");
    }
  };

  const onTestSmtp = async () => {
    setTestingSmtp(true);
    setMessage("");
    setError("");
    try {
      const res = await configApi.testSMTP({});
      setMessage(res?.message || "SMTP OK");
    } catch (err) {
      setError(err.message || "Uji SMTP gagal");
    } finally {
      setTestingSmtp(false);
    }
  };

  if (loading) {
    return <div className="panel">Memuat konfigurasi...</div>;
  }

  const active = pageServices[openIndex] || pageServices[0];

  return (
    <div>
      <header className="page-head">
        <p className="page-kicker">Integrasi</p>
        <h1>Konfigurasi</h1>
        <p>
          Nama field sama persis dengan{" "}
          <code>Organization.model.js</code>. Field kosong tidak menimpa nilai
          lama.
        </p>
      </header>

      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert ok">{message}</div>}

      <section className="panel config-section">
        <p className="panel-kicker">Direktori</p>
        <h2>Active Directory</h2>
        <p className="config-section-hint">
          Field: <code>AD_HOST</code>, <code>AD_PORT</code>,{" "}
          <code>AD_DOMAIN</code>, <code>AD_BASE_DN</code>
        </p>
        <div className="config-grid">
          {AD_FIELDS.map(({ key, hint }) => (
            <div className="field" key={key}>
              <label>
                <code>{key}</code>
              </label>
              <input
                value={form[key] ?? ""}
                onChange={(e) => setField(key, e.target.value)}
                placeholder={hint}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="panel config-section">
        <div className="toolbar" style={{ justifyContent: "space-between" }}>
          <div>
            <p className="panel-kicker">Email</p>
            <h2 style={{ margin: 0 }}>SMTP</h2>
            <p className="config-section-hint" style={{ marginBottom: 0 }}>
              Field: <code>EMAIL_HOST</code>, <code>EMAIL_PORT</code>,{" "}
              <code>EMAIL_USER</code>, <code>EMAIL_PASS</code>,{" "}
              <code>EMAIL_SECURE</code>
            </p>
          </div>
          <button
            type="button"
            className="btn secondary"
            onClick={onTestSmtp}
            disabled={testingSmtp}
          >
            {testingSmtp ? "Menguji…" : "Uji kirim email"}
          </button>
        </div>
        <div className="config-grid">
          {SMTP_FIELDS.map(({ key, hint }) => (
            <div className="field" key={key}>
              <label>
                <code>{key}</code>
                {key === "EMAIL_PASS" && passwordConfigured.EMAIL_PASS
                  ? " · sudah terisi"
                  : ""}
              </label>
              <input
                type={key === "EMAIL_PASS" ? "password" : "text"}
                value={form[key] ?? ""}
                onChange={(e) => setField(key, e.target.value)}
                placeholder={hint}
              />
            </div>
          ))}
        </div>
        <label className="check-row">
          <input
            type="checkbox"
            checked={Boolean(form.EMAIL_SECURE)}
            onChange={(e) => setField("EMAIL_SECURE", e.target.checked)}
          />
          <code>EMAIL_SECURE</code> — TLS/SSL langsung (biasanya port 465)
        </label>
      </section>

      <section className="panel config-section">
        <p className="panel-kicker">NAV</p>
        <h2>SOAP halaman</h2>
        <p className="config-section-hint">
          Satu endpoint per layanan (page NAV). Isi URL, user, password,
          SOAPAction, dan XMLNS milik page itu.
        </p>
        <div className="soap-tabs">
          {pageServices.map((service, index) => (
            <button
              key={service.id}
              type="button"
              className={`soap-tab${openIndex === index ? " active" : ""}`}
              onClick={() => {
                setOpenIndex(index);
                setSoapProbe(null);
              }}
              title={service.description}
            >
              {service.title}
            </button>
          ))}
        </div>
        {active ? (
          <div className="soap-panel">
            <div className="soap-panel-head">
              <strong>{active.title}</strong>
              <code>{active.id}</code>
            </div>
            <p className="soap-desc">{active.description}</p>
            {active.navOp ? (
              <p className="soap-probe-note">
                Operasi NAV: <code>{active.navOp}</code>
                {active.writes ? " · menulis ke NAV" : " · baca saja"}
              </p>
            ) : null}
            <div className="config-grid soap-fields">
              {PAGE_FIELDS.map(({ suffix, hint }) => {
                const key = `${active.credentialKey}_${suffix}`;
                const isPassword = suffix === "PASSWORD";
                return (
                  <div
                    className={`field${suffix === "URL" || suffix === "XMLNS" ? " span-2" : ""}`}
                    key={key}
                  >
                    <label>
                      <code>{key}</code>
                      {isPassword && passwordConfigured[key]
                        ? " · sudah terisi"
                        : ""}
                    </label>
                    <input
                      type={isPassword ? "password" : "text"}
                      value={form[key] ?? ""}
                      onChange={(e) => setField(key, e.target.value)}
                      placeholder={hint}
                    />
                  </div>
                );
              })}
            </div>
            <div className="soap-probe">
              <ProbeFields
                serviceId={active.id}
                probeParams={probeParams}
                setProbeParams={setProbeParams}
              />
              <div className="soap-probe-actions">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => onTestSoap(active)}
                  disabled={Boolean(testingSoap)}
                >
                  {testingSoap === active.id ? "Menguji…" : "Uji SOAP"}
                </button>
                <p className="soap-probe-note">
                  {active.tester === "get"
                    ? "Hanya GET endpoint. Tidak mengirim SOAP tulis ke NAV."
                    : "Password kosong memakai yang tersimpan."}
                </p>
              </div>
              {soapProbe?.service === active.id ? (
                <ProbeResult soapProbe={soapProbe} />
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      <section className="panel config-section">
        <p className="panel-kicker">NAV</p>
        <h2>Codeunit WSNav (POS)</h2>
        <p className="config-section-hint">
          Satu URL + user + password. SOAPAction dan XMLNS tidak disimpan — sudah
          ada di kode. NoSeries / customer default tidak di org; isi saat
          memanggil ship atau kas.
        </p>
        <div className="config-grid soap-fields">
          {WSNAV_FIELDS.map(({ suffix, hint }) => {
            const key = `SOAP_WSNAV_${suffix}`;
            const isPassword = suffix === "PASSWORD";
            return (
              <div className={`field${suffix === "URL" ? " span-2" : ""}`} key={key}>
                <label>
                  <code>{key}</code>
                  {isPassword && passwordConfigured[key] ? " · sudah terisi" : ""}
                </label>
                <input
                  type={isPassword ? "password" : "text"}
                  value={form[key] ?? ""}
                  onChange={(e) => setField(key, e.target.value)}
                  placeholder={hint}
                />
              </div>
            );
          })}
        </div>
        <div className="soap-op-list">
          {wsnavOps.map((op) => (
            <div className="soap-panel soap-op-card" key={op.id}>
              <div className="soap-panel-head">
                <strong>{op.title}</strong>
                <code>{op.id}</code>
              </div>
              <p className="soap-desc">{op.description}</p>
              <p className="soap-probe-note">
                Operasi NAV: <code>{op.navOp}</code>
                {op.soapAction ? (
                  <>
                    {" "}
                    · SOAPAction: <code>{op.soapAction}</code>
                  </>
                ) : null}
                {op.writes ? " · menulis ke NAV" : " · baca saja"}
              </p>
              <div className="soap-probe">
                <ProbeFields
                  serviceId={op.id}
                  probeParams={probeParams}
                  setProbeParams={setProbeParams}
                />
                <div className="soap-probe-actions">
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => onTestSoap(op)}
                    disabled={Boolean(testingSoap)}
                  >
                    {testingSoap === op.id ? "Menguji…" : "Uji"}
                  </button>
                  <p className="soap-probe-note">
                    {op.tester === "get"
                      ? "Hanya GET endpoint. Tidak mengirim SOAP tulis."
                      : "Memakai kredensial WSNav di atas."}
                  </p>
                </div>
                {soapProbe?.service === op.id ? (
                  <ProbeResult soapProbe={soapProbe} />
                ) : null}
              </div>
            </div>
          ))}
        </div>
        <div className="actions" style={{ marginTop: "1rem" }}>
          <button className="btn" onClick={onSave} disabled={saving}>
            {saving ? "Menyimpan…" : "Simpan konfigurasi"}
          </button>
        </div>
      </section>
    </div>
  );
}
