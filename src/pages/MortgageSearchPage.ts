import { expect, type Locator, type Page } from '@playwright/test';
import type { MortgageApplication } from '../test-data/mortgageData';
import { formatWholePounds, parseCurrency, parseNumber, parsePercentage } from '../utils/numberParsing';

export type SortOption = 'Initial Monthly Cost' | 'Total Cost' | 'Initial Interest Rate' | 'Product Fees';

export class MortgageSearchPage {
  readonly url = '/find-a-mortgage/';

  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.installConsentOverlayHandler();
    await this.page.goto(this.url, { waitUntil: 'domcontentloaded' });
    await this.acceptCookiesIfPresent();
    await expect(this.page.getByRole('heading', { name: /find your mortgage/i })).toBeVisible();
  }

  async submitPurchaseSearch(application: MortgageApplication): Promise<void> {
    await this.chooseOption(/purchase/i);
    await this.chooseOption(/residential/i);
    await this.fillApplication(application);
    await this.clickButton(/get results/i);
    await this.waitForResults();
  }

  async updateSearch(application: MortgageApplication): Promise<void> {
    await this.openUpdatePanelIfNeeded();
    await this.fillApplication(application);
    await this.clickButton(/update results/i);
    await this.waitForResults();
  }

  async fillApplication(application: MortgageApplication): Promise<void> {
    await this.fillField(/property value/i, application.propertyValue);
    await this.fillField(/deposit/i, application.deposit);
    await this.fillField(/mortgage term/i, application.mortgageTermYears);
    await this.fillField(/income( of all applicants)?/i, application.applicantIncome);
  }

  async verifySearchSummary(application: MortgageApplication): Promise<void> {
    const borrowed = application.propertyValue - application.deposit;
    await expect(this.page.getByText(new RegExp(`Borrowing\\s+£?${formatWholePounds(borrowed)}`, 'i'))).toBeVisible();
    await expect(this.page.getByText(new RegExp(`repaying over\\s+${application.mortgageTermYears}\\s+years`, 'i'))).toBeVisible();
  }

  async waitForResults(): Promise<void> {
    await this.page.getByText(/submitting your request/i).waitFor({ state: 'hidden', timeout: 30_000 }).catch(() => undefined);
    await expect(this.resultsRegion()).toBeVisible({ timeout: 30_000 });
    await expect(this.resultCards().first()).toBeVisible({ timeout: 30_000 });
  }

  resultCards(): Locator {
    return this.productHeadings().locator('xpath=ancestor::*[contains(., "Monthly payments") and contains(., "Initial rate") and contains(., "Product fees")][1]');
  }

  async visibleResultCount(): Promise<number> {
    return this.productHeadings().count();
  }

  async displayedTotalCount(): Promise<number> {
    const countText = this.page.getByText(/^\s*\d[\d,]*\s+(mortgage results|results|deals)\b/i).first();
    if (await countText.isVisible().catch(() => false)) {
      return parseNumber(await countText.innerText());
    }

    return this.visibleResultCount();
  }

  async sortBy(option: SortOption): Promise<void> {
    await this.openFilterSortPanelIfNeeded();

    const sortSelect = this.page.getByLabel(/sort by/i).first();
    if (await sortSelect.isVisible().catch(() => false)) {
      await this.selectOptionByText(sortSelect, new RegExp(option, 'i'));
    } else {
      await this.clickControlNearText(/sort by/i, new RegExp(option, 'i'));
    }

    await this.waitForResults();
  }

  async applyFilters(filters: { fixedTerm?: '2 years' | '3 years' | '5 years'; paymentMethod?: 'Repayment' | 'Interest Only' }): Promise<void> {
    await this.openFilterSortPanelIfNeeded();

    if (filters.fixedTerm) {
      await this.setFilter(/fixed term/i, new RegExp(filters.fixedTerm, 'i'));
    }

    if (filters.paymentMethod) {
      await this.setFilter(/payment method/i, new RegExp(filters.paymentMethod, 'i'));
    }

    await this.waitForResults();
  }

  async expectVisibleResultsSortedBy(option: SortOption): Promise<void> {
    const values = await this.getVisibleMetricValues(option);
    expect(values.length, `Expected at least two visible values for ${option}.`).toBeGreaterThanOrEqual(2);
    expect(values, `${option} values should be sorted ascending.`).toEqual([...values].sort((a, b) => a - b));
  }

  async expectVisibleResultsMatchFilters(filters: { fixedTerm?: string; paymentMethod?: string }): Promise<void> {
    const cards = this.resultCards();
    const count = await cards.count();
    expect(count, 'Expected at least one result after filters are applied.').toBeGreaterThan(0);

    if (filters.paymentMethod) {
      expect(await this.selectedOptionText(/payment method/i)).toMatch(new RegExp(filters.paymentMethod, 'i'));
    }

    for (let index = 0; index < Math.min(count, 5); index += 1) {
      const text = await cards.nth(index).innerText();
      if (filters.fixedTerm) {
        expect(text, `Result ${index + 1} should include fixed term ${filters.fixedTerm}.`).toMatch(fixedTermEvidencePattern(filters.fixedTerm));
      }
      if (filters.paymentMethod && /\b(repayment|interest only)\b/i.test(text)) {
        expect(text, `Result ${index + 1} should include payment method ${filters.paymentMethod}.`).toMatch(new RegExp(filters.paymentMethod, 'i'));
      }
    }
  }

  async getVisibleMetricValues(option: SortOption): Promise<number[]> {
    const metric = metricLabel(option);
    const cards = this.resultCards();
    const count = await cards.count();
    const values: number[] = [];

    for (let index = 0; index < Math.min(count, 10); index += 1) {
      const text = await cards.nth(index).innerText();
      const value = extractMetricValue(text, metric);
      if (typeof value === 'number') {
        values.push(value);
      }
    }

    return values;
  }

  private resultsRegion(): Locator {
    return this.page.getByText(/here's what your next mortgage could look like/i).or(this.page.getByRole('heading', { name: /mortgage result/i })).first();
  }

  private productHeadings(): Locator {
    return this.page.getByRole('heading', { name: /^Product \d+:/i });
  }

  private async installConsentOverlayHandler(): Promise<void> {
    await this.page.addInitScript(() => {
      const dismissOneTrust = () => {
        document.querySelector<HTMLElement>('#onetrust-accept-btn-handler')?.click();
        document.querySelectorAll('#onetrust-consent-sdk, .onetrust-pc-dark-filter').forEach((element) => element.remove());
      };

      dismissOneTrust();
      window.setInterval(dismissOneTrust, 250);

      const startObserver = () => {
        if (!document.documentElement) {
          return;
        }

        new MutationObserver(dismissOneTrust).observe(document.documentElement, {
          childList: true,
          subtree: true
        });
      };

      if (document.documentElement) {
        startObserver();
      } else {
        document.addEventListener('DOMContentLoaded', startObserver, { once: true });
      }
    });
  }

  private async acceptCookiesIfPresent(): Promise<void> {
    await this.page.evaluate(() => {
      document.querySelector<HTMLElement>('#onetrust-accept-btn-handler')?.click();
      document.querySelectorAll('#onetrust-consent-sdk, .onetrust-pc-dark-filter').forEach((element) => element.remove());
    });
  }

  private async chooseOption(name: RegExp): Promise<void> {
    await this.acceptCookiesIfPresent();
    const roleOption = this.page.getByRole('radio', { name }).or(this.page.getByRole('button', { name })).first();
    if (await roleOption.isVisible().catch(() => false)) {
      await roleOption.click();
      return;
    }

    await this.page.getByText(name).first().click();
  }

  private async clickButton(name: RegExp): Promise<void> {
    await this.acceptCookiesIfPresent();
    const button = this.page.getByRole('button', { name }).first();
    if (await button.isVisible().catch(() => false)) {
      await button.click();
      return;
    }

    await this.page.getByText(name).first().click();
  }

  private async fillField(label: RegExp, value: number): Promise<void> {
    await this.acceptCookiesIfPresent();
    const text = String(value);
    const labelled = await this.firstVisible(this.page.getByLabel(label));
    if (labelled) {
      await this.fillAndCommit(labelled, text);
      return;
    }

    const input = await this.firstVisibleInputAfterText(label);
    await this.fillAndCommit(input, text);
  }

  private async fillAndCommit(field: Locator, value: string): Promise<void> {
    await field.click();
    await field.press('Control+A');
    await field.press('Backspace');
    await field.pressSequentially(value, { delay: 5 });
    await field.blur();
    await field.dispatchEvent('change');
  }

  private async firstVisibleInputAfterText(label: RegExp): Promise<Locator> {
    const labels = this.page.getByText(label);
    const labelCount = await labels.count();

    for (let index = 0; index < labelCount; index += 1) {
      const textLocator = labels.nth(index);
      if (!(await textLocator.isVisible().catch(() => false))) {
        continue;
      }

      const input = textLocator.locator('xpath=following::input[not(@type="hidden")][1]');
      if (await input.isVisible().catch(() => false)) {
        return input;
      }
    }

    const allInputs = this.page.locator('input:not([type="hidden"])');
    const inputCount = await allInputs.count();
    for (let index = 0; index < inputCount; index += 1) {
      const candidate = allInputs.nth(index);
      if (await candidate.isVisible().catch(() => false)) {
        return candidate;
      }
    }

    throw new Error(`Could not find a visible input for field ${label}.`);
  }

  private async firstVisible(locator: Locator): Promise<Locator | undefined> {
    const count = await locator.count();

    for (let index = 0; index < count; index += 1) {
      const candidate = locator.nth(index);
      if (await candidate.isVisible().catch(() => false)) {
        return candidate;
      }
    }

    return undefined;
  }

  private async openUpdatePanelIfNeeded(): Promise<void> {
    const propertyValue = await this.firstVisible(this.page.getByLabel(/property value/i));
    if (propertyValue) {
      return;
    }

    const buttons = this.page.getByRole('button', { name: /update|edit criteria|change criteria/i });
    const count = await buttons.count();
    for (let index = 0; index < count; index += 1) {
      const button = buttons.nth(index);
      if (await button.isVisible().catch(() => false)) {
        await button.click();
        break;
      }
    }
  }

  private async openFilterSortPanelIfNeeded(): Promise<void> {
    if (await this.page.getByText(/sort by/i).first().isVisible().catch(() => false)) {
      return;
    }

    const button = this.page.getByRole('button', { name: /filter & sort/i }).first();
    if (await button.isVisible().catch(() => false)) {
      await button.click();
    }

    await expect(this.page.getByText(/sort by/i).first()).toBeVisible();
  }

  private async setFilter(groupLabel: RegExp, option: RegExp): Promise<void> {
    await this.acceptCookiesIfPresent();
    const select = this.page.getByLabel(groupLabel).first();
    if (await select.isVisible().catch(() => false)) {
      await this.selectOptionByText(select, option);
      return;
    }

    await this.clickControlNearText(groupLabel, option);
  }

  private async selectOptionByText(select: Locator, option: RegExp): Promise<void> {
    const options = select.locator('option');
    const count = await options.count();

    for (let index = 0; index < count; index += 1) {
      const optionLocator = options.nth(index);
      const label = (await optionLocator.innerText()).trim();

      if (option.test(label)) {
        const value = await optionLocator.getAttribute('value');
        await select.selectOption(value ? { value } : { label });
        return;
      }
    }

    throw new Error(`Could not find select option matching ${option}.`);
  }

  private async selectedOptionText(label: RegExp): Promise<string> {
    const select = await this.firstVisible(this.page.getByLabel(label));
    if (!select) {
      throw new Error(`Could not find visible select for ${label}.`);
    }

    return (await select.locator('option:checked').innerText()).trim();
  }

  private async clickControlNearText(groupLabel: RegExp, option: RegExp): Promise<void> {
    const group = this.page
      .locator('fieldset, section, div')
      .filter({ hasText: groupLabel })
      .filter({ hasText: option })
      .first();

    const radio = group.getByRole('radio', { name: option }).or(group.getByRole('button', { name: option })).first();
    if (await radio.isVisible().catch(() => false)) {
      await radio.click();
      return;
    }

    await group.getByText(option).first().click();
  }
}

