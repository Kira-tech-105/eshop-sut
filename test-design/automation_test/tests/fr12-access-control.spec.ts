import { test, expect, APIRequestContext, APIResponse } from '@playwright/test';
import fr12Dataset from '../data/fr12-access.json';
import { AdminLoginPage } from '../pages/admin-login.page';
import { SUT_URLS } from '../utils/env';
import { createOrderViaApi, loginViaApi } from '../utils/api-helper';

interface Fr12Expected {
  loginFormVisible?: boolean;
  adminNavVisible?: boolean;
  adminTokenExists?: boolean;
  uiErrorText?: string;
  expectedTabs?: string[];
  apiHttpStatus?: number;
  remainsLoggedOutAfterReload?: boolean;
  httpStatus?: number;
}

interface Fr12TestCase {
  id: string;
  title: string;
  type: 'ui-access' | 'api-access';
  input: {
    group: string;
    tokenType: 'none' | 'invalid' | 'user' | 'admin';
    url?: string;
    email?: string;
    password?: string;
    action?: string;
    localStorageKey?: string;
    localStorageValue?: string;
    injectUserToken?: boolean;
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    endpoint?: string;
    token?: string;
    payload?: Record<string, unknown>;
  };
  expected: Fr12Expected;
  expectedResult: string;
  expectedError?: string;
}

const accounts = fr12Dataset.accounts;
const defaultInvalidToken = fr12Dataset.invalidToken;
const testCases = fr12Dataset.testCases as Fr12TestCase[];

async function sendApiRequest(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  headers: Record<string, string>,
  payload?: Record<string, unknown>,
): Promise<APIResponse> {
  switch (method) {
    case 'GET':
      return request.get(url, { headers });
    case 'POST':
      return request.post(url, { headers, data: payload });
    case 'PUT':
      return request.put(url, { headers, data: payload });
    case 'DELETE':
      return request.delete(url, { headers });
  }
}

