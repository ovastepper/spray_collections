import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { requireAdmin, requireUser, optionalUser } from './auth.js';
import { fail, text, productChanges, emailAddress } from './validation.js';
import { notify, mailReady } from './security.js';

export async function checkImages(db, product) {
  if (!product.images) return;
  if (
    (await db.collection('images').countDocuments({ _id: { $in: product.images } })) !== product.images.length
  )
    fail(400, 'Upload the product photos first.');
}

export async function restock(db, id) {
  if (!mailReady()) return;
  const product = await db
    .collection('products')
    .findOne({ _id: id, available: true, archived: { $ne: true }, memberPreview: { $ne: true } });
  if (!product) return;
  const alerts = db.collection('alerts');
  const batch = await alerts.find({ productId: id }).limit(10).toArray();
  await Promise.allSettled(
    batch.map(async (alert) => {
      await notify(
        alert.email,
        'Back in stock at Cianelle Luxe',
        product.name +
          ' is available again. ' +
          process.env.APP_ORIGIN +
          '/product/' +
          encodeURIComponent(id),
      );
      await alerts.deleteOne({ _id: alert._id });
    }),
  );
}

export function storeRoutes(app, database) {
  app.post('/api/admin/images', async (req, res) => {
    const { db } = await database();
    await requireAdmin(db, req);
    const encoded = text(req.body.photo, 'Photo', { max: 3300000 });
    let bytes;
    try {
      const image = sharp(Buffer.from(encoded, 'base64'), { limitInputPixels: 20000000, failOn: 'error' });
      const meta = await image.metadata();
      if (!['jpeg', 'png', 'webp'].includes(meta.format) || meta.pages > 1) throw Error();
      bytes = await image
        .rotate()
        .resize(1200, 1500, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      fail(400, 'Choose a valid JPEG, PNG or WebP photo up to 20 megapixels.');
    }
    const id = randomUUID();
    await db.collection('images').insertOne({ _id: id, bytes, createdAt: new Date() });
    res.json({ success: true, id });
  });
  app.get('/api/photos/:id', async (req, res) => {
    const { db } = await database();
    const product = await db
      .collection('products')
      .findOne({ images: req.params.id, archived: { $ne: true } });
    if (!product || (product.memberPreview && !(await optionalUser(db, req))))
      fail(404, 'Photo unavailable.');
    const image = await db.collection('images').findOne({ _id: req.params.id });
    if (!image) fail(404, 'Photo unavailable.');
    if (!product.memberPreview) res.set('Cache-Control', 'public,max-age=3600');
    res.type('image/webp').send(Buffer.from(image.bytes.buffer));
  });
  app.post('/api/admin/products/create', async (req, res) => {
    const { db } = await database();
    await requireAdmin(db, req);
    const changes = productChanges(req.body.changes);
    if (
      !changes.name ||
      !changes.category ||
      !changes.slug ||
      !changes.price ||
      changes.stock === undefined ||
      !changes.images?.length
    )
      fail(400, 'Add the name, category, price, stock and a photo.');
    await checkImages(db, changes);
    const id = randomUUID();
    await db
      .collection('products')
      .insertOne({
        ...changes,
        _id: id,
        trackInventory: true,
        available: changes.stock > 0,
        archived: false,
        createdAt: new Date(),
      });
    res.status(201).json({ success: true, id });
  });
  app.get('/api/reviews/:id', async (req, res) => {
    const { db } = await database();
    const product = await db.collection('products').findOne({ _id: req.params.id, archived: { $ne: true } });
    if (!product || (product.memberPreview && !(await optionalUser(db, req))))
      fail(404, 'Product unavailable.');
    const reviews = await db
      .collection('reviews')
      .find({ productId: req.params.id }, { projection: { _id: 0, rating: 1, body: 1 } })
      .sort({ at: -1 })
      .limit(30)
      .toArray();
    res.json({ success: true, reviews });
  });
  app.post('/api/reviews', async (req, res) => {
    const { db } = await database();
    const user = await requireUser(db, req);
    const productId = text(req.body.productId, 'Product');
    const rating = req.body.rating;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) fail(400, 'Select a rating.');
    if (
      !(await db
        .collection('orders')
        .findOne({ userId: user._id, 'items.id': productId, status: 'Delivered' }))
    )
      fail(403, 'Reviews are available after delivery or collection.');
    await db
      .collection('reviews')
      .updateOne(
        { _id: user._id + ':' + productId },
        { $set: { productId, rating, body: text(req.body.body, 'Review', { max: 500 }), at: new Date() } },
        { upsert: true },
      );
    res.json({ success: true });
  });
  app.post('/api/alerts', async (req, res) => {
    if (!mailReady()) fail(503, 'Email alerts are unavailable.');
    const { db } = await database();
    const user = await requireUser(db, req);
    if (!user.verified) fail(403, 'Verify your email in My account first.');
    const productId = text(req.body.productId, 'Product');
    if (
      !(await db
        .collection('products')
        .findOne({ _id: productId, available: false, archived: { $ne: true } }))
    )
      fail(400, 'Product unavailable for alerts.');
    await db
      .collection('alerts')
      .updateOne(
        { _id: user._id + ':' + productId },
        { $set: { productId, email: emailAddress(user.email) } },
        { upsert: true },
      );
    res.json({ success: true });
  });
  app.post('/api/promo', async (req, res) => {
    const { db } = await database();
    const settings = await db.collection('settings').findOne({ _id: 'company' });
    if (!settings?.promoCode || settings.promoCode !== text(req.body.code, 'Code').toUpperCase())
      fail(400, 'This promotional code is invalid.');
    res.json({ success: true, percent: settings.promoPercent || 0 });
  });
}
