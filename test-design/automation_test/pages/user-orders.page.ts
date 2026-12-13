import { Locator, Page, expect } from '@playwright/test';

export class UserOrdersPage {
  readonly page: Page;
  readonly heading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Lịch sử đơn hàng' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/profile');
    await expect(this.heading).toBeVisible();
  }

  async reload(): Promise<void> {
    await this.page.reload();
    await expect(this.heading).toBeVisible();
  }

  orderRow(orderId: number): Locator {
    return this.page.locator('tbody tr', {
      has: this.page.getByRole('cell', { name: `#${orderId}`, exact: true }),
    });
  }

  statusBadge(orderId: number): Locator {
    return this.orderRow(orderId).locator('td').nth(3).locator('span');
  }

  actionButton(orderId: number, buttonName: string): Locator {
    return this.orderRow(orderId).getByRole('button', { name: buttonName, exact: true });
  }

  async clickCancelAndWaitForResponse(
    orderId: number,
    buttonName = 'Hủy đơn',
  ): Promise<{ httpStatus: number; body: Record<string, unknown>; dialogMessage: string | null }> {
    let dialogMessage: string | null = null;
    const dialogPromise = this.page
      .waitForEvent('dialog', { timeout: 4000 })
      .then(async (dialog) => {
        dialogMessage = dialog.message();
        await dialog.accept();
      })
      .catch(() => {
        dialogMessage = null;
      });

    const responsePromise = this.page.waitForResponse(
      (res) =>
        res.url().includes(`/api/orders/${orderId}/cancel`) &&
        res.request().method() === 'PUT',
    );

    await this.actionButton(orderId, buttonName).click();
    const res = await responsePromise;
    await dialogPromise;

    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { httpStatus: res.status(), body, dialogMessage };
  }
}
