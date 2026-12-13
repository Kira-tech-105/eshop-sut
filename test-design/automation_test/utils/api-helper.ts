import { APIRequestContext, expect } from '@playwright/test';
import { SUT_URLS } from './env';

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  shipping_address?: string | null;
}

export interface TempUserSession {
  id: number;
  name: string;
  email: string;
  password: string;
  token: string;
}

export const DEFAULT_ACCOUNTS = {
  admin: {
    email: process.env.ADMIN_EMAIL ?? 'admin@eshop.com',
    password: process.env.ADMIN_PASSWORD ?? 'Admin123!',
  },
  user: {
    email: process.env.USER_EMAIL ?? 'test@eshop.com',
    password: process.env.USER_PASSWORD ?? 'Test1234!',
  },
} as const;

export async function loginViaApi(
  request: APIRequestContext,
  email: string,
  password: string,
): Promise<{ token: string; user: UserProfile }> {
  const res = await request.post(`${SUT_URLS.api}/api/login`, {
    data: { email, password },
  });
  expect(res.ok(), `API login failed for ${email}: status ${res.status()}`).toBeTruthy();
  const body = await res.json();
  return { token: body.token, user: body.user };
}

export async function createTempUser(
  request: APIRequestContext,
  prefix = 'fr04',
): Promise<TempUserSession> {
  const unique = `${Date.now()}_${Math.floor(Math.random() * 100_000)}`;
  const name = `Temp User ${unique}`;
  const email = `${prefix}_${unique}@eshop.test`;
  const password = 'Test1234!';

  const regRes = await request.post(`${SUT_URLS.api}/api/register`, {
    data: { name, email, password },
  });
  expect(regRes.ok(), `Register temp user failed: status ${regRes.status()}`).toBeTruthy();
  const regBody = await regRes.json();

  const { token } = await loginViaApi(request, email, password);

  return {
    id: regBody.id,
    name,
    email,
    password,
    token,
  };
}

export async function getProfileMe(
  request: APIRequestContext,
  token: string,
): Promise<UserProfile> {
  const res = await request.get(`${SUT_URLS.api}/api/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.ok(), `GET /api/users/me failed: status ${res.status()}`).toBeTruthy();
  return res.json();
}

export async function deleteUserAsAdmin(
  request: APIRequestContext,
  userId: number,
): Promise<void> {
  const { token: adminToken } = await loginViaApi(
    request,
    DEFAULT_ACCOUNTS.admin.email,
    DEFAULT_ACCOUNTS.admin.password,
  );
  await request.delete(`${SUT_URLS.api}/api/admin/users/${userId}`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
}
