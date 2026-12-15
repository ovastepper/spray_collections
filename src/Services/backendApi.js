import { request } from './client';

export const getCatalog = (options) => request('/products', undefined, options);
export const getCompanyInfo = (options) => request('/settings/company', undefined, options);
export const getOrders = (options) => request('/orders', undefined, options);
export const startPayment = (items, email, method, expectedTotal, delivery, trackingCode) => request('/paystack/initialize', {
  email, method, expectedTotal, delivery, trackingCode,
  items: items.map(({ id, qty }) => ({ id, qty })),
});
export const verifyPayment = reference => request('/paystack/verify', { reference });
export const createOrder = (items, delivery, trackingCode, expectedTotal) => request('/orders/create', {
  items: items.map((item) => ({ id: item.id, qty: item.qty })),
  delivery, trackingCode, expectedTotal,
});
export const trackOrder = code => request('/orders/track', { code });
export const changeOrderStatus = (orderId, status, note = '', dispatch = {}) =>
  request('/admin/orders/update-status', { ...dispatch, orderId, status, note });
export const saveInventoryProduct = (productId, changes) => request('/admin/products/update', { productId, changes });
export const archiveInventoryProduct = (productId) => request('/admin/products/archive', { productId });
export const saveCompanyInfo = (companyInfo) => request('/admin/settings/company', { companyInfo });
export const seedCatalog = (products, companyInfo) => request('/admin/catalog/seed', {
  products: products.map((entry) => {
    const product = { ...entry };
    delete product.image;
    return product;
  }),
  companyInfo,
});
