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
    credentialKey: "SOAP_WSNAV_JE",
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_SHIP_BY_TYPE",
    title: "Ship sales order by type",
    description:
      "SalesOrderAutoPostingShipByType — x50038, baris punya Type. LineNo dari caller.",
    navOp: "SalesOrderAutoPostingShipByType",
    credentialKey: "SOAP_WSNAV_JE",
    writes: true,
    tester: "post",
  },
  {
    id: "SOAP_CASH_RCPT",
    title: "Jurnal kas masuk",
    description: "CreateCashRcptJournal — pelunasan SI. Tester hanya GET.",
    navOp: "CreateCashRcptJournal",
    credentialKey: "SOAP_WSNAV_JE",
    writes: true,
    tester: "get",
  },
  {
    id: "SOAP_INVENTORY_MULTI",
    title: "Stok banyak item",
    description: "GetInventoryByLocationMultiple — banyak SKU di satu lokasi.",
    navOp: "GetInventoryByLocationMultiple",
    credentialKey: "SOAP_WSNAV_JE",
    writes: false,
  },
  {
    id: "SOAP_SHIPMENT_LINES",
    title: "Baris sales shipment",
    description:
      "GetSalesShipmentLines — baca baris SS/… (bukan DocumentNo SO).",
    navOp: "GetSalesShipmentLines",
    credentialKey: "SOAP_WSNAV_JE",
    writes: false,
  },
  {
    id: "SOAP_UNDO_SHIPMENT",
    title: "Undo shipment",
    description: "WsUndoShipment — batalkan satu baris SS/…. Tester hanya GET.",
    navOp: "WsUndoShipment",
    credentialKey: "SOAP_WSNAV_JE",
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
  SOAP_WSNAV_JE_URL: "",
  SOAP_WSNAV_JE_USERNAME: "",
  SOAP_WSNAV_JE_PASSWORD: "",
  SOAP_WSNAV_BEZTRO_URL: "",
  SOAP_WSNAV_BEZTRO_USERNAME: "",
  SOAP_WSNAV_BEZTRO_PASSWORD: "",
};

for (const service of FALLBACK_CATALOG.filter((row) => row.credentialKey !== "SOAP_WSNAV_JE")) {
  for (const field of PAGE_FIELDS) {
    emptyForm[`${service.credentialKey}_${field.suffix}`] = "";
  }
}

