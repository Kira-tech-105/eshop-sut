import { test, expect } from '@playwright/test';
import { SUT_URLS } from '../utils/env';

test.describe('Smoke Tests - EShop SUT', () => {
  test('should open Web User home page', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.ok()).toBeTruthy();

    await expect(page).toHaveURL(new RegExp(`^${SUT_URLS.webUser}/?$`));
    await expect(page.getByRole('link', { name: 'EShop' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Đăng nhập' })).toBeVisible();
  });

  test('should open Web Admin login page', async ({ page }) => {
    const response = await page.goto(SUT_URLS.webAdmin);
    expect(response?.ok()).toBeTruthy();

    await expect(page).toHaveURL(new RegExp(`^${SUT_URLS.webAdmin}/?$`));
    await expect(page.getByRole('heading', { name: 'Admin Login' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
  });
});
