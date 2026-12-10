import { request } from './client';

export const getCatalog = (options) => request('/products', undefined, options);
export const getCompanyInfo = (options) => request('/settings/company', undefined, options);
export const getOrders = (options) => request('/orders', undefined, options);
export const createOrder = (items, delivery) => request('/orders/create', {
  items: items.map((item) => ({ id: item.id, qty: item.qty })),
  delivery,
});
export const changeOrderStatus = (orderId, status, note = '') => request('/admin/orders/update-status', { orderId, status, note });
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