function metricLabel(option: SortOption): RegExp {
  switch (option) {
    case 'Initial Monthly Cost':
      return /monthly payments/i;
    case 'Total Cost':
      return /total payable|total cost/i;
    case 'Initial Interest Rate':
      return /initial rate/i;
    case 'Product Fees':
      return /product fees/i;
  }
}

function extractMetricValue(cardText: string, metricLabelPattern: RegExp): number | undefined {
  const lines = cardText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = 0; index < lines.length; index += 1) {
    if (!metricLabelPattern.test(lines[index])) {
      continue;
    }

    const sameLineValue = parseMetricValue(lines[index]);
    if (typeof sameLineValue === 'number') {
      return sameLineValue;
    }

    for (let offset = 1; offset <= 2 && index - offset >= 0; offset += 1) {
      const previousLineValue = parseMetricValue(lines[index - offset]);
      if (typeof previousLineValue === 'number') {
        return previousLineValue;
      }
    }

    for (let offset = 1; offset <= 2 && index + offset < lines.length; offset += 1) {
      const nextLineValue = parseMetricValue(lines[index + offset]);
      if (typeof nextLineValue === 'number') {
        return nextLineValue;
      }
    }
  }

  return undefined;
}

function parseMetricValue(value: string): number | undefined {
  try {
    if (value.includes('£')) {
      return parseCurrency(value);
    }
    if (value.includes('%')) {
      return parsePercentage(value);
    }
    return parseNumber(value);
  } catch {
    return undefined;
  }
}

function fixedTermEvidencePattern(fixedTerm: string): RegExp {
  const years = parseNumber(fixedTerm);
  const nominalMonths = years * 12;
  return new RegExp(`\\b${years}\\s*years?\\b|\\b${nominalMonths}\\s*months?\\b|\\b${nominalMonths + 2}\\s*months?\\b`, 'i');
}
