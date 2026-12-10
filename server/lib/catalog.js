import { companySettings, fail, productChanges, text } from './validation.js';

export const seedCatalog = async ({ client, db }, payload) => {
  if (!Array.isArray(payload.products) || !payload.products.length || payload.products.length > 500) {
    fail(400, 'A catalogue containing 1 to 500 products is required.');
  }
  const ids = new Set();
  const products = payload.products.map((product, sortIndex) => {
    const id = text(product?.id, 'Product ID', { max: 200 });
    if (ids.has(id)) fail(400, 'Product IDs must be unique.');
    ids.add(id);
    const data = productChanges(product);
    if (!data.name || data.price === undefined || !data.category || !data.slug) fail(400, 'Seed products need a name, price, category and slug.');
    return {
      _id: id, stock: 10, lowStockThreshold: 3, trackInventory: true, archived: false,
      available: true, ...data, sortIndex, updatedAt: new Date(),
    };
  });
  const company = companySettings(payload.companyInfo || {});
  const session = client.startSession();
  try {
    return await session.withTransaction(async () => {
      if (await db.collection('meta').findOne({ _id: 'catalog-v1' }, { session })) return { seeded: false };
      // The marker and every product commit together. Repeated seeds cannot reset stock.
      await db.collection('meta').insertOne({ _id: 'catalog-v1', seededAt: new Date() }, { session });
      for (const product of products) {
        await db.collection('products').updateOne({ _id: product._id }, { $setOnInsert: product }, { upsert: true, session });
      }
      await db.collection('settings').updateOne({ _id: 'company' }, { $setOnInsert: company }, { upsert: true, session });
      return { seeded: true, productCount: products.length };
    });
  } catch (error) {
    // Concurrent initializers may race on the unique marker. The winning seed is authoritative.
    if (error.code === 11000 && await db.collection('meta').findOne({ _id: 'catalog-v1' })) {
      return { seeded: false };
    }
    throw error;
  } finally {
    await session.endSession();
  }
};
