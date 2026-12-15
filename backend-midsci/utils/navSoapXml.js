/** WSNav XML builders. Namespaces must match NAV codeunit/xmlports. */

export const NAV_CODEUNIT_NS = "urn:microsoft-dynamics-schemas/codeunit/WSNav";

export const NAV_XMLPORTS = {
  salesHeader: "urn:microsoft-dynamics-nav/xmlports/x50032",
  salesHeaderByType: "urn:microsoft-dynamics-nav/xmlports/x50038",
  salesShipmentLines: "urn:microsoft-dynamics-nav/xmlports/x50031",
  inventoryPerLocation: "urn:microsoft-dynamics-nav/xmlports/x50033",
  paymentJournal: "urn:microsoft-dynamics-nav/xmlports/x50035",
};

export const NAV_SOAP_OPERATIONS = {
  SALES_ORDER_AUTO_POSTING_SHIP: "SalesOrderAutoPostingShip",
  SALES_ORDER_AUTO_POSTING_SHIP_BY_TYPE: "SalesOrderAutoPostingShipByType",
  WS_POST_INVOICE_SO: "WsPostInvoiceSO",
  GET_SALES_SHIPMENT_LINES: "GetSalesShipmentLines",
  WS_UNDO_SHIPMENT: "WsUndoShipment",
  CREATE_CASH_RCPT_JOURNAL: "CreateCashRcptJournal",
  GET_INVENTORY_BY_LOCATION_MULTIPLE: "GetInventoryByLocationMultiple",
  GET_STATELESS_INVENTORY: "GetStatelessInventory",
};

export const defaultSoapAction = (operationKey) =>
  `${NAV_CODEUNIT_NS}:${operationKey}`;

export const escapeXml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const wrapEnvelope = (bodyContent) =>
  `<Envelope xmlns="http://schemas.xmlsoap.org/soap/envelope/">
    <Body>
${bodyContent}
    </Body>
</Envelope>`;

const xmlField = (tag, value) => `<${tag}>${escapeXml(value ?? "")}</${tag}>`;

export const toNavDocumentNo = (value, maxLen = 20) => {
  const raw = String(value || "");
  if (!raw) return "";
  if (raw.length <= maxLen) return raw;
  const compact = raw.replace(/[^a-zA-Z0-9]/g, "");
  if (compact.length <= maxLen) return compact;
  return compact.slice(-maxLen);
};

const toLocalDateParts = (date) => {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  if (Number.isNaN(d.getTime())) return toLocalDateParts(new Date());
  return {
    yyyy: d.getFullYear(),
    mm: String(d.getMonth() + 1).padStart(2, "0"),
    dd: String(d.getDate()).padStart(2, "0"),
  };
};

export const formatNavOrderDate = (date) => {
  const { yyyy, mm, dd } = toLocalDateParts(date);
  return `${yyyy}-${mm}-${dd}`;
};

export const formatNavCashRcptPostingDate = (date) => {
  const { yyyy, mm, dd } = toLocalDateParts(date);
  return `${dd}-${mm}-${yyyy}`;
};

