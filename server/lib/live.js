import { randomUUID } from 'node:crypto';
import { fail, text, emailAddress } from './validation.js';
import { placeOrder, updateOrderStatus } from './orders.js';
import { notify, confirmPassword } from './security.js';
import { requireAdmin, guestPaymentId } from './auth.js';

export const liveEnabled = () =>
  process.env.PAYSTACK_MODE === 'live' &&
  process.env.PAYSTACK_SECRET_KEY?.startsWith('sk_live_') &&
  process.env.APP_ORIGIN?.startsWith('https://');
async function provider(path, body) {
  if (!liveEnabled()) fail(503, 'Online payment is unavailable.');
  const r = await fetch('https://api.paystack.co/' + path, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + process.env.PAYSTACK_SECRET_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok || !data.status || !data.data) fail(502, 'Check the transaction with the store before retrying.');
  return data.data;
}
export async function startLive(conn, user, req, res) {
  const { items, delivery, trackingCode, expectedTotal } = req.body;
  if(user && trackingCode) fail(409,'Sign-in changed. Refresh checkout.');
  const guest = !user;
  const shopper = user || {
    guest: true,
    _id: null,
    email: emailAddress(delivery?.email),
    firstName: text(delivery?.name, 'Name'),
  };
  const owner = user?._id || guestPaymentId(req, res);
  const reference = 'CL-L-' + randomUUID();
  if (!delivery?.requestId || !Number.isFinite(expectedTotal) || expectedTotal <= 0)
    fail(400, 'Review your checkout.');
  const order = await placeOrder(
    conn,
    shopper,
    items,
    delivery,
    guest ? trackingCode : undefined,
    expectedTotal,
    reference,
  );
  const orders = conn.db.collection('orders');
  const data = await provider('transaction/initialize', {
    email: shopper.email,
    amount: Math.round(order.total * 100),
    currency: 'GHS',
    reference,
    callback_url: new URL('/checkout/paystack', process.env.APP_ORIGIN).href,
  });
  if (
    data.reference !== reference ||
    new URL(data.authorization_url).origin !== 'https://checkout.paystack.com'
  )
    fail(502, 'Invalid checkout.');
  await orders.updateOne({ paymentRef: reference }, { $set: { paymentOwner: owner } });
  return { reference, authorizationUrl: data.authorization_url };
}
export async function settle(db, reference, owner) {
  if (typeof reference !== 'string' || !/^CL-L-[a-f0-9-]{36}$/.test(reference))
    fail(400, 'Invalid reference.');
  const orders = db.collection('orders');
  const order = await orders.findOne({ paymentRef: reference, ...(owner ? { paymentOwner: owner } : {}) });
  if (!order) fail(404, 'Payment not found.');
  const amount = Math.round(order.total * 100);
  if (order.paymentStatus === 'Awaiting payment') {
    const data = await provider('transaction/verify/' + reference);
    if (
      data.status !== 'success' ||
      data.domain !== 'live' ||
      data.reference !== reference ||
      data.currency !== 'GHS' ||
      data.amount !== amount ||
      data.customer?.email?.toLowerCase() !== order.customerEmail
    )
      fail(409, 'Payment has not been confirmed. Check again before retrying.');
    const changed = await orders.findOneAndUpdate(
      { _id: order._id, paymentStatus: 'Awaiting payment' },
      [
        {
          $set: {
            paymentStatus: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 'Refund required', 'Paid'] },
            paidAt: '$$NOW',
          },
        },
      ],
      { returnDocument: 'after' },
    );
    if (changed)
      await notify(
        order.customerEmail,
        'Cianelle Luxe receipt',
        order.orderNumber +
          ' · GHS ' +
          order.total.toFixed(2) +
          ' · ' +
          reference +
          ' · ' +
          changed.paymentStatus,
      ).catch(() => console.error('Receipt delivery failed'));
  }
  const updated = await orders.findOne({ _id: order._id });
  return {
    reference,
    amount,
    currency: 'GHS',
    live: true,
    orderNumber: order.orderNumber,
    paymentStatus: updated.paymentStatus,
  };
}
export function paymentRoutes(app, database) {
  app.post('/api/admin/refund', async (req, res) => {
    const { db } = await database();
    const user = await requireAdmin(db, req);
    await confirmPassword(user, req.body.password);
    if (!liveEnabled()) fail(503, 'Live refunds are disabled.');
    const orders = db.collection('orders');
    const order = await orders.findOneAndUpdate(
      {
        _id: text(req.body.id, 'Order'),
        status: 'Cancelled',
        paymentStatus: { $in: ['Paid', 'Refund required'] },
      },
      { $set: { paymentStatus: 'Refund pending' } },
    );
    if (!order) fail(409, 'Only cancelled paid orders can be refunded once.');
    const data = await provider('refund', {
      transaction: order.paymentRef,
      amount: Math.round(order.total * 100),
    });
    await orders.updateOne(
      { _id: order._id },
      {
        $set: {
          refundId: data.id,
          paymentStatus: data.status === 'processed' ? 'Refunded' : 'Refund pending',
        },
      },
    );
    res.json({ success: true });
  });
  app.get('/api/maintenance', async (req, res) => {
    if (!process.env.CRON_SECRET || req.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET)
      fail(403, 'Access denied.');
    await expirePayments(await database());
    res.json({ success: true });
  });
}
export async function expirePayments(conn) {
  const stale = await conn.db
    .collection('orders')
    .find({ status: 'Pending', paymentStatus: 'Awaiting payment', expiresAt: { $lte: new Date() } })
    .limit(10)
    .toArray();
  for (const order of stale) {
    try {
      await updateOrderStatus(
        conn,
        { _id: 'system', expiry: true },
        { orderId: order._id, status: 'Cancelled', note: 'Payment reservation expired' },
      );
    } catch (error) {
      if (error.status !== 409) throw error;
    }
  }
}
