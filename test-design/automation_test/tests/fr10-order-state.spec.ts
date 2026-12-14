import { test, expect } from '@playwright/test';
import fr10Dataset from '../data/fr10-orders.json';
import { AdminOrdersPage } from '../pages/admin-orders.page';
import { LoginPage } from '../pages/login.page';
import { UserOrdersPage } from '../pages/user-orders.page';
import { SUT_URLS } from '../utils/env';
import {
  DEFAULT_ACCOUNTS,
  OrderStatus,
  cancelOrderAsUser,
  createOrderInStatus,
  createTempUser,
  deleteUserAsAdmin,
  getOrderById,
  loginViaApi,
  updateOrderStatusAsAdmin,
} from '../utils/api-helper';

interface TransitionStep {
  status: OrderStatus;
  expectedLabel: string;
}

interface Fr10Expected {
  httpStatus?: number;
  userCancelHttpStatus?: number;
  allowedHttpStatuses?: number[];
  expectedStatus?: OrderStatus;
  expectedLabel?: string;
  shouldPreserveStatus?: boolean;
  visibleButtons?: string[];
  hiddenButtons?: string[];
  adminHiddenButtons?: string[];
  syncAcrossApps?: boolean;
  finalStatus?: OrderStatus;
  finalLabel?: string;
}

interface Fr10TestCase {
  id: string;
  title: string;
  type: string;
  input: {
    actor: string;
    channel: string;
    fromStatus?: OrderStatus;
    toStatus?: string;
    adminActionButton?: string;
    userActionButton?: string;
    endpoint?: string;
    userCancelEndpoint?: string;
    payload?: { status: string };
    transitions?: TransitionStep[];
    expectedLabel?: string;
  };
  expected: Fr10Expected;
  expectedResult: string;
  expectedError?: string;
}

const seedOrder = fr10Dataset.seedOrder;
const statusLabels = fr10Dataset.statusLabels as Record<OrderStatus, string>;
const testCases = fr10Dataset.testCases as Fr10TestCase[];

const ADMIN_BUTTON_FOR_STATUS: Partial<Record<OrderStatus, string>> = {
  confirmed: 'Xác nhận',
  shipping: 'Giao hàng',
  delivered: 'Hoàn thành',
  canceled: 'Hủy',
};

