import { expect, test } from '@playwright/test';
import { MortgageSearchPage } from '../src/pages/MortgageSearchPage';
import { purchaseApplication, updatedPurchaseApplication } from '../src/test-data/mortgageData';
import { waitForMortgageResultsApiResponse } from '../src/utils/apiResponses';

test.describe('Mortgage Advice Bureau mortgage search', () => {
  test('performs a purchase mortgage search and displays result cards', async ({ page }) => {
    const mortgageSearch = new MortgageSearchPage(page);

    await mortgageSearch.goto();
    await mortgageSearch.submitPurchaseSearch(purchaseApplication);

    await mortgageSearch.verifySearchSummary(purchaseApplication);
    await expect(mortgageSearch.resultCards().first()).toContainText(/monthly payments/i);
    await expect(mortgageSearch.resultCards().first()).toContainText(/initial rate/i);
    await expect(mortgageSearch.resultCards().first()).toContainText(/product fees/i);
  });

  test('updates existing search criteria and refreshes the result set', async ({ page }) => {
    const mortgageSearch = new MortgageSearchPage(page);

    await mortgageSearch.goto();
    await mortgageSearch.submitPurchaseSearch(purchaseApplication);
    const firstResultBeforeUpdate = await mortgageSearch.resultCards().first().innerText();

    await mortgageSearch.updateSearch(updatedPurchaseApplication);

    await mortgageSearch.verifySearchSummary(updatedPurchaseApplication);
    await expect
      .poll(() => mortgageSearch.resultCards().first().innerText(), {
        message: 'First visible result should refresh after criteria are updated.'
      })
      .not.toBe(firstResultBeforeUpdate);
  });

  test('sorts mortgage results by key numeric fields', async ({ page }) => {
    const mortgageSearch = new MortgageSearchPage(page);

    await mortgageSearch.goto();
    await mortgageSearch.submitPurchaseSearch(purchaseApplication);

    for (const sortOption of ['Initial Monthly Cost', 'Initial Interest Rate', 'Product Fees'] as const) {
      await mortgageSearch.sortBy(sortOption);
      await mortgageSearch.expectVisibleResultsSortedBy(sortOption);
    }
  });

  test('applies fixed-term and payment-method filters together', async ({ page }) => {
    const mortgageSearch = new MortgageSearchPage(page);

    await mortgageSearch.goto();
    await mortgageSearch.submitPurchaseSearch(purchaseApplication);
    await mortgageSearch.applyFilters({ fixedTerm: '5 years', paymentMethod: 'Repayment' });

    await mortgageSearch.expectVisibleResultsMatchFilters({ fixedTerm: '5 years', paymentMethod: 'Repayment' });
  });

  test('matches UI result count with backend API totalCount', async ({ page }) => {
    const mortgageSearch = new MortgageSearchPage(page);

    await mortgageSearch.goto();
    const apiResult = await waitForMortgageResultsApiResponse(page, () => mortgageSearch.submitPurchaseSearch(purchaseApplication));

    const uiCount = await mortgageSearch.displayedTotalCount();
    expect(uiCount, `UI count should match API count from ${apiResult.countSource} at ${apiResult.url}`).toBe(apiResult.totalCount);
  });
});
