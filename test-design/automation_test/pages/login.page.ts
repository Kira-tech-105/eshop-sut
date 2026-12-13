import { Locator, Page } from '@playwright/test';

export class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly signInButton: Locator;
  readonly errorBanner: Locator;

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page
      .locator('form > div', { has: page.getByText('Username', { exact: true }) })
      .getByRole('textbox');
    this.passwordInput = page
      .locator('form > div', { has: page.getByText('Mật khẩu', { exact: true }) })
      .getByRole('textbox');
    this.signInButton = page.getByRole('button', { name: 'Sign In' });
    this.errorBanner = page.getByText('Đăng nhập thất bại');
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  async login(email: string, password: string): Promise<void> {
    await this.goto();
    await this.usernameInput.fill(email);
    await this.passwordInput.fill(password);
    await this.signInButton.click();
  }
}