export const buildSalesOrderAutoPostingShipXml = ({ header = {}, lines = [] } = {}) => {
  const salesLines = lines
    .map(
      (line) => `<SalesLine>
            ${xmlField("DocumentNo", line.documentNo)}
            ${xmlField("LineNo", line.lineNo)}
            ${xmlField("ItemNo", line.itemNo)}
            ${xmlField("Qty", line.qty)}
            ${xmlField("UnitPrice", line.unitPrice)}
            ${xmlField("LineDiscountAmount", line.lineDiscountAmount)}
            ${xmlField("PromoCode", line.promoCode)}
            ${xmlField("UoM", line.uom)}
            ${xmlField("Catatan", line.catatan)}
          </SalesLine>`,
    )
    .join("");

  return wrapEnvelope(`        <SalesOrderAutoPostingShip xmlns="${NAV_CODEUNIT_NS}">
            <xML_SalesAuto>
                <SalesHeader xmlns="${NAV_XMLPORTS.salesHeader}">
                    ${xmlField("DocumentNo", header.documentNo)}
                    ${xmlField("SellToCustNo", header.sellToCustNo)}
                    ${xmlField("ShiptToCode", header.shiptToCode)}
                    ${xmlField("OrderDate", header.orderDate)}
                    ${xmlField("LocationCode", header.locationCode)}
                    ${xmlField("Dim1", header.dim1)}
                    ${xmlField("CustomerPriceGrp", header.customerPriceGrp)}
                    ${xmlField("SalespersonCode", header.salespersonCode)}
                    ${xmlField("SellToContact", header.sellToContact)}
                    ${xmlField("NoSeries", header.noSeries)}
                    ${xmlField("ExtDoc", header.kodeInvoice)}
                    ${salesLines}
                </SalesHeader>
            </xML_SalesAuto>
        </SalesOrderAutoPostingShip>`);
};

export const buildSalesOrderAutoPostingShipByTypeXml = ({
  header = {},
  lines = [],
} = {}) => {
  const salesLines = lines
    .map(
      (line) => `<SalesLine>
            ${xmlField("DocumentNo", line.documentNo)}
            ${xmlField("LineNo", line.lineNo)}
            ${xmlField("Type", line.type)}
            ${xmlField("ItemNo", line.itemNo)}
            ${xmlField("Qty", line.qty)}
            ${xmlField("UnitPrice", line.unitPrice)}
            ${xmlField("LineDiscountAmount", line.lineDiscountAmount)}
            ${xmlField("PromoCode", line.promoCode)}
            ${xmlField("UoM", line.uom)}
            ${xmlField("Catatan", line.catatan)}
          </SalesLine>`,
    )
    .join("");

  return wrapEnvelope(`        <SalesOrderAutoPostingShipByType xmlns="${NAV_CODEUNIT_NS}">
            <xML_SalesAuto>
                <SalesHeader xmlns="${NAV_XMLPORTS.salesHeaderByType}">
                    ${xmlField("DocumentNo", header.documentNo)}
                    ${xmlField("SellToCustNo", header.sellToCustNo)}
                    ${xmlField("ShiptToCode", header.shiptToCode)}
                    ${xmlField("OrderDate", header.orderDate)}
                    ${xmlField("LocationCode", header.locationCode)}
                    ${xmlField("Dim1", header.dim1)}
                    ${xmlField("CustomerPriceGrp", header.customerPriceGrp)}
                    ${xmlField("SalespersonCode", header.salespersonCode)}
                    ${xmlField("SellToContact", header.sellToContact)}
                    ${xmlField("NoSeries", header.noSeries)}
                    ${xmlField("ExtDoc", header.kodeInvoice)}
                    ${salesLines}
                </SalesHeader>
            </xML_SalesAuto>
        </SalesOrderAutoPostingShipByType>`);
};

export const buildGetSalesShipmentLinesXml = ({ codDocNumber } = {}) =>
  wrapEnvelope(`        <GetSalesShipmentLines xmlns="${NAV_CODEUNIT_NS}">
            <xML_SSL>
                <SalesShipmentLines xmlns="${NAV_XMLPORTS.salesShipmentLines}">
                    ${xmlField("DocumentNo", "")}
                    ${xmlField("LineNo", "")}
                    ${xmlField("Type", "")}
                    ${xmlField("No", "")}
                    ${xmlField("Location", "")}
                    ${xmlField("Qty", "")}
                    ${xmlField("UOM", "")}
                    ${xmlField("Catatan", "")}
                </SalesShipmentLines>
            </xML_SSL>
            ${xmlField("cod_DocNumber", codDocNumber)}
        </GetSalesShipmentLines>`);

export const buildWsPostInvoiceSOXml = ({ docNo } = {}) =>
  wrapEnvelope(`        <WsPostInvoiceSO xmlns="${NAV_CODEUNIT_NS}">
            ${xmlField("docNo", docNo)}
        </WsPostInvoiceSO>`);

