export const SUT_URLS = {
  webUser: process.env.WEB_USER_URL ?? 'http://localhost:5173',
  webAdmin: process.env.WEB_ADMIN_URL ?? 'http://localhost:5174',
  api: process.env.API_URL ?? 'http://localhost:3000',
} as const;
