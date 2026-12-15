import { checkoutTotals } from '../../pricing.js';
import { createHash, randomUUID } from 'node:crypto';
import { fail, normalizeItems, text } from './validation.js';

export const transitions = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Cancelled'],
  Processing: ['Ready', 'Cancelled'],
  Ready: ['Out for delivery', 'Delivered', 'Cancelled'],
  'Out for delivery': ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};

export function checkProduct(product, quantity, member) {
  if (!product || (product.memberPreview && !member) || product.archived || !product.available)
    fail(409, 'A product in your cart is unavailable.');
  if (product.trackInventory !== false && (!Number.isInteger(product.stock) || product.stock < quantity)) {
    fail(409, `${product.name} does not have enough stock for this order.`);
  }
  if (!Number.isFinite(product.price) || product.price < 0) fail(409, 'A product has an invalid price.');
}

export function guestOrderId(code) {
  if (typeof code !== 'string' || !/^[a-f0-9]{32}$/i.test(code))
    fail(400, 'Enter the 32-character tracking code.');
  return 'guest-' + createHash('sha256').update(code.toLowerCase()).digest('hex');
}

export const placeOrder = async (
  { client, db },
  user,
  items,
  delivery,
  trackingCode,
  expectedTotal,
  paymentRef,
) => {
  const cart = normalizeItems(items);
  // Older clients can still use contact details already saved on the account.
  const method = delivery?.method ?? 'delivery';
  if (!['pickup', 'delivery'].includes(method)) fail(400, 'Choose delivery or pickup.');
  const address =
    method === 'pickup'
      ? null
      : text(delivery === undefined ? user.address : delivery?.address, 'Delivery address');
  const customerPhone = text(delivery === undefined ? user.phone : delivery?.phone, 'Phone number', {
    max: 50,
  });
  if (delivery && !/^\+?[0-9 ()-]+$/.test(customerPhone)) fail(400, 'Enter a valid phone number.');
  if (delivery && !/^\d{7,15}$/.test(customerPhone.replace(/\D/g, '')))
    fail(400, 'Enter a valid phone number.');
  const key = delivery?.requestId;
  const id = user.guest
    ? guestOrderId(trackingCode)
    : key
      ? createHash('sha256')
          .update(user._id + ':' + text(key, 'Request ID'))
          .digest('hex')
      : randomUUID();
  const session = client.startSession();
  try {
    return await session.withTransaction(
      async () => {
        if (user.guest || key) {
          const existing = await db.collection('orders').findOne({ _id: id }, { session });
          if (existing) {
            if (existing.paymentRef !== paymentRef) fail(409, 'A checkout is already in progress.');
            return { orderNumber: existing.orderNumber, total: existing.total, orderId: id, repeated: true };
          }
        }
        const settings = await db.collection('settings').findOne({ _id: 'company' }, { session });
        const deliveryAddress = address ?? (settings?.address || 'Kwadaso-Kumasi');
        let totalCents = 0;
        const orderItems = [];
        const now = new Date();
        for (const item of cart) {
          const product = await db.collection('products').findOne({ _id: item.id }, { session });
          checkProduct(product, item.qty, !user.guest);
          const tracked = product.trackInventory !== false;
          if (tracked) {
            const stock = product.stock - item.qty;
            await db.collection('products').updateOne(
              { _id: item.id },
              {
                $set: { stock, available: stock > 0, updatedAt: now },
              },
              { session },
            );
          }
          const unitCents = Math.round(product.price * 100);
          totalCents += unitCents * item.qty;
          orderItems.push({
            id: item.id,
            name: [product.name, product.size].filter(Boolean).join(' '),
            category: product.category || '',
            qty: item.qty,
            price: unitCents / 100,
            lineTotal: (unitCents * item.qty) / 100,
            trackInventory: tracked,
          });
        }
        const zone =
          method === 'delivery' && settings?.zones?.length ? text(delivery?.zone, 'Delivery zone') : '';
        if (zone && !settings.zones.some((z) => z.name === zone)) fail(400, 'Choose a valid delivery zone.');
        const promo =
          settings?.promoCode && delivery?.promo === settings.promoCode ? settings.promoPercent : 0;
        const totals = checkoutTotals(totalCents, settings, !user.guest, method, zone, promo);
        const { total } = totals;
        if (expectedTotal !== undefined && expectedTotal !== total)
          fail(409, 'Prices changed. Review the bag and try again.');
        const orderNumber = `ORD-${id.replaceAll('-', '').slice(-12).toUpperCase()}`;
        await db.collection('orders').insertOne(
          {
            _id: id,
            orderNumber,
            userId: user._id,
            customer: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email,
            customerEmail: user.email,
            customerPhone,
            deliveryAddress,
            items: orderItems,
            ...totals,
            method,
            zone,
            ...(paymentRef
              ? {
                  paymentRef,
                  paymentStatus: 'Awaiting payment',
                  expiresAt: new Date(Date.now() + 30 * 60000),
                }
              : {}),
            currency: 'GHS',
            status: 'Pending',
            inventoryRestored: false,
            statusHistory: [{ status: 'Pending', at: now, by: user._id || 'guest', note: 'Order placed' }],
            createdAt: now,
            updatedAt: now,
          },
          { session },
        );
        return { orderNumber, total, ...(user.guest ? {} : { orderId: id }) };
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  } finally {
    await session.endSession();
  }
};

export const updateOrderStatus = async ({ client, db }, admin, payload) => {
  const orderId = text(payload.orderId, 'Order ID', { max: 200 });
  const status = payload.status;
  const note = text(payload.note, 'Note', { optional: true });
  if (typeof status !== 'string' || !Object.hasOwn(transitions, status))
    fail(400, 'A valid order status is required.');
  const session = client.startSession();
  try {
    await session.withTransaction(
      async () => {
        const order = await db.collection('orders').findOne({ _id: orderId }, { session });
        if (!order) fail(404, 'Order not found.');
        if (order.paymentRef && order.paymentStatus !== 'Paid' && status !== 'Cancelled')
          fail(409, 'Payment has not cleared.');
        if (admin.expiry && (order.paymentStatus !== 'Awaiting payment' || order.expiresAt > new Date()))
          fail(409, 'Payment changed.');
        if (status === 'Out for delivery' && order.method === 'pickup')
          fail(409, 'Pickup orders cannot be dispatched.');
        if (status === 'Delivered' && order.method === 'delivery' && order.status !== 'Out for delivery') {
          fail(409, 'Dispatch this order before marking it delivered.');
        }
        const dispatch =
          status === 'Out for delivery'
            ? {
                courier: text(payload.courier, 'Courier', { max: 100 }),
                riderPhone: text(payload.riderPhone, 'Rider phone', { max: 30, optional: true }),
                eta: text(payload.eta, 'Expected delivery', { max: 100 }),
              }
            : {};
        if (!(transitions[order.status] || []).includes(status))
          fail(409, `An order cannot move from ${order.status} to ${status}.`);
        const now = new Date();
        if (status === 'Cancelled' && !order.inventoryRestored) {
          for (const item of order.items) {
            // Restore only stock reserved at checkout, even if its inventory mode changes later.
            if (item.trackInventory === false) continue;
            const product = await db.collection('products').findOne({ _id: item.id }, { session });
            if (!product) continue;
            const stock = (product.stock || 0) + item.qty;
            await db.collection('products').updateOne(
              { _id: item.id },
              {
                $set: { stock, available: !product.archived && stock > 0, updatedAt: now },
              },
              { session },
            );
          }
        }
        await db.collection('orders').updateOne(
          { _id: orderId },
          {
            $set: { status, ...dispatch, inventoryRestored: status === 'Cancelled', updatedAt: now },
            $push: { statusHistory: { status, at: now, by: admin._id, note } },
          },
          { session },
        );
      },
      { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
    );
  } finally {
    await session.endSession();
  }
};
