import { Locator, Page } from '@playwright/test';
import { SUT_URLS } from '../utils/env';

export class AdminLoginPage {
  readonly page: Page;
  readonly loginHeading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;
  readonly adminBrandHeading: Locator;
  readonly dashboardHeading: Locator;
  readonly logoutButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.loginHeading = page.getByRole('heading', { name: 'Admin Login', exact: true });
    this.emailInput = page.getByPlaceholder('Email');
    this.passwordInput = page.getByPlaceholder('Password');
    this.loginButton = page.getByRole('button', { name: 'Login', exact: true });
    this.adminBrandHeading = page.getByRole('heading', { name: 'EShop Admin', exact: true });
    this.dashboardHeading = page.getByRole('heading', { name: 'Dashboard', exact: true });
    this.logoutButton = page.getByText('Đăng xuất', { exact: true });
  }

  async goto(url: string = SUT_URLS.webAdmin): Promise<void> {
    await this.page.goto(url);
  }

  navTab(tabName: string): Locator {
    return this.page.locator('ul li', { hasText: tabName }).first();
  }

  async fillAndSubmitLogin(email: string, password: string): Promise<string | null> {
    let dialogMessage: string | null = null;
    const dialogPromise = this.page
      .waitForEvent('dialog', { timeout: 3000 })
      .then(async (dialog) => {
        dialogMessage = dialog.message();
        await dialog.accept();
      })
      .catch(() => {
        dialogMessage = null;
      });

    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.loginButton.click();
    await dialogPromise;
    return dialogMessage;
  }

  async injectLocalStorageToken(key: string, value: string): Promise<void> {
    await this.goto();
    await this.page.evaluate(
      ({ storageKey, storageValue }) => {
        localStorage.setItem(storageKey, storageValue);
      },
      { storageKey: key, storageValue: value },
    );
  }

  async getAdminToken(key = 'adminToken'): Promise<string | null> {
    return this.page.evaluate((storageKey) => localStorage.getItem(storageKey), key);
  }

  async clearStorage(): Promise<void> {
    await this.page.evaluate(() => localStorage.clear());
  }

  async logout(): Promise<void> {
    await this.logoutButton.click();
  }
}
