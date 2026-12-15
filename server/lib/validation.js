export const fail = (status, message) => {
  const error = new Error(message);
  error.status = status;
  throw error;
};

export const text = (value, label, { optional = false, max = 300 } = {}) => {
  if (optional && (value === undefined || value === '')) return '';
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    fail(400, `${label} is required and must be at most ${max} characters.`);
  }
  return value.trim();
};

export const emailAddress = (value) => {
  const email = text(value, 'Email', { max: 254 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Please enter a valid email address.');
  return email;
};

export const passwordValue = (value) => {
  // bcrypt only processes the first 72 bytes. Reject longer values instead of truncating.
  if (typeof value !== 'string' || value.length < 8 || Buffer.byteLength(value, 'utf8') > 72) {
    fail(400, 'Password must contain at least 8 characters and at most 72 UTF-8 bytes.');
  }
  return value;
};

export const productChanges = (changes) => {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes))
    fail(400, 'Invalid product changes.');
  const result = {};
  for (const field of ['name', 'description', 'category', 'slug']) {
    if (Object.hasOwn(changes, field))
      result[field] = text(changes[field], field, { max: field === 'description' ? 2000 : 200 });
  }
  for (const field of [
    'size',
    'notes',
    'family',
    'occasion',
    'strength',
    'longevity',
    'topNotes',
    'heartNotes',
    'baseNotes',
  ]) {
    if (Object.hasOwn(changes, field))
      result[field] = text(changes[field], field, { optional: true, max: 250 });
  }
  if (Object.hasOwn(changes, 'images')) {
    if (
      !Array.isArray(changes.images) ||
      changes.images.length > 5 ||
      changes.images.some((id) => typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id))
    )
      fail(400, 'Choose up to five photos.');
    result.images = changes.images;
  }
  for (const field of ['price', 'stock', 'lowStockThreshold']) {
    if (!Object.hasOwn(changes, field)) continue;
    const value = changes[field];
    if (
      typeof value !== 'number' ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1000000 ||
      (field !== 'price' && !Number.isInteger(value))
    ) {
      fail(
        400,
        `${field} must be a non-negative ${field === 'price' ? 'number' : 'whole number'} up to 1000000.`,
      );
    }
    result[field] = field === 'price' ? Math.round(value * 100) / 100 : value;
  }
  for (const field of ['trackInventory', 'available', 'memberPreview']) {
    if (!Object.hasOwn(changes, field)) continue;
    if (typeof changes[field] !== 'boolean') fail(400, `${field} must be true or false.`);
    result[field] = changes[field];
  }
  if (result.stock === 0) result.available = false;
  return result;
};

export const companySettings = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(400, 'Invalid company settings.');
  const result = {};
  if (Object.hasOwn(value, 'zones')) {
    if (!Array.isArray(value.zones) || value.zones.length > 40) fail(400, 'Use up to 40 delivery zones.');
    result.zones = value.zones.map((zone) => {
      if (!Number.isFinite(zone?.fee) || zone.fee < 0 || zone.fee > 100000)
        fail(400, 'Enter a valid zone fee.');
      return { name: text(zone.name, 'Zone', { max: 80 }), fee: Math.round(zone.fee * 100) / 100 };
    });
    if (new Set(result.zones.map((zone) => zone.name.toLowerCase())).size !== result.zones.length)
      fail(400, 'Use unique zone names.');
  }
  if (Object.hasOwn(value, 'promoCode'))
    result.promoCode = text(value.promoCode, 'Promo code', { optional: true, max: 40 }).toUpperCase();
  for (const field of ['deliveryFee', 'memberDiscount', 'promoPercent', 'freeAbove']) {
    if (!Object.hasOwn(value, field)) continue;
    const amount = value[field];
    const max = ['memberDiscount', 'promoPercent'].includes(field) ? 100 : 100000;
    if (!Number.isFinite(amount) || amount < 0 || amount > max) fail(400, 'Invalid fee or discount.');
    result[field] = Math.round(amount * 100) / 100;
  }
  for (const field of ['name', 'phone', 'email', 'address', 'days', 'times']) {
    if (Object.hasOwn(value, field)) result[field] = text(value[field], field, { optional: true, max: 500 });
  }
  return result;
};

export const normalizeItems = (items) => {
  if (!Array.isArray(items) || !items.length || items.length > 50)
    fail(400, 'Your cart must contain between 1 and 50 products.');
  const quantities = new Map();
  for (const item of items) {
    const id = text(item?.id, 'Product ID', { max: 200 });
    const quantity = item?.qty;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20)
      fail(400, 'Cart quantities must be between 1 and 20.');
    const total = (quantities.get(id) || 0) + quantity;
    if (total > 20) fail(400, 'You can order at most 20 units of a product.');
    quantities.set(id, total);
  }
  return [...quantities].map(([id, qty]) => ({ id, qty }));
};
