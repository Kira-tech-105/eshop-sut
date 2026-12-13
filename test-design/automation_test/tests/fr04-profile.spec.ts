import { test, expect } from '@playwright/test';
import fr04Dataset from '../data/fr04-profile.json';
import { LoginPage } from '../pages/login.page';
import { ProfilePage } from '../pages/profile.page';
import { SUT_URLS } from '../utils/env';
import {
  DEFAULT_ACCOUNTS,
  createTempUser,
  deleteUserAsAdmin,
  getProfileMe,
  loginViaApi,
} from '../utils/api-helper';

interface Fr04Expected {
  success?: boolean;
  httpStatus?: number;
  allowedHttpStatuses?: number[];
  shouldPersistAfterReload?: boolean;
  syncHeaderName?: boolean;
  uiMessagePattern?: string;
  uiErrorPattern?: string;
  emailDisabled?: boolean;
  expectedEmailValue?: string;
  shouldPreserveBaseline?: boolean;
  html5ValidationOrApiError?: boolean;
  profileFormVisible?: boolean;
  redirectOrPromptLogin?: boolean;
  expectedRoleAfterUpdate?: string;
  forbidRoleChange?: boolean;
  xssExecuted?: boolean;
  escapeHtmlOnRender?: boolean;
  expectedEmailAfterUpdate?: string;
  adminAccountUnchanged?: boolean;
  expectedStoredPhone?: string;
}

interface Fr04TestCase {
  id: string;
  title: string;
  type: string;
  executionMode: 'ui' | 'api';
  input: {
    authenticated?: boolean;
    method?: string;
    endpoint?: string;
    route?: string;
    expectedEmail?: string;
    name?: string;
    phone?: string;
    shipping_address?: string;
    clearStorageBeforeSubmit?: boolean;
    headers?: Record<string, string>;
    payload?: Record<string, unknown>;
  };
  expected: Fr04Expected;
  expectedResult: string;
}

const baseline = fr04Dataset.baselineProfile;
const testCases = fr04Dataset.testCases as Fr04TestCase[];

