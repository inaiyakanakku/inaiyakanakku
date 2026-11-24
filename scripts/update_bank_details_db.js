import { getDb } from "../server/db/connection.js";
import { PGlite } from "@electric-sql/pglite";
import QRCode from "qrcode";
import { buildUpiUri } from "../server/lib/upiHelper.js";

const newBankHtml = `
      <div class="bank-details-box">
        <div class="bank-title bold">Bank Details:</div>
        <div class="bank-content-flex" style="display: flex; justify-content: space-between; align-items: flex-start; gap: 14px;">
          <div class="bank-subgrid" style="flex: 1; min-width: 0;">
            <div class="bank-entry"><span class="b-lbl">Bank:</span> <span class="b-val">\${company.bank_name}</span></div>
            <div class="bank-entry"><span class="b-lbl">Account Holder:</span> <span class="b-val">\${company.bank_account_holder}</span></div>
            <div class="bank-entry"><span class="b-lbl">Account #:</span> <span class="b-val">\${company.bank_account_no}</span></div>
            <div class="bank-entry"><span class="b-lbl">IFSC Code:</span> <span class="b-val">\${company.bank_ifsc}</span></div>
            <div class="bank-entry"><span class="b-lbl">Branch:</span> <span class="b-val">\${company.bank_branch}</span></div>
            <div class="bank-entry bank-upi-row"><span class="b-lbl">UPI ID:</span> <span class="b-val">\${company.bank_upi_id}</span></div>
            <div class="bank-entry bank-type-row"><span class="b-val" style="font-weight: 500;">\${company.bank_account_type}</span></div>
            <div class="bank-entry bank-gpay-row"><span class="b-lbl">Gpay :</span> <span class="b-val">\${company.bank_gpay}</span></div>
          </div>
          <div class="bank-qr-col" style="flex-shrink: 0; text-align: center; margin-left: auto;">
            <img src="\${company.payment_qr_url}" alt="Scan to Pay" class="payment-qr-img" style="width: 78px; height: 78px; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff; display: block;" onerror="this.onerror=null;this.src='/sample-payment-qr.png';" />
          </div>
        </div>
      </div>
`.trim();

const newBankCssRule = `.bank-subgrid { display: flex; flex-direction: column; gap: 2.5px; font-size: 10px; }
.bank-entry { display: flex; align-items: baseline; gap: 4px; }
.b-lbl { font-weight: 600; color: #1e293b; min-width: 95px; }
.b-val { color: #334155; }`;

const centralBankData = {
  bank_name: "Central Bank of India",
  bank_account_holder: "AK MILLET SNACKS",
  bank_account_no: "4174825560",
  bank_ifsc: "CBIN0283692",
  bank_branch: "TAMBARAM ,SELIAYUR",
  bank_upi_id: "202611prtvvsy4lwa9npstqrsbrp@cbin",
  bank_account_type: "Current Account",
  bank_gpay: "9025978855",
};

const upiUri = buildUpiUri({
  upiId: centralBankData.bank_upi_id,
  payeeName: centralBankData.bank_account_holder,
  amount: "1260.00",
  note: "Bill INV-2026-001",
});

const defaultQrDataUrl = await QRCode.toDataURL(upiUri, { margin: 1, width: 256 });
centralBankData.payment_qr_url = defaultQrDataUrl;

const paymentMethodsSetting = [
  {
    id: "bank",
    name: "Bank",
    type: "BANK",
    bank_name: "Central Bank of India",
    account_holder: "AK MILLET SNACKS",
    account_number: "4174825560",
    ifsc_code: "CBIN0283692",
    branch: "TAMBARAM ,SELIAYUR",
    upi_id: "202611prtvvsy4lwa9npstqrsbrp@cbin",
    account_type: "Current Account",
    gpay_number: "9025978855",
    qr_code_url: defaultQrDataUrl,
    qr_code_data: upiUri,
    enabled: true,
    is_default: true,
    details: "Direct Bank Transfer / UPI / GPay"
  }
];

