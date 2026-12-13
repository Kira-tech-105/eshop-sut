import { APIRequestContext, APIResponse, expect } from '@playwright/test';
import { SUT_URLS } from './env';

export type OrderStatus = 'pending' | 'confirmed' | 'shipping' | 'delivered' | 'canceled';

export interface OrderRecord {
  id: number;
  user_id: number;
  total_amount: number;
  status: OrderStatus;
  shipping_address: string;
  created_at: string;
}

export interface SeedOrderInput {
  total_amount?: number;
  shipping_address?: string;
}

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

export async function createOrderViaApi(
  request: APIRequestContext,
  userToken: string,
  options: SeedOrderInput = {},
): Promise<number> {
  const res = await request.post(`${SUT_URLS.api}/api/checkout`, {
    headers: { Authorization: `Bearer ${userToken}` },
    data: {
      total_amount: options.total_amount ?? 500_000,
      shipping_address: options.shipping_address ?? '227 Nguyen Van Cu, Quan 5, TP.HCM',
    },
  });
  expect(res.ok(), `POST /api/checkout failed: status ${res.status()}`).toBeTruthy();
  const body = await res.json();
  expect(body.orderId, 'Checkout response must return orderId').toBeTruthy();
  return body.orderId as number;
}

export async function getOrderById(
  request: APIRequestContext,
  orderId: number,
): Promise<OrderRecord> {
  const res = await request.get(`${SUT_URLS.api}/api/orders/${orderId}`);
  expect(res.ok(), `GET /api/orders/${orderId} failed: status ${res.status()}`).toBeTruthy();
  return res.json();
}

export async function updateOrderStatusAsAdmin(
  request: APIRequestContext,
  adminToken: string,
  orderId: number,
  status: string,
): Promise<APIResponse> {
  return request.put(`${SUT_URLS.api}/api/admin/orders/${orderId}/status`, {
    headers: { Authorization: `Bearer ${adminToken}` },
    data: { status },
  });
}

export async function cancelOrderAsUser(
  request: APIRequestContext,
  userToken: string,
  orderId: number,
): Promise<APIResponse> {
  return request.put(`${SUT_URLS.api}/api/orders/${orderId}/cancel`, {
    headers: { Authorization: `Bearer ${userToken}` },
    data: {},
  });
}

export async function createOrderInStatus(
  request: APIRequestContext,
  userToken: string,
  adminToken: string,
  targetStatus: OrderStatus,
  options: SeedOrderInput = {},
): Promise<number> {
  const orderId = await createOrderViaApi(request, userToken, options);

  const transitionPaths: Record<OrderStatus, OrderStatus[]> = {
    pending: [],
    confirmed: ['confirmed'],
    shipping: ['confirmed', 'shipping'],
    delivered: ['confirmed', 'shipping', 'delivered'],
    canceled: ['canceled'],
  };

  for (const nextStatus of transitionPaths[targetStatus]) {
    const res = await updateOrderStatusAsAdmin(request, adminToken, orderId, nextStatus);
    expect(
      res.ok(),
      `Failed seeding order #${orderId} -> ${nextStatus}: status ${res.status()}`,
    ).toBeTruthy();
  }

  return orderId;
}
