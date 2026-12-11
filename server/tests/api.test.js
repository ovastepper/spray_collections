import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import bcrypt from 'bcrypt';
import { createApp } from '../app.js';
import { initializeIndexes } from '../lib/database.js';

let replicaSet;
let client;
let db;
let server;
let baseUrl;
let customer;
let otherCustomer;
let admin;

const profile = (email) => ({
  firstName: 'Ada', middleName: '', lastName: 'Lovelace', email,
  password: ' correct horse ', country: 'Ghana', address: 'Kumasi', phone: '0240000000',
});
const product = (id = 'spray-1', stock = 5) => ({
  _id: id, name: id, category: 'Body Sprays', slug: 'body-sprays', price: 123.45,
  stock, trackInventory: true, available: true, archived: false,
});
const call = async (path, { body, cookie, headers = {}, method } = {}) => {
  const response = await fetch(`${baseUrl}/api${path}`, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { Cookie: cookie } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0], headers: response.headers };
};
const register = (email, changes = {}) => call('/auth/register', { body: { ...profile(email), ...changes } });
const asCustomer = (path, body) => call(path, { body, cookie: customer.cookie });
const asAdmin = (path, body) => call(path, { body, cookie: admin.cookie });

before(async () => {
  replicaSet = await MongoMemoryReplSet.create({
    binary: { downloadDir: fileURLToPath(new URL('../../node_modules/.cache/mongodb-memory-server', import.meta.url)) },
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  client = await new MongoClient(replicaSet.getUri()).connect();
  db = client.db('migration_tests');
  await initializeIndexes(db);
  server = createApp({ database: async () => ({ client, db }) }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  customer = await register('customer@example.com');
  otherCustomer = await register('other@example.com');
  admin = await register('admin@example.com');
  assert.equal(customer.status, 201);
  assert.equal(admin.status, 201);
  await db.collection('users').updateOne({ _id: admin.data.user.id }, { $set: { role: 'admin' } });
}, { timeout: 180000 });

beforeEach(async () => {
  for (const collection of ['products', 'orders', 'settings', 'meta']) await db.collection(collection).deleteMany({});
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await client?.close();
  await replicaSet?.stop();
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
  const bad = await call('/auth/login', { body: { email: 'customer@example.com', password: 'correct horse' } });
  assert.equal(bad.status, 401);
  const result = await call('/auth/login', { body: { email: ' CUSTOMER@EXAMPLE.COM ', password: profile('').password } });
  assert.equal(result.status, 200);
  assert.equal((await call('/auth/me', { cookie: result.cookie })).data.user.id, customer.data.user.id);
  const token = result.cookie.split('=')[1];
  assert.equal(await db.collection('sessions').countDocuments({ _id: token }), 0);
  assert.equal((await call('/auth/logout', { body: {}, cookie: result.cookie })).status, 200);
  assert.equal((await call('/auth/me', { cookie: result.cookie })).status, 401);
});

test('a three-field signup collects and saves delivery details only with an order', async () => {
  const email = 'new-shopper@example.com';
  const signup = await call('/auth/register', { body: { fullName: 'Ama', email, password: 'sample password' } });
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
  await db.collection('sessions').updateMany({ userId: result.data.user.id }, { $set: { expiresAt: new Date(0) } });
  assert.equal((await call('/auth/me', { cookie: result.cookie })).status, 401);
  assert.equal((await call('/auth/me', { cookie: `cianelle_session=${'a'.repeat(64)}` })).status, 401);
});

test('validation rejects bcrypt truncation, malformed input and non-JSON/cross-origin writes', async () => {
  assert.equal((await register('long@example.com', { password: 'é'.repeat(37) })).status, 400);
  assert.equal((await register('short@example.com', { password: 'short' })).status, 400);
  assert.equal((await register({ $ne: '' })).status, 400);
  assert.equal((await call('/auth/login', { body: profile('customer@example.com'), headers: { Origin: 'https://untrusted.example' } })).status, 403);
  assert.equal((await call('/auth/logout', { body: {}, headers: { 'Content-Type': 'text/plain' } })).status, 415);
});

test('protected endpoints require a session and the current database admin role', async () => {
  assert.equal((await call('/orders')).status, 401);
  const payload = { productId: 'spray-1', changes: { price: 1 } };
  assert.equal((await asCustomer('/admin/products/update', payload)).status, 403);
  assert.equal((await asCustomer('/admin/settings/company', { companyInfo: { name: 'Changed' } })).status, 403);
  await db.collection('users').updateOne({ _id: admin.data.user.id }, { $set: { role: 'customer' } });
  assert.equal((await asAdmin('/admin/products/update', payload)).status, 403);
  await db.collection('users').updateOne({ _id: admin.data.user.id }, { $set: { role: 'admin' } });
});

test('checkout uses database prices, combines duplicate items and hides other customers orders', async () => {
  await db.collection('products').insertOne(product());
  const result = await asCustomer('/orders/create', { items: [{ id: 'spray-1', qty: 1, price: 0 }, { id: 'spray-1', qty: 1 }], total: 0 });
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
  const result = await asCustomer('/orders/create', { items: [{ id: 'first', qty: 2 }, { id: 'second', qty: 2 }] });
  assert.equal(result.status, 409);
  assert.equal((await db.collection('products').findOne({ _id: 'first' })).stock, 5);
  assert.equal(await db.collection('orders').countDocuments(), 0);
});

test('concurrent checkout cannot oversell the final unit', async () => {
  await db.collection('products').insertOne(product('last-unit', 1));
  const results = await Promise.all([1, 2].map(() => asCustomer('/orders/create', { items: [{ id: 'last-unit', qty: 1 }] })));
  assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
  assert.equal((await db.collection('products').findOne({ _id: 'last-unit' })).stock, 0);
  assert.equal(await db.collection('orders').countDocuments(), 1);
});

test('cancellation restores reserved inventory once and leaves archived products unavailable', async () => {
  await db.collection('products').insertOne(product());
  const result = await asCustomer('/orders/create', { items: [{ id: 'spray-1', qty: 2 }] });
  const orderId = result.data.orderId;
  assert.equal((await asAdmin('/admin/orders/update-status', { orderId, status: 'Delivered' })).status, 409);
  await asAdmin('/admin/products/archive', { productId: 'spray-1' });
  const cancellations = await Promise.all([1, 2].map(() => asAdmin('/admin/orders/update-status', { orderId, status: 'Cancelled' })));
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
  assert.equal((await asAdmin('/admin/orders/update-status', { orderId: result.data.orderId, status: 'Cancelled' })).status, 200);
  assert.equal((await db.collection('products').findOne({ _id: 'untracked' })).stock, 0);
});

test('invalid cart quantities and operator-shaped IDs cannot reach database writes', async () => {
  for (const items of [[], [{ id: 'spray-1', qty: -1 }], [{ id: { $ne: '' }, qty: 1 }], [{ id: 'spray-1', qty: 15 }, { id: 'spray-1', qty: 10 }]]) {
    assert.equal((await asCustomer('/orders/create', { items })).status, 400);
  }
});

test('catalogue seed is idempotent and preserves existing inventory and settings', async () => {
  const { _id, ...data } = product();
  const payload = { products: [{ id: _id, ...data }], companyInfo: { name: 'Original store' } };
  assert.equal((await asAdmin('/admin/catalog/seed', payload)).data.seeded, true);
  await asAdmin('/admin/products/update', { productId: _id, changes: { stock: 2, price: 50 } });
  await asAdmin('/admin/settings/company', { companyInfo: { name: 'Updated store', passwordHash: 'ignored' } });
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
  assert.deepEqual(results.map((result) => result.status), [200, 200]);
  assert.deepEqual(results.map((result) => result.data.seeded).sort(), [false, true]);
  assert.equal((await db.collection('products').findOne({ _id })).stock, 5);
});

test('product updates validate values and public catalogue stays empty after archiving everything', async () => {
  await db.collection('products').insertOne(product());
  for (const changes of [{ stock: 1.5 }, { price: -1 }, { available: { $ne: false } }]) {
    assert.equal((await asAdmin('/admin/products/update', { productId: 'spray-1', changes })).status, 400);
  }
  assert.equal((await asAdmin('/admin/products/archive', { productId: 'spray-1' })).status, 200);
  assert.deepEqual((await call('/products')).data.products, []);
});

test('rate limits persist across requests in MongoDB', async () => {
  const results = [];
  for (let attempt = 0; attempt < 16; attempt += 1) {
    results.push(await call('/auth/login', { body: { email: 'limited@example.com', password: 'wrong-password' } }));
  }
  assert.equal(results[0].status, 401);
  assert.equal(results.at(-1).status, 429);
});
