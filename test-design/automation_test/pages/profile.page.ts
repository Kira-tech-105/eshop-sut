import { Locator, Page } from '@playwright/test';

export interface ProfileFormData {
  name: string;
  phone: string;
  shippingAddress: string;
}

export class ProfilePage {
  readonly page: Page;
  readonly heading: Locator;
  readonly unauthenticatedNotice: Locator;
  readonly emailInput: Locator;
  readonly nameInput: Locator;
  readonly phoneInput: Locator;
  readonly shippingAddressInput: Locator;
  readonly submitButton: Locator;
  readonly headerProfileLink: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', { name: 'Hồ sơ của bạn' });
    this.unauthenticatedNotice = page.getByText('Vui lòng đăng nhập');

    // Profile.jsx labels are not bound with htmlFor, so scope textbox lookup to direct form field containers
    this.emailInput = page
      .locator('form > div', { has: page.getByText('Email (Không đổi)', { exact: true }) })
      .getByRole('textbox');
    this.nameInput = page
      .locator('form > div', { has: page.getByText('Họ Tên', { exact: true }) })
      .getByRole('textbox');
    this.phoneInput = page.getByPlaceholder('VD: 0912345678');
    this.shippingAddressInput = page.getByPlaceholder('Nhập địa chỉ của bạn');
    this.submitButton = page.getByRole('button', { name: 'Cập nhật' });
    this.headerProfileLink = page.getByRole('banner').getByRole('link', { name: /Chào,/ });
  }

  async goto(): Promise<void> {
    await this.page.goto('/profile');
  }

  async fillProfile(data: ProfileFormData): Promise<void> {
    await this.nameInput.fill(data.name);
    await this.phoneInput.fill(data.phone);
    await this.shippingAddressInput.fill(data.shippingAddress);
  }

  async submitAndCaptureDialog(waitMs = 4000): Promise<string | null> {
    let dialogMessage: string | null = null;
    const dialogPromise = this.page
      .waitForEvent('dialog', { timeout: waitMs })
      .then(async (dialog) => {
        dialogMessage = dialog.message();
        await dialog.accept();
      })
      .catch(() => {
        dialogMessage = null;
      });

    await this.submitButton.click();
    await dialogPromise;
    return dialogMessage;
  }
}
