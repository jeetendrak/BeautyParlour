export type AppMode = 'demo' | 'firebase';
export const APP_MODE: AppMode = import.meta.env.VITE_APP_MODE === 'firebase' ? 'firebase' : 'demo';