test.describe('FR-10: Trạng thái Đơn hàng (Data-Driven Order State Machine)', () => {
  let createdUserId: number | null = null;

  test.afterEach(async ({ request }) => {
    if (createdUserId !== null) {
      await deleteUserAsAdmin(request, createdUserId);
      createdUserId = null;
    }
  });

  for (const tc of testCases) {
    test(`${tc.id} [${tc.type}]: ${tc.title}`, async ({ page, browser, request }) => {
      // Every test creates its own temp user & fresh seeded order for full cross-browser isolation
      const tempUser = await createTempUser(request, tc.id.toLowerCase());
      createdUserId = tempUser.id;

      const { token: adminToken } = await loginViaApi(
        request,
        DEFAULT_ACCOUNTS.admin.email,
        DEFAULT_ACCOUNTS.admin.password,
      );

      const initialStatus: OrderStatus = tc.input.fromStatus ?? 'pending';
      const orderId = await createOrderInStatus(
        request,
        tempUser.token,
        adminToken,
        initialStatus,
        {
          shipping_address: seedOrder.shipping_address,
          total_amount: 500_000 * seedOrder.itemQuantity,
        },
      );

      // ============================================================
      // 1. PURE API CASES (invalid transitions, edge status, RBAC)
      // ============================================================
      if (tc.input.channel === 'api') {
        const tokenToUse = tc.input.actor === 'user' ? tempUser.token : adminToken;
        const targetStatus = tc.input.payload?.status ?? tc.input.toStatus ?? '';

        const res = await updateOrderStatusAsAdmin(request, tokenToUse, orderId, targetStatus);
        const body = (await res.json().catch(() => ({}))) as { error?: string };

        if (tc.expected.allowedHttpStatuses) {
          expect(
            tc.expected.allowedHttpStatuses,
            `Expected HTTP status in [${tc.expected.allowedHttpStatuses.join(', ')}] for ${tc.id}`,
          ).toContain(res.status());
        } else if (tc.expected.httpStatus !== undefined) {
          expect(res.status(), `Unexpected HTTP status for ${tc.id}`).toBe(tc.expected.httpStatus);
        }

        if (tc.expectedError && res.status() >= 400) {
          expect(
            body.error,
            `Expected error message in response body for ${tc.id}`,
          ).toBeTruthy();
          expect(body.error!.toLowerCase()).toContain(
            tc.expectedError.toLowerCase().includes('invalid status')
              ? 'invalid'
              : tc.expectedError.toLowerCase(),
          );
        }

        // Also check User cancel endpoint when specified (FR10-TC13: delivered -> canceled)
        if (tc.input.userCancelEndpoint && tc.expected.userCancelHttpStatus !== undefined) {
          const userCancelRes = await cancelOrderAsUser(request, tempUser.token, orderId);
          expect(userCancelRes.status()).toBe(tc.expected.userCancelHttpStatus);
        }

        if (tc.expected.shouldPreserveStatus && tc.expected.expectedStatus) {
          const orderAfter = await getOrderById(request, orderId);
          expect(orderAfter.status).toBe(tc.expected.expectedStatus);
        }
        return;
      }

      // ============================================================
      // 2. CROSS-APP SYNC CASES (Web Admin <-> Web User UI)
      // ============================================================
      if (tc.type === 'sync' && tc.expected.syncAcrossApps) {
        const secondContext = await browser.newContext();
        try {
          const secondPage = await secondContext.newPage();

          // FR10-TC17: Admin drives full lifecycle, User verifies every step on /profile
          if (tc.input.transitions && tc.input.transitions.length > 0) {
            const adminOrdersPage = new AdminOrdersPage(page);
            const userLoginPage = new LoginPage(secondPage);
            const userOrdersPage = new UserOrdersPage(secondPage);

            await adminOrdersPage.loginAndOpenOrders(
              DEFAULT_ACCOUNTS.admin.email,
              DEFAULT_ACCOUNTS.admin.password,
            );
            await userLoginPage.login(tempUser.email, tempUser.password);
            await expect(secondPage).toHaveURL(`${SUT_URLS.webUser}/`);
            await userOrdersPage.goto();

            for (const step of tc.input.transitions) {
              if (step.status !== 'pending') {
                const btnName = ADMIN_BUTTON_FOR_STATUS[step.status];
                expect(btnName, `No Admin button mapped for ${step.status}`).toBeTruthy();
                const { httpStatus } = await adminOrdersPage.clickActionAndWaitForResponse(
                  orderId,
                  btnName!,
                );
                expect(httpStatus).toBe(200);
              }

              await expect(adminOrdersPage.statusBadge(orderId)).toBeVisible();
              await expect(adminOrdersPage.statusBadge(orderId)).toHaveText(step.expectedLabel);

              await userOrdersPage.reload();
              await expect(userOrdersPage.statusBadge(orderId)).toBeVisible();
              await expect(userOrdersPage.statusBadge(orderId)).toHaveText(step.expectedLabel);
            }

            if (tc.expected.finalStatus) {
              const finalOrder = await getOrderById(request, orderId);
              expect(finalOrder.status).toBe(tc.expected.finalStatus);
            }
            return;
          }

          // FR10-TC18: User cancels on Web User, Admin verifies synced status & hidden buttons
          const userLoginPage = new LoginPage(page);
          const userOrdersPage = new UserOrdersPage(page);
          const adminOrdersPage = new AdminOrdersPage(secondPage);

          await userLoginPage.login(tempUser.email, tempUser.password);
          await expect(page).toHaveURL(`${SUT_URLS.webUser}/`);
          await userOrdersPage.goto();

          const { httpStatus } = await userOrdersPage.clickCancelAndWaitForResponse(orderId);
          expect(httpStatus).toBe(200);
          await expect(userOrdersPage.statusBadge(orderId)).toHaveText(
            tc.expected.expectedLabel ?? statusLabels.canceled,
          );

          await adminOrdersPage.loginAndOpenOrders(
            DEFAULT_ACCOUNTS.admin.email,
            DEFAULT_ACCOUNTS.admin.password,
          );
          await expect(adminOrdersPage.statusBadge(orderId)).toBeVisible();
          await expect(adminOrdersPage.statusBadge(orderId)).toHaveText(
            tc.expected.expectedLabel ?? statusLabels.canceled,
          );

          for (const hiddenBtn of tc.expected.adminHiddenButtons ?? []) {
            await expect(adminOrdersPage.actionButton(orderId, hiddenBtn)).toBeHidden();
          }

          if (tc.expected.expectedStatus) {
            const finalOrder = await getOrderById(request, orderId);
            expect(finalOrder.status).toBe(tc.expected.expectedStatus);
          }
          return;
        } finally {
          await secondContext.close();
        }
      }

      // ============================================================
      // 3. UI + API POSITIVE CASES (Admin or User valid transitions)
      // ============================================================
      if (tc.type === 'positive') {
        if (tc.input.actor === 'admin' && tc.input.adminActionButton) {
          const adminOrdersPage = new AdminOrdersPage(page);
          await adminOrdersPage.loginAndOpenOrders(
            DEFAULT_ACCOUNTS.admin.email,
            DEFAULT_ACCOUNTS.admin.password,
          );

          await expect(adminOrdersPage.orderRow(orderId)).toBeVisible();
          const { httpStatus } = await adminOrdersPage.clickActionAndWaitForResponse(
            orderId,
            tc.input.adminActionButton,
          );
          expect(httpStatus).toBe(tc.expected.httpStatus ?? 200);

          if (tc.expected.expectedLabel) {
            await expect(adminOrdersPage.statusBadge(orderId)).toHaveText(
              tc.expected.expectedLabel,
            );
          }

          for (const btn of tc.expected.visibleButtons ?? []) {
            await expect(adminOrdersPage.actionButton(orderId, btn)).toBeVisible();
          }
          for (const btn of tc.expected.hiddenButtons ?? []) {
            await expect(adminOrdersPage.actionButton(orderId, btn)).toBeHidden();
          }
        } else if (tc.input.actor === 'user' && tc.input.userActionButton) {
          const loginPage = new LoginPage(page);
          const userOrdersPage = new UserOrdersPage(page);

          await loginPage.login(tempUser.email, tempUser.password);
          await expect(page).toHaveURL(`${SUT_URLS.webUser}/`);
          await userOrdersPage.goto();

          await expect(userOrdersPage.orderRow(orderId)).toBeVisible();
          const { httpStatus } = await userOrdersPage.clickCancelAndWaitForResponse(
            orderId,
            tc.input.userActionButton,
          );
          expect(httpStatus).toBe(tc.expected.httpStatus ?? 200);

          if (tc.expected.expectedLabel) {
            await expect(userOrdersPage.statusBadge(orderId)).toHaveText(
              tc.expected.expectedLabel,
            );
          }

          for (const btn of tc.expected.hiddenButtons ?? []) {
            await expect(userOrdersPage.actionButton(orderId, btn)).toBeHidden();
          }
        }

        if (tc.expected.expectedStatus) {
          const orderAfter = await getOrderById(request, orderId);
          expect(orderAfter.status).toBe(tc.expected.expectedStatus);
        }
        return;
      }

      // ============================================================
      // 4. UI + API NEGATIVE CASES (FR10-TC14 canceled->delivered, FR10-TC15 user cancel shipping)
      // ============================================================
      if (tc.input.actor === 'admin') {
        const adminOrdersPage = new AdminOrdersPage(page);
        await adminOrdersPage.loginAndOpenOrders(
          DEFAULT_ACCOUNTS.admin.email,
          DEFAULT_ACCOUNTS.admin.password,
        );

        await expect(adminOrdersPage.statusBadge(orderId)).toHaveText(statusLabels[initialStatus]);
        for (const hiddenBtn of tc.expected.hiddenButtons ?? []) {
          await expect
            .soft(
              adminOrdersPage.actionButton(orderId, hiddenBtn),
              `FR-10: Admin UI must NOT show button "${hiddenBtn}" when order is "${initialStatus}"`,
            )
            .toBeHidden();
        }

        const apiRes = await updateOrderStatusAsAdmin(
          request,
          adminToken,
          orderId,
          tc.input.payload?.status ?? tc.input.toStatus ?? '',
        );
        expect
          .soft(apiRes.status(), `FR-10: Admin API must reject ${initialStatus} -> ${tc.input.toStatus}`)
          .toBe(tc.expected.httpStatus ?? 400);

        const orderAfter = await getOrderById(request, orderId);
        expect(orderAfter.status).toBe(tc.expected.expectedStatus ?? initialStatus);
        return;
      }

      if (tc.input.actor === 'user') {
        const loginPage = new LoginPage(page);
        const userOrdersPage = new UserOrdersPage(page);

        await loginPage.login(tempUser.email, tempUser.password);
        await expect(page).toHaveURL(`${SUT_URLS.webUser}/`);
        await userOrdersPage.goto();

        await expect(userOrdersPage.statusBadge(orderId)).toHaveText(statusLabels[initialStatus]);
        for (const hiddenBtn of tc.expected.hiddenButtons ?? []) {
          await expect
            .soft(
              userOrdersPage.actionButton(orderId, hiddenBtn),
              `FR-10: User UI must NOT show button "${hiddenBtn}" when order is "${initialStatus}"`,
            )
            .toBeHidden();
        }

        const apiRes = await cancelOrderAsUser(request, tempUser.token, orderId);
        expect
          .soft(apiRes.status(), `FR-10: User API must reject canceling "${initialStatus}" order`)
          .toBe(tc.expected.httpStatus ?? 400);

        const orderAfter = await getOrderById(request, orderId);
        expect(orderAfter.status).toBe(tc.expected.expectedStatus ?? initialStatus);
      }
    });
  }
});
