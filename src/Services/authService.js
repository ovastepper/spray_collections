import { request } from './client';

export const registerUser = (profile) => request('/auth/register', profile);
export const loginUser = (email, password) => request('/auth/login', { email, password });
export const getCurrentUser = (options) => request('/auth/me', undefined, options);
export const logoutUser = () => request('/auth/logout', {});
