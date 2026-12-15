import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { TOTP, Secret } from 'otpauth';
import { emailAddress, fail, passwordValue, text } from './validation.js';
import { requireUser, requireAdmin, deleteSession, limitAuthAttempts } from './auth.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const minute = 60000;
export const isOwner = (user) =>
  user.role === 'admin' &&
  !!user._id &&
  user.email === process.env.OWNER_EMAIL?.toLowerCase() &&
  (process.env.OWNER_USER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .includes(user._id);
export const mailReady = () =>
  Boolean(
    process.env.RESEND_API_KEY && process.env.MAIL_FROM && process.env.APP_ORIGIN?.startsWith('https://'),
  );
export async function notify(to, subject, message) {
  if (!mailReady()) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to: [to], subject, text: message }),
  });
  if (!response.ok) fail(502, 'Message could not be sent.');
  return true;
}
export function throttle(database) {
  const limits = {
    '/orders/create': 12,
    '/orders/track': 120,
    '/paystack/initialize': 12,
    '/paystack/verify': 45,
    '/auth/link': 6,
    '/auth/redeem': 10,
    '/reviews': 8,
    '/alerts': 8,
    '/admin/images': 40,
    '/auth/factor': 10,
    '/admin/team': 10,
    '/admin/products/archive': 30,
    '/admin/refund': 6,
    '/promo': 20,
  };
  return async (req, res, next) => {
    const path = req.path.toLowerCase().replace(/\/+$/, '');
    if (req.method !== 'POST' || !Object.hasOwn(limits, path)) return next();
    const { db } = await database();
    const ip = (process.env.VERCEL && req.get('x-vercel-forwarded-for')) || req.ip;
    const bucket = Math.floor(Date.now() / (10 * minute));
    const counter = await db
      .collection('authAttempts')
      .findOneAndUpdate(
        { _id: hash([path, ip, bucket].join('|')) },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * 10 * minute) } },
        { upsert: true, returnDocument: 'after' },
      );
    if (counter.count > limits[path]) fail(429, 'Too many requests. Please try again in ten minutes.');
    next();
  };
}
export async function confirmPassword(user, password) {
  if (!(await bcrypt.compare(passwordValue(password), user.passwordHash)))
    fail(403, 'Confirm your current password.');
}
function counter(secret, token) {
  const otp = new TOTP({ secret: Secret.fromBase32(secret) });
  const delta = typeof token === 'string' ? otp.validate({ token, window: 1 }) : null;
  if (delta === null) fail(401, 'Enter a fresh six-digit code from your authenticator.');
  return Math.floor(Date.now() / 30000) + delta;
}
export async function verifyFactor(db, user, token) {
  if (!user.factor) return;
  const step = counter(user.factor, token);
  const updated = await db
    .collection('users')
    .updateOne({ _id: user._id, factor: user.factor, lastStep: { $lt: step } }, { $set: { lastStep: step } });
  if (!updated.modifiedCount) fail(401, 'Wait for the next authenticator code.');
}
export function securityRoutes(app, database) {
  app.post('/api/auth/logout-all', async (req, res) => {
    const { db } = await database();
    const user = await requireUser(db, req);
    await db.collection('sessions').deleteMany({ userId: user._id });
    await deleteSession(db, req, res);
    res.json({ success: true });
  });
  app.post('/api/auth/factor', async (req, res) => {
    const { db } = await database();
    const user = await requireUser(db, req);
    await confirmPassword(user, req.body.password);
    const users = db.collection('users');
    if (user.factor) {
      if (req.body.action !== 'disable') fail(409, 'Authenticator is already enabled.');
      await verifyFactor(db, user, req.body.code);
      await users.updateOne({ _id: user._id }, { $unset: { factor: '', lastStep: '' } });
    } else if (req.body.action === 'begin') {
      const secret = new Secret({ size: 20 }).base32;
      await users.updateOne(
        { _id: user._id },
        { $set: { pendingFactor: secret, factorUntil: new Date(Date.now() + 10 * minute) } },
      );
      return res.json({ success: true, secret });
    } else {
      if (!user.pendingFactor || user.factorUntil < new Date()) fail(400, 'Start setup again.');
      const lastStep = counter(user.pendingFactor, req.body.code);
      const result = await users.updateOne(
        { _id: user._id, pendingFactor: user.pendingFactor },
        { $set: { factor: user.pendingFactor, lastStep }, $unset: { pendingFactor: '', factorUntil: '' } },
      );
      if (!result.modifiedCount) fail(409, 'Start setup again.');
    }
    await db.collection('sessions').deleteMany({ userId: user._id });
    res.json({ success: true });
  });
  app.post('/api/auth/link', async (req, res) => {
    if (!mailReady()) fail(503, 'Email delivery is not configured. Contact the store for help.');
    const { db } = await database();
    const verify = req.body.kind === 'verify';
    const email = verify ? (await requireUser(db, req)).email : emailAddress(req.body.email);
    await limitAuthAttempts(db, req, email);
    const token = randomBytes(32).toString('hex');
    const kind = verify ? 'verify' : 'reset';
    const result = await db.collection('users').updateOne(
      { email },
      {
        $set: {
          [kind]: { digest: hash(token), expires: new Date(Date.now() + 20 * minute) },
        },
      },
    );
    if (result.matchedCount)
      await notify(
        email,
        verify ? 'Verify your Cianelle Luxe email' : 'Reset your Cianelle Luxe password',
        'Open this private link within 20 minutes. Ignore this email if you did not request it.\n' +
          new URL('/account/' + kind + '#' + token, process.env.APP_ORIGIN),
      ).catch(() => console.error('Account email delivery failed'));
    res.json({ success: true });
  });
  app.post('/api/auth/redeem', async (req, res) => {
    const { db } = await database();
    const kind = req.body.kind === 'verify' ? 'verify' : 'reset';
    const criteria = {
      [kind + '.digest']: hash(text(req.body.token, 'Link')),
      [kind + '.expires']: { $gt: new Date() },
    };
    const changes =
      kind === 'verify'
        ? { verified: true }
        : { passwordHash: await bcrypt.hash(passwordValue(req.body.password), 12) };
    const user = await db
      .collection('users')
      .findOneAndUpdate(criteria, { $set: changes, $unset: { [kind]: '' } });
    if (!user) fail(400, 'Link expired or already used.');
    if (kind === 'reset') await db.collection('sessions').deleteMany({ userId: user._id });
    res.json({ success: true });
  });
  app.get('/api/admin/people', async (req, res) => {
    const { db } = await database();
    const admin = await requireAdmin(db, req);
    const people = await db
      .collection('users')
      .find({}, { projection: { email: 1, firstName: 1, lastName: 1, role: 1, verified: 1 } })
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();
    const events = await db.collection('audit').find().sort({ at: -1 }).limit(100).toArray();
    res.json({ success: true, people, events, owner: isOwner(admin) });
  });
  app.post('/api/admin/team', async (req, res) => {
    const { db } = await database();
    const admin = await requireAdmin(db, req);
    if (!isOwner(admin)) fail(403, 'Only a configured owner can change access.');
    await confirmPassword(admin, req.body.password);
    const users = db.collection('users');
    const target = await users.findOne({ email: emailAddress(req.body.email) });
    if (!target || isOwner(target) || target._id === admin._id)
      fail(409, 'Account unavailable for this change.');
    if (!['admin','customer'].includes(req.body.role)) fail(400,'Choose a role.');
    const role = req.body.role;
    if (role === 'admin' && !target.verified) fail(409, 'Verify the account email first.');
    await db.collection('sessions').deleteMany({ userId: target._id });
    await users.updateOne({ _id: target._id }, { $set: { role, sessionsAfter: new Date() } });
    res.json({ success: true });
  });
}