test.describe('FR-04: Quản lý hồ sơ cá nhân (Data-Driven)', () => {
  let createdUserId: number | null = null;

  test.afterEach(async ({ request }) => {
    if (createdUserId !== null) {
      await deleteUserAsAdmin(request, createdUserId);
      createdUserId = null;
    }
  });

  for (const tc of testCases) {
    test(`${tc.id} [${tc.type}]: ${tc.title}`, async ({ page, request }) => {
      const loginPage = new LoginPage(page);
      const profilePage = new ProfilePage(page);

      // ============================================================
      // 1. API EXECUTION MODE
      // ============================================================
      if (tc.executionMode === 'api') {
        const endpointUrl = `${SUT_URLS.api}${tc.input.endpoint}`;

        // Unauthenticated / invalid token API requests (FR04-TC15A, FR04-TC15B)
        if (!tc.input.authenticated) {
          const res = await request.put(endpointUrl, {
            headers: tc.input.headers ?? {},
            data: tc.input.payload,
          });
          expect(tc.expected.allowedHttpStatuses).toContain(res.status());
          return;
        }

        // Authenticated API requests use an isolated temporary user
        const tempUser = await createTempUser(request, tc.id.toLowerCase());
        createdUserId = tempUser.id;

        // Mass Assignment / Role Escalation (FR04-TC13)
        if (tc.expected.forbidRoleChange) {
          await request.put(endpointUrl, {
            headers: { Authorization: `Bearer ${tempUser.token}` },
            data: tc.input.payload,
          });

          const updatedProfile = await getProfileMe(request, tempUser.token);
          expect(
            updatedProfile.role,
            'FR-04 / SEC-06: User must NOT be able to escalate role via PUT /api/users/me',
          ).toBe(tc.expected.expectedRoleAfterUpdate);
          return;
        }

        // IDOR / Email Tampering (FR04-TC16)
        if (tc.expected.adminAccountUnchanged) {
          const { token: adminToken } = await loginViaApi(
            request,
            DEFAULT_ACCOUNTS.admin.email,
            DEFAULT_ACCOUNTS.admin.password,
          );
          const adminBefore = await getProfileMe(request, adminToken);

          const res = await request.put(endpointUrl, {
            headers: { Authorization: `Bearer ${tempUser.token}` },
            data: tc.input.payload,
          });
          expect(res.ok()).toBeTruthy();

          const updatedSelf = await getProfileMe(request, tempUser.token);
          expect(updatedSelf.email).toBe(tempUser.email);
          expect(updatedSelf.email).not.toBe(tc.input.payload?.email);

          const adminAfter = await getProfileMe(request, adminToken);
          expect(adminAfter.name).toBe(adminBefore.name);
          expect(adminAfter.email).toBe(adminBefore.email);
          return;
        }
      }

      // ============================================================
      // 2. UI EXECUTION MODE — GUEST (UNAUTHENTICATED)
      // ============================================================
      if (!tc.input.authenticated && tc.input.route) {
        await page.goto(tc.input.route);
        await expect(page).toHaveURL(new RegExp(`${tc.input.route}$`));

        if (tc.expected.profileFormVisible === false) {
          await expect(profilePage.heading).toBeHidden();
          await expect(profilePage.submitButton).toBeHidden();
        }
        if (tc.expected.redirectOrPromptLogin) {
          await expect(profilePage.unauthenticatedNotice).toBeVisible();
          if (tc.expected.uiErrorPattern) {
            await expect(profilePage.unauthenticatedNotice).toContainText(
              new RegExp(tc.expected.uiErrorPattern, 'i'),
            );
          }
        }
        return;
      }

      // ============================================================
      // 3. UI EXECUTION MODE — READ-ONLY EMAIL DISABLED CHECK
      // ============================================================
      if (tc.expected.emailDisabled) {
        await loginPage.login(DEFAULT_ACCOUNTS.user.email, DEFAULT_ACCOUNTS.user.password);
        await expect(page).toHaveURL(`${SUT_URLS.webUser}/`);

        await profilePage.goto();
        await expect(page).toHaveURL(`${SUT_URLS.webUser}/profile`);
        await expect(profilePage.heading).toBeVisible();
        await expect(profilePage.emailInput).toHaveValue(tc.expected.expectedEmailValue ?? '');
        await expect(profilePage.emailInput).toBeDisabled();
        return;
      }

      // ============================================================
      // 4. UI EXECUTION MODE — STORED XSS CHECK (SEC-04)
      // ============================================================
      if (tc.expected.escapeHtmlOnRender) {
        const tempUser = await createTempUser(request, tc.id.toLowerCase());
        createdUserId = tempUser.id;

        const putRes = await request.put(`${SUT_URLS.api}/api/users/me`, {
          headers: { Authorization: `Bearer ${tempUser.token}` },
          data: {
            name: tc.input.name,
            phone: tc.input.phone ?? '',
            shipping_address: tc.input.shipping_address ?? '',
          },
        });
        expect(putRes.ok()).toBeTruthy();

        await loginPage.login(tempUser.email, tempUser.password);
        await expect(page).toHaveURL(`${SUT_URLS.webUser}/`);
        await profilePage.goto();
        await expect(profilePage.heading).toBeVisible();

        const xssTriggered = await page.evaluate(
          () => (window as unknown as { __xssTriggered?: boolean }).__xssTriggered,
        );
        expect(xssTriggered, 'SEC-04: Stored XSS payload must NOT execute in Header').toBeUndefined();

        const injectedImgCount = await profilePage.headerProfileLink.locator('img').count();
        expect(injectedImgCount, 'SEC-04: Header must escape HTML instead of rendering <img>').toBe(0);
        return;
      }

      // ============================================================
      // 5. UI EXECUTION MODE — PROFILE FORM UPDATE CASES
      // ============================================================
      const tempUser = await createTempUser(request, tc.id.toLowerCase());
      createdUserId = tempUser.id;

      // Seed isolated user with baselineProfile values before testing
      const seedRes = await request.put(`${SUT_URLS.api}/api/users/me`, {
        headers: { Authorization: `Bearer ${tempUser.token}` },
        data: {
          name: baseline.name,
          phone: baseline.phone,
          shipping_address: baseline.shipping_address,
        },
      });
      expect(seedRes.ok()).toBeTruthy();

      await loginPage.login(tempUser.email, tempUser.password);
      await expect(page).toHaveURL(`${SUT_URLS.webUser}/`);

      await profilePage.goto();
      await expect(page).toHaveURL(`${SUT_URLS.webUser}/profile`);
      await expect(profilePage.heading).toBeVisible();
      await expect(profilePage.emailInput).toHaveValue(tempUser.email);
      await expect(profilePage.emailInput).toBeDisabled();

      await profilePage.fillProfile({
        name: tc.input.name ?? '',
        phone: tc.input.phone ?? '',
        shippingAddress: tc.input.shipping_address ?? '',
      });

      if (tc.input.clearStorageBeforeSubmit) {
        await page.evaluate(() => localStorage.clear());
      }

      const dialogWaitMs =
        tc.expected.html5ValidationOrApiError && tc.input.name === '' ? 1000 : 4000;
      const dialogMessage = await profilePage.submitAndCaptureDialog(dialogWaitMs);

      if (tc.expected.success) {
        const successRegex = new RegExp(tc.expected.uiMessagePattern ?? 'thành công', 'i');
        expect(
          dialogMessage ?? '',
          `Expected success dialog for ${tc.id} (phone="${tc.input.phone}")`,
        ).toMatch(successRegex);

        if (tc.expected.syncHeaderName && tc.input.name) {
          await expect(profilePage.headerProfileLink).toContainText(tc.input.name);
        }

        const expectedPhone = tc.expected.expectedStoredPhone ?? tc.input.phone ?? '';
        const updatedProfile = await getProfileMe(request, tempUser.token);
        expect(updatedProfile.name).toBe(tc.input.name);
        expect(updatedProfile.phone).toBe(expectedPhone);
        expect(updatedProfile.shipping_address).toBe(tc.input.shipping_address ?? '');

        if (tc.expected.shouldPersistAfterReload) {
          await page.reload();
          await expect(profilePage.nameInput).toHaveValue(tc.input.name ?? '');
          await expect(profilePage.phoneInput).toHaveValue(expectedPhone);
          await expect(profilePage.shippingAddressInput).toHaveValue(tc.input.shipping_address ?? '');
        }
      } else {
        if (tc.expected.html5ValidationOrApiError && tc.input.name === '') {
          const isValueMissing = await profilePage.nameInput.evaluate(
            (el: HTMLInputElement) => el.validity.valueMissing,
          );
          expect(isValueMissing).toBe(true);
          expect(dialogMessage).toBeNull();
        } else {
          expect(
            dialogMessage,
            `Invalid update must NOT succeed for ${tc.id}`,
          ).not.toBe('Cập nhật thành công!');

          if (tc.expected.uiErrorPattern) {
            expect(dialogMessage ?? '').toMatch(new RegExp(tc.expected.uiErrorPattern, 'i'));
          }
        }

        if (tc.expected.shouldPreserveBaseline) {
          const profileAfter = await getProfileMe(request, tempUser.token);
          expect(profileAfter.name).toBe(baseline.name);
          expect(profileAfter.phone).toBe(baseline.phone);
          expect(profileAfter.shipping_address).toBe(baseline.shipping_address);
        }
      }
    });
  }
});
