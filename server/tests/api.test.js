import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import bcrypt from 'bcrypt';
import { createApp } from '../app.js';
import { initializeIndexes } from '../lib/database.js';
import { createHmac } from 'node:crypto';
import { testGateway } from '../lib/paystack.js';

const secret = 'sk_test_fixture';
let provider;

let replicaSet;
let client;
let db;
let server;
let baseUrl;
let customer;
let otherCustomer;
let admin;

const profile = (email) => ({
  firstName: 'Ada',
  middleName: '',
  lastName: 'Lovelace',
  email,
  password: ' correct horse ',
  country: 'Ghana',
  address: 'Kumasi',
  phone: '0240000000',
});
const product = (id = 'spray-1', stock = 5) => ({
  _id: id,
  name: id,
  category: 'Body Sprays',
  slug: 'body-sprays',
  price: 123.45,
  stock,
  trackInventory: true,
  available: true,
  archived: false,
});
const call = async (path, { body, cookie, headers = {}, method } = {}) => {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers.get('set-cookie')?.split(';')[0],
    headers: response.headers,
  };
};
const register = (email, changes = {}) => call('/auth/register', { body: { ...profile(email), ...changes } });
const asCustomer = (path, body) => call(path, { body, cookie: customer.cookie });
const asAdmin = (path, body) => call(path, { body, cookie: admin.cookie });

