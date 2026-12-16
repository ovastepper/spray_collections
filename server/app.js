import {
  securityRoutes,
  verifyFactor,
  throttle,
  notify,
  confirmPassword,
  mailReady,
} from './lib/security.js';
import { storeRoutes, checkImages, restock } from './lib/store.js';
import { liveEnabled, paymentRoutes, settle, startLive, expirePayments } from './lib/live.js';
import express from 'express';
import bcrypt from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { getDatabase } from './lib/database.js';
import {
  createSession,
  deleteSession,
  guestPaymentId,
  optionalUser,
  limitAuthAttempts,
  publicUser,
  requireAdmin,
  requireUser,
} from './lib/auth.js';
import {
  companySettings,
  emailAddress,
  fail,
  passwordValue,
  productChanges,
  text,
} from './lib/validation.js';
import { guestOrderId, placeOrder, updateOrderStatus } from './lib/orders.js';
import { seedCatalog } from './lib/catalog.js';
import { testGateway } from './lib/paystack.js';

const documentJson = ({ _id, ...data }) => ({ ...data, id: _id });

export const createApp = ({
  database = getDatabase,
  gateway = testGateway(process.env.PAYSTACK_SECRET_KEY),
} = {}) => {
  const app = express();
  app.disable('x-powered-by');
  app.post('/api/paystack/webhook', express.raw({ type: 'application/json' }), async (request, response) => {
    gateway.authenticate(request.body, request.get('x-paystack-signature'));
    const event = JSON.parse(request.body.toString('utf8'));
    if (
      liveEnabled() &&
      ['refund.processed', 'refund.failed'].includes(event.event) &&
      Number.isSafeInteger(event.data?.id)
    ) {
      const { db } = await database();
      await db
        .collection('orders')
        .updateOne(
          { refundId: event.data.id, paymentStatus: 'Refund pending' },
          { $set: { paymentStatus: event.event === 'refund.processed' ? 'Refunded' : 'Refund failed' } },
        );
    }
    if (event.event === 'charge.success' && event.data?.reference?.startsWith('CL-')) {
      const { db } = await database();
      if (event.data.reference.startsWith('CL-L-') && liveEnabled()) await settle(db, event.data.reference);
      else await gateway.verify(db, event.data.reference);
    }
    response.json({ success: true });
  });
  app.use('/api', (request, response, next) => {
    response.set('Cache-Control', 'no-store');
    response.set('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      // JSON-only writes plus origin checks protect cookie-authenticated requests from CSRF.
      if (!request.is('application/json')) fail(415, 'Send requests as application/json.');
      const origin = request.get('origin');
      const expected =
        process.env.APP_ORIGIN ||
        `${process.env.VERCEL ? 'https' : request.protocol}://${request.get('host')}`;
      if (request.get('sec-fetch-site') === 'cross-site' || (origin && origin !== expected)) {
        fail(403, 'This request origin is not allowed.');
      }
    }
    next();
  });
  app.use('/api', throttle(database));
  app.use('/api/admin', (req, res, next) => {
    if (req.method === 'POST') {
      const sendJson = res.json.bind(res);
      res.json = async (data) => {
        if (!res.locals.actor || res.statusCode >= 400 || req.originalUrl.endsWith('/seed'))
          return sendJson(data);
        try {
          const { db } = await database();
          await db.collection('audit').insertOne({
            actor: res.locals.actor,
            at: new Date(),
            action: req.originalUrl.split('?')[0],
            target: String(
              req.body?.productId ||
                req.body?.orderId ||
                req.body?.id ||
                req.body?.changes?.name ||
                req.body?.email ||
                '',
            ).slice(0, 200),
          });
        } catch {
          console.error('Audit write failed');
        }
        return sendJson(data);
      };
    }
    next();
  });
  app.use('/api/admin/images', express.json({ limit: '3400kb' }));
  app.use(express.json({ limit: '1mb' }));
  securityRoutes(app, database);
  storeRoutes(app, database);
  paymentRoutes(app, database);

  app.post('/api/paystack/initialize', async (request, response) => {
    const connection = await database();
    const { db } = connection;
    if (liveEnabled())
      return response.json({
        success: true,
        ...(await startLive(connection, await optionalUser(db, request), request, response)),
      });
    const user = (await optionalUser(db, request)) || {
      _id: guestPaymentId(request, response),
      guest: true,
      email: emailAddress(request.body?.email),
    };
    const origin =
      process.env.APP_ORIGIN ||
      (process.env.VERCEL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:5173');
    const result = await gateway.start(
      db,
      user,
      request.body?.items,
      origin,
      request.body?.method,
      request.body?.expectedTotal,
      request.body?.delivery,
    );
    response.json({ success: true, ...result });
  });

  app.post('/api/paystack/verify', async (request, response) => {
    const { db } = await database();
    const user = await optionalUser(db, request);
    const owner = user?._id || guestPaymentId(request, response);
    const result = liveEnabled()
      ? await settle(db, request.body?.reference, owner)
      : await gateway.verify(db, request.body?.reference, owner);
    response.json({ success: true, ...result });
  });

  app.get('/api/health', async (_request, response) => {
    const { db } = await database();
    await db.command({ ping: 1 });
    response.json({ success: true, status: 'ok', database: 'connected' });
  });

  app.post('/api/auth/register', async (request, response) => {
    const body = request.body || {};
    const email = emailAddress(body.email);
    const password = passwordValue(body.password);
    const profile = {
      middleName: text(body.middleName, 'Middle name', { optional: true }),
      country: text(body.country, 'Country', { optional: true }),
      address: text(body.address, 'Address', { optional: true }),
      phone: text(body.phone, 'Phone number', { optional: true, max: 50 }),
    };
    if (body.fullName !== undefined) {
      const [firstName, ...lastName] = text(body.fullName, 'Full name', { max: 150 }).split(/\s+/);
      profile.firstName = firstName;
      profile.lastName = lastName.join(' ');
    } else {
      profile.firstName = text(body.firstName, 'First name');
      profile.lastName = text(body.lastName, 'Last name', { optional: true });
    }
    const { db } = await database();
    await limitAuthAttempts(db, request, email);
    const user = {
      _id: randomUUID(),
      ...profile,
      email,
      passwordHash: await bcrypt.hash(password, 12),
      role: 'customer',
      createdAt: new Date(),
    };
    try {
      await db.collection('users').insertOne(user);
    } catch (error) {
      if (error.code === 11000) fail(409, 'An account already exists for this email.');
      throw error;
    }
    await createSession(db, request, response, user._id);
    response.status(201).json({ success: true, user: publicUser(user) });
  });

  app.post('/api/auth/login', async (request, response) => {
    const email = emailAddress(request.body?.email);
    const password = passwordValue(request.body?.password);
    const { db } = await database();
    await limitAuthAttempts(db, request, email);
    const user = await db.collection('users').findOne({ email });
    // Unknown-account attempts perform the same expensive comparison work.
    const hash = user?.passwordHash || '$2b$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW';
    const matches = await bcrypt.compare(password, hash);
    if (!user || !matches) fail(401, 'Invalid email or password.');
    await verifyFactor(db, user, request.body.code);
    await createSession(db, request, response, user._id);
    response.json({ success: true, user: publicUser(user) });
  });

  app.get('/api/auth/me', async (request, response) => {
    const { db } = await database();
    response.json({ success: true, user: publicUser(await requireUser(db, request)) });
  });

  app.post('/api/auth/logout', async (request, response) => {
    const { db } = await database();
    await deleteSession(db, request, response);
    response.json({ success: true });
  });

  app.get('/api/products', async (request, response) => {
    const { db } = await database();
    if (liveEnabled()) await expirePayments(await database());
    const member = await optionalUser(db, request);
    const filter = { archived: { $ne: true } };
    if (!member) filter.memberPreview = { $ne: true };
    const products = await db.collection('products').find(filter).sort({ sortIndex: 1, _id: 1 }).toArray();
    const ratings = await db
      .collection('reviews')
      .aggregate([{ $group: { _id: '$productId', rating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } }])
      .toArray();
    const byProduct = new Map(ratings.map(({ _id, ...data }) => [_id, data]));
    response.json({
      success: true,
      products: products.map((p) => ({ ...documentJson(p), ...byProduct.get(p._id) })),
    });
  });

  app.get('/api/settings/company', async (_request, response) => {
    const { db } = await database();
    const company = await db.collection('settings').findOne({ _id: 'company' });
    const info = company ? companySettings(company) : {};
    if (info.promoCode && (await optionalUser(db, _request))?.role !== 'admin') delete info.promoCode;
    response.json({
      success: true,
      companyInfo: info,
      paystackLive: !!liveEnabled(),
      mailReady: mailReady(),
      paystackTest: Boolean(process.env.PAYSTACK_SECRET_KEY?.startsWith('sk_test_')),
    });
  });

  app.post('/api/admin/settings/company', async (request, response) => {
    const { db } = await database();
    await requireAdmin(db, request);
    const changes = companySettings(request.body?.companyInfo);
    await db.collection('settings').updateOne({ _id: 'company' }, { $set: changes }, { upsert: true });
    response.json({ success: true });
  });

  app.get('/api/orders', async (request, response) => {
    const { db } = await database();
    const user = await requireUser(db, request);
    const query = user.role === 'admin' ? {} : { userId: user._id };
    const orders = await db
      .collection('orders')
      .find(query, { projection: { paymentOwner: 0 } })
      .sort({ createdAt: -1, _id: -1 })
      .toArray();
    response.json({ success: true, orders: orders.map(documentJson) });
  });

  app.post('/api/orders/create', async (request, response) => {
    const connection = await database();
    const { items, delivery, trackingCode, expectedTotal } = request.body || {};
    const user =
      trackingCode === undefined
        ? await requireUser(connection.db, request)
        : {
            guest: true,
            _id: null,
            firstName: text(delivery?.name, 'Name', { max: 150 }),
            email: emailAddress(delivery?.email),
          };
    const result = await placeOrder(connection, user, items, delivery, trackingCode, expectedTotal);
    if (!result.repeated && (!user.guest ? user.verified : true)) {
      await notify(
        user.email,
        'Cianelle Luxe order ' + result.orderNumber,
        'Order received. GHS ' +
          result.total.toFixed(2) +
          (user.guest ? '\nPrivate tracking link ' + process.env.APP_ORIGIN + '/track#' + trackingCode : ''),
      ).catch(() => console.error('Confirmation delivery failed'));
    }
    response.status(201).json({ success: true, ...result });
  });

  app.post('/api/orders/track', async (request, response) => {
    const id = guestOrderId(request.body?.code);
    const { db } = await database();
    const order = await db.collection('orders').findOne({ _id: id, userId: null });
    if (!order) fail(404, 'No order found. Check the tracking code.');
    const { orderNumber, status, method, total, shipping, courier, eta, updatedAt } = order;
    response.json({
      success: true,
      order: {
        orderNumber,
        status,
        method,
        total,
        shipping,
        courier,
        eta,
        updatedAt,
        riderPhone: order.riderPhone,
        paymentStatus: order.paymentStatus,
        pickupAddress: method === 'pickup' ? order.deliveryAddress : undefined,
        history: order.statusHistory.map(({ status, at }) => ({ status, at })),
      },
    });
  });

  app.post('/api/admin/orders/update-status', async (request, response) => {
    const connection = await database();
    const admin = await requireAdmin(connection.db, request);
    await updateOrderStatus(connection, admin, request.body || {});
    response.json({ success: true });
  });

  app.post('/api/admin/products/update', async (request, response) => {
    const { db } = await database();
    await requireAdmin(db, request);
    const id = text(request.body?.productId, 'Product ID');
    const changes = productChanges(request.body?.changes);
    await checkImages(db, changes);
    const result = await db.collection('products').updateOne(
      { _id: id, archived: { $ne: true } },
      {
        $set: { ...changes, updatedAt: new Date() },
      },
    );
    if (!result.matchedCount) fail(404, 'Product not found.');
    if (changes.available || changes.stock > 0) await restock(db, id);
    response.json({ success: true });
  });

  app.post('/api/admin/products/archive', async (request, response) => {
    const { db } = await database();
    await confirmPassword(await requireAdmin(db, request), request.body.password);
    const id = text(request.body?.productId, 'Product ID');
    const result = await db.collection('products').updateOne(
      { _id: id },
      {
        $set: { archived: true, available: false, updatedAt: new Date() },
      },
    );
    if (!result.matchedCount) fail(404, 'Product not found.');
    response.json({ success: true });
  });

  app.post('/api/admin/catalog/seed', async (request, response) => {
    const connection = await database();
    await requireAdmin(connection.db, request);
    response.json({ success: true, ...(await seedCatalog(connection, request.body || {})) });
  });

  app.use((_request, response) =>
    response.status(404).json({ success: false, message: 'API endpoint not found.' }),
  );
  // Express requires all four arguments for error middleware.
  // eslint-disable-next-line no-unused-vars
  app.use((error, _request, response, _next) => {
    const status = error.status || 500;
    if (status >= 500) console.error('API request failed:', error.name, error.code || '');
    response.status(status).json({
      success: false,
      message:
        status === 503
          ? 'Service temporarily unavailable. Please contact the store.'
          : status < 500
            ? error.message
            : 'The server could not complete this request.',
    });
  });
  return app;
};

export default createApp();
