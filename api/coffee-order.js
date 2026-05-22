// =====================================================================
//  POST /api/coffee-order   { amount }  ->  { orderId, keyId, amount, currency }
//  Creates a Razorpay order for the custom-amount "buy me a coffee" flow.
//  `amount` arrives in RUPEES; Razorpay wants paise, so we x100.
// =====================================================================
import { send, readBody } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return send(res, 500, { error: 'Razorpay keys are not configured on the server (see SETUP.md).' });
  }

  try {
    const { amount } = await readBody(req);
    const rupees = parseFloat(String(amount).replace(/[^\d.]/g, ''));
    if (!rupees || rupees < 1) return send(res, 400, { error: 'Minimum is ₹1.' });
    if (rupees > 100000) return send(res, 400, { error: 'That is a very generous coffee — please keep it under ₹1,00,000.' });
    const paise = Math.round(rupees * 100);

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const r = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: paise,
        currency: 'INR',
        notes: { purpose: 'buy-me-a-coffee' },
      }),
    });
    const order = await r.json();
    if (!r.ok) return send(res, 502, { error: order?.error?.description || 'Razorpay rejected the order.' });

    // keyId is public (used client-side); the secret never leaves the server.
    return send(res, 200, {
      orderId: order.id,
      keyId,
      amount: order.amount,
      currency: order.currency,
    });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
