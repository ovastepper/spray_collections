import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { fail, normalizeItems } from './validation.js';
import { checkoutTotals } from '../../pricing.js';
import { checkProduct } from './orders.js';

export function testGateway(secret, send = fetch) {
  function checkKey() {
    if (!secret?.startsWith('sk_test_')) fail(503, 'Paystack requires a test secret key.');
  }

  async function transaction(path, body) {
    checkKey();
    try {
      const response = await send('https://api.paystack.co/transaction/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      });
      const result = await response.json();
      if (response.ok && result.status === true && result.data) return result.data;
    } catch {
      // Keep provider errors and credentials out of browser responses.
    }
    fail(502, 'Unable to reach Paystack. Please try again.');
  }

  return {
    async start(db, user, items, origin, method, expectedTotal, delivery) {
      checkKey();
      const cart = normalizeItems(items);
      const products = await db.collection('products').find({ _id: { $in: cart.map(item => item.id) } }).toArray();
      let amount = 0;
      for (const item of cart) {
        const product = products.find(entry => entry._id === item.id);
        checkProduct(product, item.qty, !user.guest);
        amount += Math.round(product.price * 100) * item.qty;
      }
      const settings = await db.collection('settings').findOne({ _id: 'company' });
      const { total } = checkoutTotals(amount, settings, !user.guest, method, delivery?.zone, settings?.promoCode && delivery?.promo===settings.promoCode ? settings.promoPercent : 0);
      if (expectedTotal !== undefined && expectedTotal !== total) fail(409, 'Review your updated total before paying.');
      amount = Math.round(total * 100);
      if (!Number.isSafeInteger(amount) || amount <= 0) fail(400, 'Invalid payment total.');
      const reference = 'CL-' + randomUUID();
      const data = await transaction('initialize', {
        email: user.email, amount, currency: 'GHS', reference,
        callback_url: new URL('/checkout/paystack', origin).href,
      });
      if (data.reference !== reference || !/^https:\/\/checkout\.paystack\.com\//.test(data.authorization_url)) {
        fail(502, 'Invalid Paystack checkout response.');
      }
      await db.collection('testPayments').insertOne({
        _id: reference, userId: user._id, email: user.email, amount, items: cart, createdAt: new Date(),
      });
      return { reference, authorizationUrl: data.authorization_url };
    },

    async verify(db, reference, userId) {
      if (typeof reference !== 'string' || !/^CL-[a-f0-9-]{36}$/.test(reference)) fail(400, 'Invalid payment reference.');
      const payments = db.collection('testPayments');
      const payment = await payments.findOne({ _id: reference, ...(userId ? { userId } : {}) });
      if (!payment) fail(404, 'Test payment not found.');
      if (!payment.verifiedAt) {
        const data = await transaction('verify/' + reference);
        if (data.status !== 'success') fail(409, 'Paystack has not confirmed this payment yet.');
        if (data.reference !== reference || data.amount !== payment.amount || data.currency !== 'GHS'
          || data.domain !== 'test' || data.customer?.email?.toLowerCase() !== payment.email) {
          fail(409, 'Payment details do not match this checkout.');
        }
        await payments.updateOne({ _id: reference, verifiedAt: { $exists: false } }, {
          $set: { verifiedAt: new Date(), status: 'success' },
        });
      }
      return { reference, amount: payment.amount, currency: 'GHS' };
    },

    authenticate(body, signature) {
      if (!(process.env.PAYSTACK_MODE==='live' && secret?.startsWith('sk_live_'))) checkKey();
      if (!Buffer.isBuffer(body) || !/^[0-9a-f]{128}$/i.test(signature || '')) fail(401, 'Invalid signature.');
      const digest = createHmac('sha512', secret).update(body).digest();
      if (!timingSafeEqual(digest, Buffer.from(signature, 'hex'))) fail(401, 'Invalid signature.');
    },
  };
}