test.describe('FR-12: Kiểm soát truy cập (Data-Driven UI & API Access Control)', () => {
  for (const tc of testCases) {
    test(`${tc.id} [${tc.type}]: ${tc.title}`, async ({ page, request }) => {
      // ============================================================
      // 1. UI ACCESS CONTROL (Web Admin: http://localhost:5174)
      // ============================================================
      if (tc.type === 'ui-access') {
        const adminLoginPage = new AdminLoginPage(page);
        const targetUrl = tc.input.url ?? SUT_URLS.webAdmin;

        // Case A: Token injection into localStorage (FR12-TC04 invalid, FR12-TC05 normal user JWT)
        if (tc.input.localStorageKey) {
          let tokenValue = tc.input.localStorageValue ?? '';
          if (tc.input.injectUserToken) {
            const { token: userToken } = await loginViaApi(
              request,
              accounts.user.email,
              accounts.user.password,
            );
            tokenValue = userToken;
          }

          await adminLoginPage.injectLocalStorageToken(tc.input.localStorageKey, tokenValue);

          const adminApiResPromise = page.waitForResponse(
            (res) => res.url().includes('/api/admin/users') && res.request().method() === 'GET',
          );
          await page.reload();
          const adminApiRes = await adminApiResPromise;

          if (tc.expected.apiHttpStatus !== undefined) {
            expect
              .soft(
                adminApiRes.status(),
                `FR-12: /api/admin/users must reject ${tc.input.tokenType} token`,
              )
              .toBe(tc.expected.apiHttpStatus);
          }

          await expect(page).toHaveURL(new RegExp(`^${SUT_URLS.webAdmin}/?$`));

          if (tc.expected.loginFormVisible) {
            await expect(adminLoginPage.loginHeading).toBeVisible();
          }
          if (tc.expected.adminNavVisible === false) {
            await expect(adminLoginPage.adminBrandHeading).toBeHidden();
          }
          if (tc.expected.adminTokenExists !== undefined) {
            const storedToken = await adminLoginPage.getAdminToken(tc.input.localStorageKey);
            expect(Boolean(storedToken)).toBe(tc.expected.adminTokenExists);
          }
          return;
        }

        // Case B: Unauthenticated access (FR12-TC01)
        if (tc.input.tokenType === 'none') {
          await adminLoginPage.goto(targetUrl);
          await adminLoginPage.clearStorage();
          await page.reload();

          await expect(page).toHaveURL(new RegExp(`^${SUT_URLS.webAdmin}/?$`));
          await expect(adminLoginPage.loginHeading).toBeVisible();
          await expect(adminLoginPage.emailInput).toBeVisible();
          await expect(adminLoginPage.passwordInput).toBeVisible();
          await expect(adminLoginPage.loginButton).toBeVisible();
          await expect(adminLoginPage.adminBrandHeading).toBeHidden();

          const storedToken = await adminLoginPage.getAdminToken();
          expect(Boolean(storedToken)).toBe(tc.expected.adminTokenExists ?? false);
          return;
        }

        // Case C: Login attempt via UI form (FR12-TC02 normal user, FR12-TC03 admin, FR12-TC19 logout)
        await adminLoginPage.goto(targetUrl);
        await adminLoginPage.clearStorage();
        await page.reload();
        await expect(page).toHaveURL(new RegExp(`^${SUT_URLS.webAdmin}/?$`));

        const dialogMsg = await adminLoginPage.fillAndSubmitLogin(
          tc.input.email ?? '',
          tc.input.password ?? '',
        );

        if (tc.expected.uiErrorText) {
          expect(dialogMsg ?? '').toContain(tc.expected.uiErrorText);
        }

        // Logout flow (FR12-TC19)
        if (tc.input.action === 'logout') {
          await expect(adminLoginPage.adminBrandHeading).toBeVisible();
          await adminLoginPage.logout();

          await expect(adminLoginPage.loginHeading).toBeVisible();
          await expect(adminLoginPage.adminBrandHeading).toBeHidden();
          expect(Boolean(await adminLoginPage.getAdminToken())).toBe(false);

          if (tc.expected.remainsLoggedOutAfterReload) {
            await page.reload();
            await expect(adminLoginPage.loginHeading).toBeVisible();
            await expect(adminLoginPage.adminBrandHeading).toBeHidden();
            expect(Boolean(await adminLoginPage.getAdminToken())).toBe(false);
          }
          return;
        }

        if (tc.expected.loginFormVisible) {
          await expect(adminLoginPage.loginHeading).toBeVisible();
        } else {
          await expect(adminLoginPage.loginHeading).toBeHidden();
        }

        if (tc.expected.adminNavVisible) {
          await expect(adminLoginPage.adminBrandHeading).toBeVisible();
          await expect(adminLoginPage.dashboardHeading).toBeVisible();
          for (const tabName of tc.expected.expectedTabs ?? []) {
            await expect(adminLoginPage.navTab(tabName)).toBeVisible();
            await expect(adminLoginPage.navTab(tabName)).toContainText(tabName);
          }
        } else {
          await expect(adminLoginPage.adminBrandHeading).toBeHidden();
        }

        if (tc.expected.adminTokenExists !== undefined) {
          const storedToken = await adminLoginPage.getAdminToken();
          expect(Boolean(storedToken)).toBe(tc.expected.adminTokenExists);
        }
        return;
      }

      // ============================================================
      // 2. API ACCESS CONTROL (Backend: http://localhost:3000)
      // ============================================================
      const method = tc.input.method!;
      const endpoint = tc.input.endpoint!;
      const fullUrl = `${SUT_URLS.api}${endpoint}`;

      const { token: adminToken } = await loginViaApi(
        request,
        accounts.admin.email,
        accounts.admin.password,
      );

      // Snapshot existing record before PUT on /api/products/:id or /api/categories/:id
      // so if a SUT bug allows unauthorized mutation, we restore it in finally
      let originalProduct: Record<string, unknown> | null = null;
      let originalCategoryName: string | null = null;
      if (method === 'PUT' && endpoint === '/api/products/1') {
        const snap = await request.get(`${SUT_URLS.api}/api/products/1`);
        if (snap.ok()) originalProduct = await snap.json();
      } else if (method === 'PUT' && endpoint === '/api/categories/1') {
        const snap = await request.get(`${SUT_URLS.api}/api/categories`);
        if (snap.ok()) {
          const cats = (await snap.json()) as Array<{ id: number; name: string }>;
          originalCategoryName = cats.find((c) => c.id === 1)?.name ?? null;
        }
      }

      // Build Authorization header for the requested tokenType
      const headers: Record<string, string> = {};
      let userTokenForOrder: string | null = null;
      if (tc.input.tokenType === 'invalid') {
        headers.Authorization = tc.input.token ?? defaultInvalidToken;
      } else if (tc.input.tokenType === 'user') {
        const { token: userToken } = await loginViaApi(
          request,
          accounts.user.email,
          accounts.user.password,
        );
        userTokenForOrder = userToken;
        headers.Authorization = `Bearer ${userToken}`;
      }

      // For PUT /api/admin/orders/:id/status, seed a fresh pending order so Chrome/Edge/Firefox
      // never collide on a previously mutated order #1 if the SUT lacks admin role checks
      let requestUrl = fullUrl;
      if (method === 'PUT' && /^\/api\/admin\/orders\/\d+\/status$/.test(endpoint)) {
        const seedToken = userTokenForOrder ?? adminToken;
        const freshOrderId = await createOrderViaApi(request, seedToken);
        requestUrl = `${SUT_URLS.api}/api/admin/orders/${freshOrderId}/status`;
      }

      let res: APIResponse | null = null;
      let body: Record<string, unknown> = {};

      try {
        res = await sendApiRequest(request, method, requestUrl, headers, tc.input.payload);
        body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

        expect(
          res.status(),
          `FR-12: ${method} ${endpoint} with tokenType="${tc.input.tokenType}" must return HTTP ${tc.expected.httpStatus}`,
        ).toBe(tc.expected.httpStatus);

        // Verify error JSON body is returned (not sensitive data or success message)
        expect(body).toHaveProperty('error');
        expect(String(body.error)).toMatch(/unauthorized|forbidden|admin|denied/i);
      } finally {
        // Cleanup any unintended SQLite mutations caused by SUT missing auth/RBAC bugs
        if (res && res.ok()) {
          const adminHeaders = { Authorization: `Bearer ${adminToken}` };
          if (method === 'POST' && endpoint === '/api/products' && body.id) {
            await request.delete(`${SUT_URLS.api}/api/products/${body.id}`, {
              headers: adminHeaders,
            });
          } else if (method === 'POST' && endpoint === '/api/categories' && body.id) {
            await request.delete(`${SUT_URLS.api}/api/categories/${body.id}`, {
              headers: adminHeaders,
            });
          } else if (method === 'POST' && endpoint === '/api/admin/coupons' && body.id) {
            await request.delete(`${SUT_URLS.api}/api/admin/coupons/${body.id}`, {
              headers: adminHeaders,
            });
          } else if (method === 'POST' && endpoint === '/api/admin/import-products') {
            const prodsRes = await request.get(`${SUT_URLS.api}/api/products`);
            if (prodsRes.ok()) {
              const prods = (await prodsRes.json()) as Array<{ id: number; name: string }>;
              for (const p of prods.filter((item) => item.name === 'Imported Unauthorized Product')) {
                await request.delete(`${SUT_URLS.api}/api/products/${p.id}`, {
                  headers: adminHeaders,
                });
              }
            }
          } else if (method === 'PUT' && endpoint === '/api/products/1' && originalProduct) {
            await request.put(`${SUT_URLS.api}/api/products/1`, {
              headers: adminHeaders,
              data: originalProduct,
            });
          } else if (method === 'PUT' && endpoint === '/api/categories/1' && originalCategoryName) {
            await request.put(`${SUT_URLS.api}/api/categories/1`, {
              headers: adminHeaders,
              data: { name: originalCategoryName },
            });
          }
        }
      }
    });
  }
});