export const buildWsUndoShipmentXml = ({ docNo, lineNo } = {}) =>
  wrapEnvelope(`        <WsUndoShipment xmlns="${NAV_CODEUNIT_NS}">
            ${xmlField("docNo", docNo)}
            ${xmlField("lineNo", lineNo)}
        </WsUndoShipment>`);

export const buildCreateCashRcptJournalXml = ({
  batchName,
  postingDate,
  documentNo,
  customerNo,
  customerName = "",
  invoiceNo,
  invoiceAmount,
  balAccountNo,
} = {}) =>
  wrapEnvelope(`        <CreateCashRcptJournal xmlns="${NAV_CODEUNIT_NS}">
            <xML_CashRcpt>
                <PaymentJournal xmlns="${NAV_XMLPORTS.paymentJournal}">
                    ${xmlField("BatchName", batchName)}
                    ${xmlField("PostingDate", postingDate)}
                    ${xmlField("DocumentNo", documentNo)}
                    ${xmlField("CustomerNo", customerNo)}
                    ${xmlField("CustomerName", customerName)}
                    ${xmlField("InvoiceNo", invoiceNo)}
                    ${xmlField("InvoiceAmount", invoiceAmount)}
                    ${xmlField("BalAccountNo", balAccountNo)}
                </PaymentJournal>
            </xML_CashRcpt>
        </CreateCashRcptJournal>`);

export const buildGetInventoryByLocationMultipleXml = ({
  items = [],
  locationCode,
  operationName = NAV_SOAP_OPERATIONS.GET_INVENTORY_BY_LOCATION_MULTIPLE,
} = {}) => {
  const op = operationName || NAV_SOAP_OPERATIONS.GET_INVENTORY_BY_LOCATION_MULTIPLE;
  const inventoryLines = items
    .map(
      (item) => `<InventoryPerLocation xmlns="${NAV_XMLPORTS.inventoryPerLocation}">
                    ${xmlField("ItemNo", item.itemNo ?? item.sku)}
                    ${xmlField("LocationCode", item.locationCode ?? locationCode)}
                    ${xmlField("Quantity", item.quantity ?? 0)}
                </InventoryPerLocation>`,
    )
    .join("");

  return wrapEnvelope(`        <${op} xmlns="${NAV_CODEUNIT_NS}">
            <xml_WSInventory>
                ${inventoryLines}
            </xml_WSInventory>
        </${op}>`);
};

export const buildSoapXml = (operationKey, payload = {}) => {
  switch (operationKey) {
    case NAV_SOAP_OPERATIONS.SALES_ORDER_AUTO_POSTING_SHIP:
      return buildSalesOrderAutoPostingShipXml(payload);
    case NAV_SOAP_OPERATIONS.SALES_ORDER_AUTO_POSTING_SHIP_BY_TYPE:
      return buildSalesOrderAutoPostingShipByTypeXml(payload);
    case NAV_SOAP_OPERATIONS.WS_POST_INVOICE_SO:
      return buildWsPostInvoiceSOXml(payload);
    case NAV_SOAP_OPERATIONS.GET_SALES_SHIPMENT_LINES:
      return buildGetSalesShipmentLinesXml(payload);
    case NAV_SOAP_OPERATIONS.WS_UNDO_SHIPMENT:
      return buildWsUndoShipmentXml(payload);
    case NAV_SOAP_OPERATIONS.CREATE_CASH_RCPT_JOURNAL:
      return buildCreateCashRcptJournalXml(payload);
    case NAV_SOAP_OPERATIONS.GET_INVENTORY_BY_LOCATION_MULTIPLE:
    case NAV_SOAP_OPERATIONS.GET_STATELESS_INVENTORY:
      return buildGetInventoryByLocationMultipleXml({
        ...payload,
        operationName: operationKey,
      });
    default:
      throw new Error(`Operasi SOAP NAV tidak dikenal: ${operationKey}`);
  }
};
