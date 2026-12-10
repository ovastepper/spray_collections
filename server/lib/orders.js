import { randomUUID } from 'node:crypto';
import { fail, normalizeItems, text } from './validation.js';

export const transitions = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Cancelled'],
  Processing: ['Ready', 'Cancelled'],
  Ready: ['Delivered', 'Cancelled'],
  Delivered: [],
  Cancelled: [],
};

export const placeOrder = async ({ client, db }, user, items, delivery) => {
  const cart = normalizeItems(items);
  // Older clients can still use contact details already saved on the account.
  const deliveryAddress = text(delivery === undefined ? user.address : delivery?.address, 'Delivery address');
  const customerPhone = text(delivery === undefined ? user.phone : delivery?.phone, 'Phone number', { max: 50 });
  const session = client.startSession();
  const id = randomUUID();
  try {
    return await session.withTransaction(async () => {
      let totalCents = 0;
      const orderItems = [];
      const now = new Date();
      for (const item of cart) {
        const product = await db.collection('products').findOne({ _id: item.id }, { session });
        if (!product || product.archived || !product.available) fail(409, 'A product in your cart is unavailable.');
        const tracked = product.trackInventory !== false;
        if (tracked && (!Number.isInteger(product.stock) || product.stock < item.qty)) {
          fail(409, `${product.name} does not have enough stock for this order.`);
        }
        if (!Number.isFinite(product.price) || product.price < 0) fail(409, 'A product has an invalid price.');
        if (tracked) {
          const stock = product.stock - item.qty;
          await db.collection('products').updateOne({ _id: item.id }, {
            $set: { stock, available: stock > 0, updatedAt: now },
          }, { session });
        }
        const unitCents = Math.round(product.price * 100);
        totalCents += unitCents * item.qty;
        orderItems.push({
          id: item.id, name: product.name, category: product.category || '', qty: item.qty,
          price: unitCents / 100, lineTotal: unitCents * item.qty / 100, trackInventory: tracked,
        });
      }
      const total = totalCents / 100;
      const orderNumber = `ORD-${id.replaceAll('-', '').slice(0, 12).toUpperCase()}`;
      await db.collection('orders').insertOne({
        _id: id, orderNumber, userId: user._id,
        customer: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email,
        customerEmail: user.email, customerPhone, deliveryAddress,
        items: orderItems, subtotal: total, shipping: 0, total, currency: 'GHS', status: 'Pending',
        inventoryRestored: false,
        statusHistory: [{ status: 'Pending', at: now, by: user._id, note: 'Order placed' }],
        createdAt: now, updatedAt: now,
      }, { session });
      return { orderId: id, orderNumber, total };
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
  } finally {
    await session.endSession();
  }
};

export const updateOrderStatus = async ({ client, db }, admin, payload) => {
  const orderId = text(payload.orderId, 'Order ID', { max: 200 });
  const status = payload.status;
  const note = text(payload.note, 'Note', { optional: true });
  if (typeof status !== 'string' || !Object.hasOwn(transitions, status)) fail(400, 'A valid order status is required.');
  const session = client.startSession();
  try {
    await session.withTransaction(async () => {
      const order = await db.collection('orders').findOne({ _id: orderId }, { session });
      if (!order) fail(404, 'Order not found.');
      if (!(transitions[order.status] || []).includes(status)) fail(409, `An order cannot move from ${order.status} to ${status}.`);
      const now = new Date();
      if (status === 'Cancelled' && !order.inventoryRestored) {
        for (const item of order.items) {
          // Restore only stock reserved at checkout, even if its inventory mode changes later.
          if (item.trackInventory === false) continue;
          const product = await db.collection('products').findOne({ _id: item.id }, { session });
          if (!product) continue;
          const stock = (product.stock || 0) + item.qty;
          await db.collection('products').updateOne({ _id: item.id }, {
            $set: { stock, available: !product.archived && stock > 0, updatedAt: now },
          }, { session });
        }
      }
      await db.collection('orders').updateOne({ _id: orderId }, {
        $set: { status, inventoryRestored: status === 'Cancelled', updatedAt: now },
        $push: { statusHistory: { status, at: now, by: admin._id, note } },
      }, { session });
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
  } finally {
    await session.endSession();
  }
};
