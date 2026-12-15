import { request } from './client';

export const registerUser = (profile) => request('/auth/register', profile);
export const loginUser = (email, password, code) => request('/auth/login', { email, password, code });
export const getCurrentUser = (options) => request('/auth/me', undefined, options);
export const logoutUser = () => request('/auth/logout', {});
