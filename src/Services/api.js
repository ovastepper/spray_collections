import { getCatalog } from './backendApi';

export const getProducts = async () => (await getCatalog()).products;
