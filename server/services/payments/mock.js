// Demo provider: approves every payment immediately. Used until real credentials are configured.
export async function createPayment({ order }) {
  return { status: 'paid', providerRef: 'MOCK-' + order.id.slice(0, 8) };
}

// No verifyWebhook: a demo payment is approved at once, so no notice about one is ever true.
