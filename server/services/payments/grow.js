// Grow (formerly Meshulam) — the provider shown in the design ("secure.grow.co.il").
// Flow: createPaymentProcess -> redirect customer to data.url -> Grow calls notifyUrl -> approveTransaction.
// Field names follow Grow's "Light" server API. Confirm against the API docs Grow sends with the
// merchant account (pageCode / userId) before going live.
import { config } from '../../config.js';

const cfg = () => config.payments.grow;

async function call(method, fields) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null && v !== '') body.append(k, String(v));
  const res = await fetch(`${cfg().apiUrl}/${method}`, { method: 'POST', body });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.status !== 1) {
    throw new Error('Grow: ' + ((json.err && json.err.message) || json.message || `HTTP ${res.status}`));
  }
  return json.data || {};
}

export async function createPayment({ order, customer, successUrl, cancelUrl, notifyUrl }) {
  const { pageCode, userId, apiKey } = cfg();
  if (!pageCode || !userId) throw new Error('Grow is not configured (GROW_PAGE_CODE / GROW_USER_ID)');
  const data = await call('createPaymentProcess', {
    pageCode,
    userId,
    apiKey,
    sum: order.total,
    description: `מערכת תכנון ממ״ד · חבילת ${order.planName}`,
    successUrl,
    cancelUrl,
    notifyUrl,
    cField1: order.id,
    'pageField[fullName]': [customer.firstName, customer.lastName].filter(Boolean).join(' '),
    'pageField[phone]': customer.phone,
    'pageField[email]': customer.email,
  });
  return { redirectUrl: data.url, providerRef: String(data.processId || ''), providerToken: String(data.processToken || '') };
}

// Grow posts form fields such as data[cField1] = our order. Anyone can post the same, so nothing else is taken from it.
export const orderIdOf = (body) => { const d = body?.data || body || {}; return d.cField1; };

/** Asks Grow about the payment page opened for this order. -> { paid, sum, ref }. Fields: developers.grow.business, "Get Payment Process Info Response" */
export async function verifyPayment(order) {
  const { pageCode, apiKey } = cfg();
  if (!order.providerRef) return { paid: false };
  const d = await call('getPaymentProcessInfo', { pageCode, apiKey, processId: order.providerRef, processToken: order.providerToken });
  const tx = [...(Array.isArray(d.transactions) ? d.transactions : []), d].find((x) => String(x.statusCode) === '2');
  if (!tx) return { paid: false };
  // Grow asks for an acknowledgement; what it holds itself is sent back to it
  await call('approveTransaction', { pageCode, ...Object.fromEntries(ACK.map((k) => [k, tx[k]])), processId: order.providerRef, processToken: order.providerToken })
    .catch((e) => console.error('[grow] approveTransaction failed:', e.message));
  return { paid: true, sum: Number(tx.sum), ref: tx.transactionId };
}
const ACK = ['transactionId', 'transactionToken', 'transactionTypeId', 'paymentType', 'sum', 'firstPaymentSum', 'periodicalPaymentSum', 'paymentsNum', 'allPaymentsNum',
  'paymentDate', 'asmachta', 'description', 'fullName', 'payerPhone', 'payerEmail', 'cardSuffix', 'cardType', 'cardTypeCode', 'cardBrand', 'cardBrandCode', 'cardExp'];