function ProbeFields({ serviceId, credentialKey, probeParams, setProbeParams }) {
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
  if (serviceId === "SOAP_POST_INVOICE") {
    return (
      <div className="field">
        <label>
          <code>docNo</code>
        </label>
        <input
          value={probeParams.docNo}
          onChange={set("docNo")}
          placeholder="No. Sales Order SO/…"
        />
      </div>
    );
  }
  if (serviceId === "SOAP_UNDO_SHIPMENT") {
    return (
      <div className="config-grid">
        <div className="field">
          <label>
            <code>docNo</code>
          </label>
          <input
            value={probeParams.docNo}
            onChange={set("docNo")}
            placeholder="No. Sales Shipment SS/…"
          />
        </div>
        <div className="field">
          <label>
            <code>lineNo</code>
          </label>
          <input
            type="number"
            value={probeParams.lineNo}
            onChange={set("lineNo")}
            placeholder="10000"
          />
        </div>
      </div>
    );
  }
  if (
    serviceId === "SOAP_SHIP" ||
    serviceId === "SOAP_SHIP_BY_TYPE" ||
    serviceId === "SOAP_CASH_RCPT"
  ) {
    const key =
      serviceId === "SOAP_SHIP_BY_TYPE"
        ? credentialKey === "SOAP_WSNAV_BEZTRO"
          ? "shipByTypeBeztroJson"
          : "shipByTypeJson"
        : serviceId === "SOAP_SHIP"
          ? credentialKey === "SOAP_WSNAV_BEZTRO"
            ? "shipBeztroJson"
            : "shipJson"
          : "cashJson";
    return (
      <div className="field">
        <label>
          <code>payloadJson</code>
        </label>
        <textarea
          rows={12}
          style={{ fontFamily: "monospace", fontSize: "12px" }}
          value={probeParams[key]}
          onChange={set(key)}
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

function CredentialFields({ prefix, fields, form, setField, passwordConfigured }) {
  return (
    <div className="config-grid soap-fields">
      {fields.map(({ suffix, hint }) => {
        const key = `${prefix}_${suffix}`;
        const isPassword = suffix === "PASSWORD";
        return (
          <div className={`field${suffix === "URL" || suffix === "XMLNS" ? " span-2" : ""}`} key={key}>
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
  );
}

export default function KonfigurasiSoapPage() {
  const [form, setForm] = useState(emptyForm);
  const [catalog, setCatalog] = useState(FALLBACK_CATALOG);
  const [passwordConfigured, setPasswordConfigured] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSmtp, setTestingSmtp] = useState(false);
  const [testingSoap, setTestingSoap] = useState("");
  const [selectedId, setSelectedId] = useState(FALLBACK_CATALOG[0].id);
  const [wsnavProbeId, setWsnavProbeId] = useState("SOAP_INVENTORY_MULTI");
  const [soapProbe, setSoapProbe] = useState(null);
  const [probeParams, setProbeParams] = useState({
    documentNo: "",
    customerNo: "",
    itemNo: "",
    locationCode: "",
    shipmentNo: "",
    docNo: "",
    lineNo: "10000",
    shipJson: JSON.stringify(
      {
        sellToCustNo: "104260",
        noSeries: "SO-JE",
        locationCode: "MNG2_JUAL",
        kodeInvoice: "INV-je-test-00001",
        orderDate: "2026-12-10",
        salespersonCode: "RIZKI",
        shiptToCode: "",
        dim1: "",
        customerPriceGrp: "",
        sellToContact: "",
        lines: [
          {
            itemNo: "BL101PL",
            qty: 2,
            unitPrice: 0,
            lineDiscountAmount: 0,
            promoCode: "",
            uom: "PCS",
            catatan: "TEST",
          },
        ],
      },
      null,
      2,
    ),
    shipBeztroJson: JSON.stringify(
      {
        sellToCustNo: "113285",
        noSeries: "SO-MA",
        locationCode: "R_PRMT",
        kodeInvoice: "INV-test-0001",
        orderDate: "2026-12-10",
        salespersonCode: "APRIYANI",
        shiptToCode: "",
        dim1: "",
        customerPriceGrp: "",
        sellToContact: "",
        lines: [
          {
            itemNo: "007PUNDI",
            qty: 2,
            unitPrice: 0,
            lineDiscountAmount: 0,
            promoCode: "",
            uom: "PCS",
            catatan: "TEST",
          },
        ],
      },
      null,
      2,
    ),
    shipByTypeJson: JSON.stringify(
      {
        documentNo: "CBD123",
        sellToCustNo: "100030",
        noSeries: "SO-PLUIT",
        kodeInvoice: "",
        orderDate: "",
        locationCode: "",
        salespersonCode: "",
        shiptToCode: "",
        dim1: "",
        customerPriceGrp: "",
        sellToContact: "",
        lines: [
          {
            documentNo: "CBD123",
            lineNo: 1,
            type: 1,
            itemNo: "621.005",
            qty: 1,
            unitPrice: 30000,
            lineDiscountAmount: 0,
            promoCode: "",
            uom: "",
            catatan: "",
          },
          {
            documentNo: "CBD123",
            lineNo: 1000,
            type: 2,
            itemNo: "AN10R200MT",
            qty: 1,
            unitPrice: 1500000,
            lineDiscountAmount: 0,
            promoCode: "",
            uom: "",
            catatan: "",
          },
        ],
      },
      null,
      2,
    ),
    shipByTypeBeztroJson: JSON.stringify(
      {
        documentNo: "BZ-26-12-0000030",
        kodeInvoice: "BZ-26-12-0000030",
        sellToCustNo: "113285",
        noSeries: "SO-MA",
        locationCode: "R_PRMT",
        salespersonCode: "APRIYANI",
        orderDate: "2026-12-17",
        lines: [
          {
            documentNo: "BZ-26-12-0000030",
            lineNo: 1,
            type: 2,
            itemNo: "HD1172/99",
            qty: 1,
            unitPrice: 344600,
            lineDiscountAmount: 0,
            uom: "PCS",
          },
          {
            documentNo: "BZ-26-12-0000030",
            lineNo: 1000,
            type: 2,
            itemNo: "HD1172/99",
            qty: 1,
            unitPrice: 12000,
            lineDiscountAmount: 0,
            uom: "PCS",
          },
        ],
      },
      null,
      2,
    ),
    cashJson: JSON.stringify(
      {
        journalTemplateName: "CASH RCPT",
        journalBatchName: "DEFAULT",
        documentNo: "SO/RTL-26/10/00011",
        postingDate: new Date().toISOString().slice(0, 10),
        accountNo: "112184",
        amount: 525700,
        balAccountType: "Bank Account",
        balAccountNo: "KAS",
        appliesToDocNo: "SI/RTL-26/10/00011",
      },
      null,
      2,
    ),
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
          setSelectedId((current) =>
            res.soapCatalog.some((row) => row.id === current) ? current : res.soapCatalog[0].id,
          );
        }
      } catch (err) {
        setError(err.message || "Gagal memuat config");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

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

  const onTestSoap = async (row, credentialKeyOverride) => {
    if (!row) return;
    setTestingSoap(row.id);
    setSoapProbe(null);
    setMessage("");
    setError("");
    try {
      const credKey = credentialKeyOverride || row.credentialKey;
      const prefix = `${credKey}_`;
      const res = await configApi.testSoap({
        service: row.id,
        credentialKey: credKey,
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
        docNo: probeParams.docNo,
        lineNo: probeParams.lineNo,
        payloadJson:
          row.id === "SOAP_SHIP_BY_TYPE"
            ? credKey === "SOAP_WSNAV_BEZTRO"
              ? probeParams.shipByTypeBeztroJson
              : probeParams.shipByTypeJson
            : row.id === "SOAP_SHIP"
              ? credKey === "SOAP_WSNAV_BEZTRO"
                ? probeParams.shipBeztroJson
                : probeParams.shipJson
              : row.id === "SOAP_CASH_RCPT"
                ? probeParams.cashJson
                : undefined,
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
    return <div className="dev-dark"><div className="panel">Memuat konfigurasi...</div></div>;
  }

  const wsnavOps = catalog.filter((row) => row.credentialKey === "SOAP_WSNAV_JE");
  const navServices = [
    ...catalog.filter((row) => row.credentialKey !== "SOAP_WSNAV_JE"),
    {
      id: "SOAP_WSNAV_JE",
      title: "Codeunit WSNav (jual elektronik)",
      description:
        "Kredensial WSNav Jual Elektronik (URL, username, password) untuk semua endpoint /api/v1/wsnav-je/*.",
      credentialKey: "SOAP_WSNAV_JE",
    },
    {
      id: "SOAP_WSNAV_BEZTRO",
      title: "Codeunit WSNav (beztro)",
      description:
        "Kredensial WSNav Beztro (URL, username, password) untuk semua endpoint /api/v1/wsnav-beztro/*.",
      credentialKey: "SOAP_WSNAV_BEZTRO",
    },
  ];
  const selected = navServices.find((row) => row.id === selectedId) || navServices[0];
  const ownCreds =
    selected &&
    selected.credentialKey !== "SOAP_WSNAV_JE" &&
    selected.credentialKey !== "SOAP_WSNAV_BEZTRO";
  const activeProbe = ownCreds
    ? selected
    : wsnavOps.find((row) => row.id === wsnavProbeId) || wsnavOps[0] || selected;

  return (
    <div className="dev-dark">
      <header className="page-head">
        <p className="page-kicker">Integrasi</p>
        <h1>Konfigurasi</h1>
        <p>Field kosong tidak menimpa nilai lama.</p>
      </header>

      {error && <div className="alert error">{error}</div>}
      {message && <div className="alert ok">{message}</div>}

      <div className="soap-split">
        <div className="soap-split-pane">
          <section className="panel config-section">
            <h2>Active Directory</h2>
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
              <h2 style={{ margin: 0 }}>SMTP</h2>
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
                    {key === "EMAIL_PASS" && passwordConfigured.EMAIL_PASS ? " · sudah terisi" : ""}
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
            <h2>SOAP NAV</h2>
            <p className="config-section-hint">Pilih layanan, isi kredensial. Uji di panel kanan.</p>
            <nav className="soap-nav" aria-label="Layanan SOAP">
              {navServices.map((service) => (
                <button
                  key={service.id}
                  type="button"
                  className={service.id === selected?.id ? "active" : ""}
                  onClick={() => {
                    setSelectedId(service.id);
                    setSoapProbe(null);
                  }}
                >
                  {service.title}
                </button>
              ))}
            </nav>
            {selected ? (
              <>
                <p className="soap-desc">{selected.description}</p>
                {ownCreds ? (
                  <CredentialFields
                    prefix={selected.credentialKey}
                    fields={PAGE_FIELDS}
                    form={form}
                    setField={setField}
                    passwordConfigured={passwordConfigured}
                  />
                ) : (
                  <CredentialFields
                    prefix={selected.credentialKey}
                    fields={WSNAV_FIELDS}
                    form={form}
                    setField={setField}
                    passwordConfigured={passwordConfigured}
                  />
                )}
              </>
            ) : null}
            <div className="actions" style={{ marginTop: "1rem" }}>
              <button className="btn" onClick={onSave} disabled={saving}>
                {saving ? "Menyimpan…" : "Simpan konfigurasi"}
              </button>
            </div>
          </section>
        </div>

        <aside className="soap-split-pane test">
          <section className="panel config-section">
            <h2>Uji</h2>
            {activeProbe ? (
              <>
                <p className="soap-desc">{selected.title}</p>
                {!ownCreds && wsnavOps.length > 0 ? (
                  <div className="field" style={{ marginBottom: "0.75rem" }}>
                    <label>Operasi WSNav</label>
                    <select
                      value={activeProbe.id}
                      onChange={(e) => {
                        setWsnavProbeId(e.target.value);
                        setSoapProbe(null);
                      }}
                    >
                      {wsnavOps.map((op) => (
                        <option key={op.id} value={op.id}>
                          {op.title} ({op.navOp})
                        </option>
                      ))}
                    </select>
                    <p className="config-section-hint" style={{ marginTop: "0.35rem" }}>
                      {activeProbe.description}
                    </p>
                  </div>
                ) : null}
                <div className="soap-probe">
                  <ProbeFields
                    serviceId={activeProbe.id}
                    credentialKey={selected.credentialKey}
                    probeParams={probeParams}
                    setProbeParams={setProbeParams}
                  />
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => onTestSoap(activeProbe, selected.credentialKey)}
                    disabled={Boolean(testingSoap)}
                  >
                    {testingSoap === activeProbe.id ? "Menguji…" : "Uji SOAP"}
                  </button>
                  {soapProbe?.service === activeProbe.id ? (
                    <ProbeResult soapProbe={soapProbe} />
                  ) : null}
                </div>
              </>
            ) : (
              <p className="config-section-hint">Pilih layanan di kiri.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
