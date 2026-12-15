import { createHash, randomBytes } from 'node:crypto';
import { fail } from './validation.js';

const cookieName = 'cianelle_session';
const lifetimeMs = 7 * 24 * 60 * 60 * 1000;
const digest = (value) => createHash('sha256').update(value).digest('hex');

export const publicUser = (user) => ({
  id: user._id, verified: !!user.verified, factorEnabled: !!user.factor,
  email: user.email,
  firstName: user.firstName,
  middleName: user.middleName || '',
  lastName: user.lastName,
  country: user.country,
  address: user.address,
  phone: user.phone,
  role: user.role === 'admin' ? 'admin' : 'customer',
  createdAt: user.createdAt,
});

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
  sameSite: 'lax',
  path: '/api',
});

const sessionHash = (request) => {
  const cookie = (request.headers.cookie || '').split(';')
    .map((value) => value.trim()).find((value) => value.startsWith(`${cookieName}=`));
  const token = cookie?.slice(cookieName.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? digest(token) : null;
};

export const createSession = async (db, request, response, userId) => {
  const previous = sessionHash(request);
  if (previous) await db.collection('sessions').deleteOne({ _id: previous });
  const token = randomBytes(32).toString('hex');
  await db.collection('sessions').insertOne({
    _id: digest(token), userId, createdAt: new Date(), expiresAt: new Date(Date.now() + lifetimeMs),
  });
  response.cookie(cookieName, token, { ...cookieOptions(), maxAge: lifetimeMs });
};

export const deleteSession = async (db, request, response) => {
  const hash = sessionHash(request);
  if (hash) await db.collection('sessions').deleteOne({ _id: hash });
  response.clearCookie(cookieName, cookieOptions());
};

export const requireUser = async (db, request) => {
  const hash = sessionHash(request);
  if (!hash) fail(401, 'Sign in before continuing.');
  const session = await db.collection('sessions').findOne({ _id: hash, expiresAt: { $gt: new Date() } });
  const user = session && await db.collection('users').findOne({ _id: session.userId });
  if (user?.sessionsAfter && session.createdAt <= user.sessionsAfter) fail(401,'Please sign in again.');
  if (!user) fail(401, 'Your session has expired. Please sign in again.');
  if (request.res) request.res.locals.actor=user.email;
  return user;
};

export const requireAdmin = async (db, request) => {
  const user = await requireUser(db, request);
  if (user.role !== 'admin') fail(403, 'Administrator access is required.');
  return user;
};

export const limitAuthAttempts = async (db, request, email) => {
  const windowMs = 15 * 60 * 1000;
  const window = Math.floor(Date.now() / windowMs);
  const ip = process.env.VERCEL ? request.get('x-vercel-forwarded-for') || request.ip : request.ip;
  for (const [scope, identity, limit] of [['ip', ip, 50], ['email', email, 15]]) {
    const attempt = await db.collection('authAttempts').findOneAndUpdate(
      { _id: digest(`${scope}:${identity}:${window}`) },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 1) * windowMs) } },
      { upsert: true, returnDocument: 'after' },
    );
    if (attempt.count > limit) fail(429, 'Too many attempts. Please wait 15 minutes and try again.');
  }
};

export async function optionalUser(db, request) {
  try {
    return await requireUser(db, request);
  } catch (error) {
    if (error.status === 401) return null;
    throw error;
  }
}

export function guestPaymentId(request, response) {
  const cookie = request.headers.cookie?.match(/(?:^|;\s*)payment_guest=([a-f0-9]{64})(?:;|$)/)?.[1];
  const token = cookie || randomBytes(32).toString('hex');
  if (!cookie) response.cookie('payment_guest', token, { ...cookieOptions(), maxAge: lifetimeMs });
  return 'guest-' + digest(token);
}