async function updateDatabase(db, dbLabel) {
  console.log(`[Updating ${dbLabel}]...`);

  // 1. Update company_settings payment_methods for existing companies
  for (const cid of ["11111111-1111-1111-1111-111111111111", "82aa7c25-e382-46e1-b6ac-7d748520923a"]) {
    const compCheck = await db.query("SELECT id FROM companies WHERE id = $1", [cid]);
    if (compCheck.rows.length === 0) continue;

    await db.query(
      `INSERT INTO company_settings (company_id, setting_key, setting_value, value_type, updated_at)
       VALUES ($1, 'payment_methods', $2, 'JSON', now())
       ON CONFLICT (company_id, setting_key)
       DO UPDATE SET setting_value = $2, updated_at = now()`,
      [cid, JSON.stringify(paymentMethodsSetting)]
    );
  }
  console.log(`[${dbLabel}] Updated payment_methods in company_settings.`);

  // 2. Update document_templates
  const res = await db.query("SELECT id, name, content_html, content_css, sample_data FROM document_templates");
  for (const row of res.rows) {
    let html = row.content_html || "";
    let css = row.content_css || "";
    let sData = row.sample_data || {};
    let changed = false;

    // Update CSS: remove grid-template-columns in .bank-subgrid
    if (css.includes("grid-template-columns")) {
      css = css.replace(/\.bank-subgrid\s*\{[^}]*grid-template-columns:[^;]+;?[^}]*\}/gi, newBankCssRule);
      changed = true;
    }
    if (!css.includes(".bank-subgrid") && html.includes("bank-subgrid")) {
      css += "\n" + newBankCssRule;
      changed = true;
    }

    // Update HTML: replace bank-details-box if present
    const bankBoxRegex = /<div\b[^>]*class=["'][^"']*bank-details-box[^"']*["'][\s\S]*?<\/div>\s*<\/div>\s*<\/div>/i;
    if (bankBoxRegex.test(html)) {
      html = html.replace(bankBoxRegex, newBankHtml);
      changed = true;
    }

    // Unhide any display: none on bank-qr-col or any container wrapping payment QR
    const unhideRegex = /(<div\b[^>]*?style=["'][^"']*?)display\s*:\s*none;?([^"']*["'][^>]*>[\s\S]*?<img\b[^>]*?(?:payment-qr|payment_qr|Scan to Pay)[^>]*?>)/gi;
    if (unhideRegex.test(html)) {
      html = html.replace(unhideRegex, "$1$2");
      changed = true;
    }
    if (html.includes("bank-qr-col")) {
      html = html.replace(/(class=["'][^"']*bank-qr-col[^"']*["'][^>]*style=["'][^"']*?)display\s*:\s*none;?/gi, "$1");
      changed = true;
    }
    if (/onerror/i.test(html)) {
      html = html.replace(/\bonerror\s*=\s*(?:"[^"]*"|'[^']*')/gi, "");
      changed = true;
    }
    if (/\bnone['"]+\s*(?=\/?>)/i.test(html)) {
      html = html.replace(/\bnone['"]+\s*(?=\/?>)/gi, "");
      changed = true;
    }

    // Ensure templates with Bank Details include the UPI ID row so that payment QR is activated
    if (html.includes("bank_name") || html.includes("Bank Details")) {
      if (!html.includes("bank_upi_id") && !html.includes("bank-upi-row") && !html.includes("UPI ID:")) {
        if (html.includes("${company.bank_branch}</p>")) {
          html = html.replace(
            "${company.bank_branch}</p>",
            "${company.bank_branch}</p>\n          <p style=\"margin: 2px 0;\" class=\"bank-entry bank-upi-row\"><strong>UPI ID:</strong> \${company.bank_upi_id}</p>"
          );
          changed = true;
        } else if (html.includes("${company.bank_branch}</span></div>")) {
          html = html.replace(
            "${company.bank_branch}</span></div>",
            "${company.bank_branch}</span></div>\n            <div class=\"bank-entry bank-upi-row\"><span class=\"b-lbl\">UPI ID:</span> <span class=\"b-val\">\${company.bank_upi_id}</span></div>"
          );
          changed = true;
        }
      }
    }

    // Update sample_data with centralBankData
    if (sData && typeof sData === "object") {
      sData.company = {
        ...(sData.company || {}),
        ...centralBankData,
      };
      changed = true;
    }

    if (changed) {
      await db.query(
        "UPDATE document_templates SET content_html = $1, content_css = $2, sample_data = $3, updated_at = now() WHERE id = $4",
        [html, css, JSON.stringify(sData), row.id]
      );
      console.log(`[${dbLabel}] Updated template ${row.id} (${row.name})`);
    }
  }
  console.log(`[${dbLabel}] Database update complete.`);
}

// 1. Remote DB
const remoteDb = await getDb();
await updateDatabase(remoteDb, "Remote DB");
await remoteDb.close();

// 2. Local PGlite
const localDb = new PGlite("./data/postgres");
await localDb.waitReady;
await updateDatabase(localDb, "Local PGlite");
await localDb.close();

console.log("ALL DATABASES SUCCESSFULLY UPDATED!");
