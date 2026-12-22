import { getFirebaseServices, isFirebaseConfigured } from './config';

/**
 * Authenticated backend client. Critical mutations must go through trusted API
 * endpoints; the browser must never write booking/availability records directly.
 */
export async function backendRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!isFirebaseConfigured()) throw new Error('Firebase configuration is missing.');
  const baseUrl = import.meta.env.VITE_BACKEND_API_BASE_URL as string | undefined;
  if (!baseUrl) throw new Error('Backend API URL is not configured.');
  const { auth } = getFirebaseServices();
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in is required.');
  const token = await user.getIdToken();
  const response = await fetch(
    new URL(path.replace(/^\/+/, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`),
    {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || `Backend request failed (${response.status}).`);
  return payload as T;
}