before(
  async () => {
    replicaSet = await MongoMemoryReplSet.create({
      binary: {
        version: '7.0.24',
        downloadDir: fileURLToPath(
          new URL('../../node_modules/.cache/mongodb-memory-server', import.meta.url),
        ),
      },
      replSet: { count: 1, storageEngine: 'wiredTiger' },
    });
    client = await new MongoClient(replicaSet.getUri()).connect();
    db = client.db('migration_tests');
    await initializeIndexes(db);
    server = createApp({
      database: async () => ({ client, db }),
      gateway: testGateway(secret, (...args) => provider(...args)),
    }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    customer = await register('customer@example.com');
    otherCustomer = await register('other@example.com');
    admin = await register('admin@example.com');
    assert.equal(customer.status, 201);
    assert.equal(admin.status, 201);
    await db.collection('users').updateOne({ _id: admin.data.user.id }, { $set: { role: 'admin' } });
  },
  { timeout: 600000 },
);

beforeEach(async () => {
  for (const collection of ['products', 'orders', 'settings', 'meta', 'authAttempts'])
    await db.collection(collection).deleteMany({});
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await client?.close();
  await replicaSet?.stop();
});

test('Paystack verifies the server quote once and isolates test payments from real orders', async () => {
  await db.collection('products').insertOne(product());
  let quote;
  provider = async (url, options) => {
    assert.equal(url, 'https://api.paystack.co/transaction/initialize');
    assert.equal(options.headers.Authorization, 'Bearer ' + secret);
    quote = JSON.parse(options.body);
    return Response.json({
      status: true,
      data: { reference: quote.reference, authorization_url: 'https://checkout.paystack.com/example' },
    });
  };
  const items = [{ id: 'spray-1', qty: 2, price: 1 }];
  const start = await asCustomer('/paystack/initialize', { items, amount: 1 });
  assert.equal(start.status, 200);
  assert.equal(quote.amount, 24690);
  assert.equal(quote.currency, 'GHS');
  assert.equal(quote.email, customer.data.user.email);
  const { reference } = start.data;
  const verify = () => asCustomer('/paystack/verify', { reference });
  assert.equal(
    (await call('/paystack/verify', { cookie: otherCustomer.cookie, body: { reference } })).status,
    404,
  );
  const payment = { ...quote, domain: 'test', status: 'success', customer: { email: quote.email } };
  for (const invalid of [
    { amount: 1 },
    { currency: 'USD' },
    { domain: 'live' },
    { status: 'failed' },
    { reference: 'other' },
    { customer: { email: 'other@example.com' } },
  ]) {
    provider = async () => Response.json({ status: true, data: { ...payment, ...invalid } });
    assert.equal((await verify()).status, 409);
  }
  const body = { event: 'charge.success', data: { reference } };
  const webhook = (signature) =>
    call('/paystack/webhook', { body, headers: { 'x-paystack-signature': signature } });
  assert.equal((await webhook('0'.repeat(128))).status, 401);
  const signature = createHmac('sha512', secret).update(JSON.stringify(body)).digest('hex');
  provider = async () => Response.json({ status: true, data: payment });
  const results = await Promise.all([webhook(signature), verify(), verify()]);
  assert.deepEqual(
    results.map((result) => result.status),
    [200, 200, 200],
  );
  assert.equal(await db.collection('testPayments').countDocuments({ _id: reference, status: 'success' }), 1);
  assert.equal(await db.collection('orders').countDocuments(), 0);
  assert.equal((await db.collection('products').findOne({ _id: 'spray-1' })).stock, 5);
});

test('registration hashes passwords, normalizes emails and ignores client-supplied privileges', async () => {
  const result = await register('  Hash@Example.com ', { role: 'admin', passwordHash: 'plaintext' });
  assert.equal(result.status, 201);
  assert.equal(result.data.user.email, 'hash@example.com');
  assert.equal(result.data.user.role, 'customer');
  assert.equal(Object.hasOwn(result.data.user, 'passwordHash'), false);
  const stored = await db.collection('users').findOne({ email: 'hash@example.com' });
  assert.match(stored.passwordHash, /^\$2b\$12\$/);
  assert.equal(await bcrypt.compare(profile('').password, stored.passwordHash), true);
  assert.equal(Object.hasOwn(stored, 'password'), false);
  assert.match(result.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(result.headers.get('set-cookie'), /SameSite=Lax/i);
  assert.equal((await register('HASH@EXAMPLE.COM')).status, 409);
});

test('login preserves password whitespace and returns a revocable, persisted session', async () => {
  const bad = await call('/auth/login', {
    body: { email: 'customer@example.com', password: 'correct horse' },
  });
  assert.equal(bad.status, 401);
  const result = await call('/auth/login', {
    body: { email: ' CUSTOMER@EXAMPLE.COM ', password: profile('').password },
  });
  assert.equal(result.status, 200);
  assert.equal((await call('/auth/me', { cookie: result.cookie })).data.user.id, customer.data.user.id);
  const token = result.cookie.split('=')[1];
  assert.equal(await db.collection('sessions').countDocuments({ _id: token }), 0);
  assert.equal((await call('/auth/logout', { body: {}, cookie: result.cookie })).status, 200);
  assert.equal((await call('/auth/me', { cookie: result.cookie })).status, 401);
});

test('a three-field signup collects and saves delivery details only with an order', async () => {
  const email = 'new-shopper@example.com';
  const signup = await call('/auth/register', {
    body: { fullName: 'Ama', email, password: 'sample password' },
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.data.user.firstName, 'Ama');
  assert.equal(signup.data.user.lastName, '');
  assert.equal(signup.data.user.phone, '');
  assert.equal(signup.data.user.address, '');

  await db.collection('products').insertOne(product());
  const items = [{ id: 'spray-1', qty: 1 }];
  const missingDelivery = await call('/orders/create', { cookie: signup.cookie, body: { items } });
  assert.equal(missingDelivery.status, 400);
  assert.equal((await db.collection('products').findOne({ _id: 'spray-1' })).stock, 5);

  const delivery = { address: '  Accra, near the post office  ', phone: '0240000001' };
  const order = await call('/orders/create', { cookie: signup.cookie, body: { items, delivery } });
  assert.equal(order.status, 201);
  const saved = await db.collection('orders').findOne({ _id: order.data.orderId });
  assert.equal(saved.deliveryAddress, delivery.address.trim());
  assert.equal(saved.customerPhone, delivery.phone);
  assert.equal((await db.collection('users').findOne({ email })).address, '');
});

test('expired and forged sessions are rejected without waiting for TTL cleanup', async () => {
  const result = await register('expired@example.com');
  await db
    .collection('sessions')
    .updateMany({ userId: result.data.user.id }, { $set: { expiresAt: new Date(0) } });
  assert.equal((await call('/auth/me', { cookie: result.cookie })).status, 401);
  assert.equal((await call('/auth/me', { cookie: `cianelle_session=${'a'.repeat(64)}` })).status, 401);
});

test('validation rejects bcrypt truncation, malformed input and non-JSON/cross-origin writes', async () => {
  assert.equal((await register('long@example.com', { password: 'é'.repeat(37) })).status, 400);
  assert.equal((await register('short@example.com', { password: 'short' })).status, 400);
  assert.equal((await register({ $ne: '' })).status, 400);
  assert.equal(
    (
      await call('/auth/login', {
        body: profile('customer@example.com'),
        headers: { Origin: 'https://untrusted.example' },
      })
    ).status,
    403,
  );
  assert.equal(
    (await call('/auth/logout', { body: {}, headers: { 'Content-Type': 'text/plain' } })).status,
    415,
  );
});

test('protected endpoints require a session and the current database admin role', async () => {
  assert.equal((await call('/orders')).status, 401);
  const payload = { productId: 'spray-1', changes: { price: 1 } };
  assert.equal((await asCustomer('/admin/products/update', payload)).status, 403);
  assert.equal(
    (await asCustomer('/admin/settings/company', { companyInfo: { name: 'Changed' } })).status,
    403,
  );
  await db.collection('users').updateOne({ _id: admin.data.user.id }, { $set: { role: 'customer' } });
  assert.equal((await asAdmin('/admin/products/update', payload)).status, 403);
  await db.collection('users').updateOne({ _id: admin.data.user.id }, { $set: { role: 'admin' } });
});

test('checkout uses database prices, combines duplicate items and hides other customers orders', async () => {
  await db.collection('products').insertOne(product());
  const result = await asCustomer('/orders/create', {
    items: [
      { id: 'spray-1', qty: 1, price: 0 },
      { id: 'spray-1', qty: 1 },
    ],
    total: 0,
  });
  assert.equal(result.status, 201);
  assert.equal(result.data.total, 246.9);
  assert.equal((await db.collection('products').findOne({ _id: 'spray-1' })).stock, 3);
  const own = await asCustomer('/orders');
  assert.equal(own.data.orders.length, 1);
  assert.equal(own.data.orders[0].items.length, 1);
  assert.equal((await call('/orders', { cookie: otherCustomer.cookie })).data.orders.length, 0);
  assert.equal((await asAdmin('/orders')).data.orders.length, 1);
});

test('a failed checkout rolls back all stock writes and creates no order', async () => {
  await db.collection('products').insertMany([product('first', 5), product('second', 1)]);
  const result = await asCustomer('/orders/create', {
    items: [
      { id: 'first', qty: 2 },
      { id: 'second', qty: 2 },
    ],
  });
  assert.equal(result.status, 409);
  assert.equal((await db.collection('products').findOne({ _id: 'first' })).stock, 5);
  assert.equal(await db.collection('orders').countDocuments(), 0);
});

test('concurrent checkout cannot oversell the final unit', async () => {
  await db.collection('products').insertOne(product('last-unit', 1));
  const results = await Promise.all(
    [1, 2].map(() => asCustomer('/orders/create', { items: [{ id: 'last-unit', qty: 1 }] })),
  );
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal((await db.collection('products').findOne({ _id: 'last-unit' })).stock, 0);
  assert.equal(await db.collection('orders').countDocuments(), 1);
});

test('cancellation restores reserved inventory once and leaves archived products unavailable', async () => {
  await db.collection('products').insertOne(product());
  const result = await asCustomer('/orders/create', { items: [{ id: 'spray-1', qty: 2 }] });
  const orderId = result.data.orderId;
  assert.equal((await asAdmin('/admin/orders/update-status', { orderId, status: 'Delivered' })).status, 409);
  await asAdmin('/admin/products/archive', { password: ' correct horse ', productId: 'spray-1' });
  const cancellations = await Promise.all(
    [1, 2].map(() => asAdmin('/admin/orders/update-status', { orderId, status: 'Cancelled' })),
  );
  assert.deepEqual(cancellations.map((entry) => entry.status).sort(), [200, 409]);
  const stored = await db.collection('products').findOne({ _id: 'spray-1' });
  assert.equal(stored.stock, 5);
  assert.equal(stored.available, false);
  assert.equal((await db.collection('orders').findOne({ _id: orderId })).statusHistory.length, 2);
});

test('untracked inventory is never restored as stock on cancellation', async () => {
  await db.collection('products').insertOne({ ...product('untracked', 0), trackInventory: false });
  const result = await asCustomer('/orders/create', { items: [{ id: 'untracked', qty: 2 }] });
  assert.equal(result.status, 201);
  await asAdmin('/admin/products/update', { productId: 'untracked', changes: { trackInventory: true } });
  assert.equal(
    (await asAdmin('/admin/orders/update-status', { orderId: result.data.orderId, status: 'Cancelled' }))
      .status,
    200,
  );
  assert.equal((await db.collection('products').findOne({ _id: 'untracked' })).stock, 0);
});

test('invalid cart quantities and operator-shaped IDs cannot reach database writes', async () => {
  for (const items of [
    [],
    [{ id: 'spray-1', qty: -1 }],
    [{ id: { $ne: '' }, qty: 1 }],
    [
      { id: 'spray-1', qty: 15 },
      { id: 'spray-1', qty: 10 },
    ],
  ]) {
    assert.equal((await asCustomer('/orders/create', { items })).status, 400);
  }
});

test('catalogue seed is idempotent and preserves existing inventory and settings', async () => {
  const { _id, ...data } = product();
  const payload = { products: [{ id: _id, ...data }], companyInfo: { name: 'Original store' } };
  assert.equal((await asAdmin('/admin/catalog/seed', payload)).data.seeded, true);
  await asAdmin('/admin/products/update', { productId: _id, changes: { stock: 2, price: 50 } });
  await asAdmin('/admin/settings/company', {
    companyInfo: { name: 'Updated store', passwordHash: 'ignored' },
  });
  assert.equal((await asAdmin('/admin/catalog/seed', payload)).data.seeded, false);
  assert.equal((await db.collection('products').findOne({ _id })).stock, 2);
  assert.equal((await db.collection('products').findOne({ _id })).price, 50);
  assert.equal((await call('/settings/company')).data.companyInfo.name, 'Updated store');
  assert.equal(Object.hasOwn((await call('/settings/company')).data.companyInfo, 'passwordHash'), false);
});

test('concurrent initializers seed once without resetting inventory', async () => {
  const { _id, ...data } = product();
  const payload = { products: [{ id: _id, ...data }] };
  const results = await Promise.all([1, 2].map(() => asAdmin('/admin/catalog/seed', payload)));
  assert.deepEqual(
    results.map((result) => result.status),
    [200, 200],
  );
  assert.deepEqual(results.map((result) => result.data.seeded).sort(), [false, true]);
  assert.equal((await db.collection('products').findOne({ _id })).stock, 5);
});

test('product updates validate values and public catalogue stays empty after archiving everything', async () => {
  await db.collection('products').insertOne(product());
  for (const changes of [{ stock: 1.5 }, { price: -1 }, { available: { $ne: false } }]) {
    assert.equal((await asAdmin('/admin/products/update', { productId: 'spray-1', changes })).status, 400);
  }
  assert.equal(
    (await asAdmin('/admin/products/archive', { password: ' correct horse ', productId: 'spray-1' })).status,
    200,
  );
  assert.deepEqual((await call('/products')).data.products, []);
});

test('rate limits persist across requests in MongoDB', async () => {
  const results = [];
  for (let attempt = 0; attempt < 16; attempt += 1) {
    results.push(
      await call('/auth/login', { body: { email: 'limited@example.com', password: 'wrong-password' } }),
    );
  }
  assert.equal(results[0].status, 401);
  assert.equal(results.at(-1).status, 429);
});

test('guest delivery is private, priced by the store, retryable and trackable through dispatch', async () => {
  await db.collection('products').insertOne(product());
  await asAdmin('/admin/settings/company', { companyInfo: { deliveryFee: 20, memberDiscount: 10 } });
  const trackingCode = '1234567890abcdef'.repeat(2);
  const items = [{ id: 'spray-1', qty: 1 }];
  const delivery = {
    name: 'Guest',
    email: customer.data.user.email,
    phone: '0240000000',
    address: 'Test street',
  };
  const body = { items, trackingCode, delivery, expectedTotal: 143.45 };
  const order = await call('/orders/create', { body });
  assert.equal(order.status, 201);
  assert.equal(order.data.total, 143.45);
  const retry = await call('/orders/create', { body });
  assert.equal(retry.data.orderNumber, order.data.orderNumber);
  assert.equal((await asCustomer('/orders')).data.orders.length, 0);
  assert.equal((await call('/orders/track', { body: { code: 'a'.repeat(32) } })).status, 404);
  const saved = await db.collection('orders').findOne({ userId: null });
  for (const status of ['Confirmed', 'Processing', 'Ready', 'Out for delivery']) {
    const result = await asAdmin('/admin/orders/update-status', {
      orderId: saved._id,
      status,
      courier: 'Rider',
      eta: 'Tomorrow',
    });
    assert.equal(result.status, 200);
  }
  const tracked = await call('/orders/track', { body: { code: trackingCode } });
  assert.equal(tracked.data.order.courier, 'Rider');
  assert.equal(tracked.data.order.status, 'Out for delivery');
  assert.equal(tracked.data.order.customerEmail, undefined);
  assert.equal(tracked.data.order.deliveryAddress, undefined);
  assert.equal(tracked.data.order.history[0].by, undefined);
  assert.equal((await db.collection('products').findOne({ _id: 'spray-1' })).stock, 4);
  const member = await asCustomer('/orders/create', {
    items,
    delivery: { method: 'pickup', phone: delivery.phone },
  });
  assert.equal(member.data.total, 111.1);
});

test('member preview products stay restricted at both browse and checkout', async () => {
  await db.collection('products').insertOne({ ...product(), memberPreview: true });
  assert.equal((await call('/products')).data.products.length, 0);
  assert.equal((await asCustomer('/products')).data.products.length, 1);
  const items = [{ id: 'spray-1', qty: 1 }];
  const delivery = { name: 'Guest', email: 'shopper@example.com', phone: '0240000000', method: 'pickup' };
  const result = await call('/orders/create', { body: { items, delivery, trackingCode: 'b'.repeat(32) } });
  assert.equal(result.status, 409);
});

test('guest Paystack test checkout requires the original browser and quotes the delivery fee', async () => {
  await db.collection('products').insertOne(product());
  await asAdmin('/admin/settings/company', { companyInfo: { deliveryFee: 15, memberDiscount: 10 } });
  let quote;
  provider = async (url, options) => {
    if (url.endsWith('/initialize')) {
      quote = JSON.parse(options.body);
      return Response.json({
        status: true,
        data: { reference: quote.reference, authorization_url: 'https://checkout.paystack.com/example' },
      });
    }
    return Response.json({
      status: true,
      data: {
        ...quote,
        status: 'success',
        domain: 'test',
        customer: { email: quote.email },
      },
    });
  };
  const start = await call('/paystack/initialize', {
    body: {
      email: 'test@example.com',
      method: 'delivery',
      items: [{ id: 'spray-1', qty: 1 }],
    },
  });
  assert.equal(start.status, 200);
  assert.equal(quote.amount, 13845);
  const body = { reference: quote.reference };
  assert.equal((await call('/paystack/verify', { body })).status, 404);
  assert.equal((await call('/paystack/verify', { body, cookie: start.cookie })).status, 200);
});

test('admin uploads real raster images and creates inventory without exposing previews', async () => {
  const { default: sharp } = await import('sharp');
  const photo = (
    await sharp({ create: { width: 10, height: 10, channels: 3, background: 'white' } })
      .png()
      .toBuffer()
  ).toString('base64');
  assert.equal((await asCustomer('/admin/images', { photo })).status, 403);
  assert.equal((await asAdmin('/admin/images', { photo: 'bm90IGFuIGltYWdl' })).status, 400);
  const image = await asAdmin('/admin/images', { photo });
  assert.equal(image.status, 200);
  const saved = await asAdmin('/admin/products/create', {
    changes: { ...product(), size: '50 ml', memberPreview: true, images: [image.data.id] },
  });
  assert.equal(saved.status, 201);
  const url = baseUrl + '/api/photos/' + image.data.id;
  assert.equal((await fetch(url)).status, 404);
  const result = await fetch(url, { headers: { cookie: customer.cookie } });
  assert.equal(result.headers.get('content-type'), 'image/webp');
  assert.equal((await sharp(Buffer.from(await result.arrayBuffer())).metadata()).format, 'webp');
  assert.equal(
    (await asAdmin('/admin/products/archive', { productId: saved.data.id, password: 'bad password' })).status,
    403,
  );
});

test('two step setup invalidates sessions and rejects reused codes', async () => {
  const { TOTP, Secret } = await import('otpauth');
  const email = 'factor@example.com';
  const password = profile(email).password;
  const { cookie } = await register(email);
  const setup = await call('/auth/factor', { cookie, body: { password, action: 'begin' } });
  const otp = new TOTP({ secret: Secret.fromBase32(setup.data.secret) });
  const code = otp.generate();
  assert.equal((await call('/auth/factor', { cookie, body: { password, code } })).status, 200);
  assert.equal((await call('/auth/me', { cookie })).status, 401);
  assert.equal((await call('/auth/login', { body: { email, password } })).status, 401);
  assert.equal((await call('/auth/login', { body: { email, password, code } })).status, 401);
  await db.collection('users').updateOne({ email }, { $set: { lastStep: 0 } });
  const login = await call('/auth/login', { body: { email, password, code: otp.generate() } });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.factor, undefined);
  assert.equal((await call('/auth/logout-all', { cookie: login.cookie, body: {} })).status, 200);
  assert.equal((await call('/auth/me', { cookie: login.cookie })).status, 401);
});

test('promos and delivery prices are validated and member retries reserve once', async () => {
  await db.collection('products').insertOne(product());
  await asAdmin('/admin/settings/company', {
    companyInfo: {
      promoCode: 'LUXE',
      promoPercent: 20,
      memberDiscount: 5,
      zones: [{ name: 'Area', fee: 10 }],
    },
  });
  assert.equal((await call('/settings/company')).data.companyInfo.promoCode, undefined);
  const payload = {
    items: [{ id: 'spray-1', qty: 1 }],
    delivery: {
      zone: 'Area',
      promo: 'LUXE',
      phone: '0240000000',
      address: 'Example street',
      requestId: 'repeat',
    },
  };
  for (let i = 0; i < 2; i++) assert.equal((await asCustomer('/orders/create', payload)).data.total, 108.76);
  assert.equal((await db.collection('products').findOne({ _id: 'spray-1' })).stock, 4);
  assert.equal(
    (await asCustomer('/reviews', { productId: 'spray-1', rating: 5, body: 'Lovely' })).status,
    403,
  );
  await db.collection('orders').updateOne({}, { $set: { status: 'Delivered' } });
  assert.equal(
    (await asCustomer('/reviews', { productId: 'spray-1', rating: 5, body: 'Lovely' })).status,
    200,
  );
  assert.equal(
    (await asAdmin('/admin/team', { email: customer.data.user.email, role: 'admin' })).status,
    403,
  );
});

test('only abandoned online payments return reserved stock automatically', async () => {
  const { expirePayments } = await import('../lib/live.js');
  const { placeOrder } = await import('../lib/orders.js');
  await db.collection('products').insertOne(product());
  const shopper = await db.collection('users').findOne({ _id: customer.data.user.id });
  const items = [{ id: 'spray-1', qty: 1 }];
  await placeOrder({ db, client }, shopper, items, undefined, undefined, 123.45, 'CL-L-test');
  await placeOrder({ db, client }, shopper, items);
  await db.collection('orders').updateMany({}, { $set: { expiresAt: new Date(0) } });
  await expirePayments({ db, client });
  await expirePayments({ db, client });
  assert.equal((await db.collection('products').findOne({ _id: 'spray-1' })).stock, 4);
  assert.equal(await db.collection('orders').countDocuments({ status: 'Pending' }), 1);
});

test('limits repeated guest checkout attempts', async () => {
  for (let n = 0; n < 12; n++) await call('/orders/create', { body: {} });
  assert.equal((await call('/orders/create', { body: {} })).status, 429);
});

test('single-use password reset revokes every browser session',async()=>{
  const {createHash,randomUUID}=await import('node:crypto');
  const email='recovery@example.com';
  const {cookie}=await register(email);
  const token=randomUUID();
  await db.collection('users').updateOne({email},{$set:{reset:{
    digest:createHash('sha256').update(token).digest('hex'),expires:new Date(Date.now()+60000)
  }}});
  const body={kind:'reset',token,password:randomUUID()};
  assert.equal((await call('/auth/redeem',{body})).status,200);
  assert.equal((await call('/auth/redeem',{body})).status,400);
  assert.equal((await call('/auth/me',{cookie})).status,401);
});

test('simulated live checkout verifies amount and records payment only once',async (t)=>{
  const {startLive,settle}=await import('../lib/live.js');
  const {randomUUID}=await import('node:crypto');
  const previous={...process.env};
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original; for(const key of ['PAYSTACK_MODE','PAYSTACK_SECRET_KEY','APP_ORIGIN']) {
    if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];
  }});
  let verified=0;
  globalThis.fetch=async(url,options)=>{
    if(url.endsWith('/initialize')){
      const body=JSON.parse(options.body);
      return Response.json({status:true,data:{reference:body.reference,authorization_url:'https://checkout.paystack.com/mock'}});
    }
    verified++;
    return Response.json({status:true,data:{status:'success',domain:'live',currency:'GHS',amount:verified===1?1:12345,
      customer:{email:customer.data.user.email},reference:url.split('/').at(-1)}});
  };
  Object.assign(process.env,{PAYSTACK_MODE:'live',PAYSTACK_SECRET_KEY:'sk_live_'+randomUUID(),APP_ORIGIN:'https://store.example.com'});
  await db.collection('products').insertOne(product());
  const user=await db.collection('users').findOne({_id:customer.data.user.id});
  const body={items:[{id:'spray-1',qty:1}],delivery:{requestId:randomUUID(),method:'pickup',phone:'0240000000'},expectedTotal:123.45};
  const {reference}=await startLive({client,db},user,{body},{});
  await assert.rejects(settle(db,reference,'another-customer'),{status:404});
  await assert.rejects(settle(db,reference,user._id),{status:409});
  assert.equal((await settle(db,reference,user._id)).paymentStatus,'Paid');
  assert.equal((await settle(db,reference)).paymentStatus,'Paid');
  assert.equal(verified,2);
});
