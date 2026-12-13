import { Locator, Page, expect } from '@playwright/test';
import { SUT_URLS } from '../utils/env';

export class AdminOrdersPage {
  readonly page: Page;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  readonly ordersTab: Locator;
  readonly heading: Locator;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.getByPlaceholder('Email');
    this.passwordInput = page.getByPlaceholder('Password');
    this.loginButton = page.getByRole('button', { name: 'Login', exact: true });
    this.ordersTab = page.getByText('Đơn hàng', { exact: true });
    this.heading = page.getByRole('heading', { name: 'Quản lý Đơn hàng' });
  }

  async goto(): Promise<void> {
    await this.page.goto(SUT_URLS.webAdmin);
  }

  async login(email: string, password: string): Promise<void> {
    await this.goto();
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.loginButton.click();
    await expect(this.ordersTab).toBeVisible();
  }

  async openOrdersTab(): Promise<void> {
    await this.ordersTab.click();
    await expect(this.heading).toBeVisible();
  }

  async loginAndOpenOrders(email: string, password: string): Promise<void> {
    await this.login(email, password);
    await this.openOrdersTab();
  }

  async reloadAndOpenOrders(): Promise<void> {
    await this.page.reload();
    await expect(this.ordersTab).toBeVisible();
    await this.openOrdersTab();
  }

  orderRow(orderId: number): Locator {
    return this.page.locator('tbody tr', {
      has: this.page.getByRole('cell', { name: `#${orderId}`, exact: true }),
    });
  }

  statusBadge(orderId: number): Locator {
    return this.orderRow(orderId).locator('td').nth(4).locator('span');
  }

  actionButton(orderId: number, buttonName: string): Locator {
    return this.orderRow(orderId).getByRole('button', { name: buttonName, exact: true });
  }

  async clickActionAndWaitForResponse(
    orderId: number,
    buttonName: string,
  ): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
    const dialogHandler = async (dialog: { accept: () => Promise<void> }) => {
      await dialog.accept();
    };
    this.page.once('dialog', dialogHandler);

    const responsePromise = this.page.waitForResponse(
      (res) =>
        res.url().includes(`/api/admin/orders/${orderId}/status`) &&
        res.request().method() === 'PUT',
    );

    await this.actionButton(orderId, buttonName).click();
    const res = await responsePromise;
    this.page.off('dialog', dialogHandler);

    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { httpStatus: res.status(), body };
  }
}
