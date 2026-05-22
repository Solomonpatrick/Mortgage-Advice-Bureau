# Mortgage Advice Bureau QA Automation Assignment

This repository contains a Playwright TypeScript automation framework for the Mortgage Advice Bureau mortgage search journey at:

https://www.mortgageadvicebureau.com/find-a-mortgage/

## Tool Choice

Playwright with TypeScript was chosen because it supports modern browser automation, resilient locators, network interception, traces, screenshots, and video capture from a single test runner. Those features map directly to the assignment requirement to validate UI behaviour and compare the UI result count with the backend `totalCount`.

## Framework Structure

- `tests/mortgage-search.spec.ts` contains the executable scenarios.
- `src/pages/MortgageSearchPage.ts` contains the Page Object Model for the search form, update panel, filter/sort controls, results, and result metrics.
- `src/test-data/mortgageData.ts` keeps synthetic mortgage application data separate from test logic.
- `src/utils/apiResponses.ts` captures the first JSON network response containing a numeric `totalCount`.
- `src/utils/numberParsing.ts` centralises currency, percentage, and numeric parsing used by sorting and count assertions.

The page object prefers accessible locators such as roles and labels. The public page contains duplicated and conditional form sections, so the implementation also includes fallback strategies for locating the visible input/control near the relevant text.

## Covered Scenarios

1. Search using realistic residential purchase data and verify result cards render with mortgage metrics.
2. Update existing criteria and verify the borrowing summary/result set refreshes.
3. Sort results by numeric fields and assert visible cards are in ascending order.
4. Apply fixed-term and payment-method filters together and assert visible results reflect the filters where the data is exposed in the result card.
5. Capture the backend response with `totalCount` and compare it with the result count displayed by the UI.

## Running Tests

Install dependencies:

```bash
npm install
npx playwright install
```

Run the suite:

```bash
npm test
```

Useful alternatives:

```bash
npm run test:headed
npm run test:debug
npm run report
npm run typecheck
```

## API Count Validation Strategy

The API validation uses Playwright network interception around the search action. The helper waits for the successful JSON mortgage-results response and prefers a numeric `totalCount` when the backend exposes one.

The current live endpoint returns `resultsViewModel.results` with pagination metadata rather than a literal `totalCount`, so the helper falls back to the returned page-result array length. The test compares that API count with the UI result count for the visible page. If a future API version restores `totalCount`, the same helper will use it automatically.

## Reporting and Failure Evidence

Playwright HTML reporting is enabled. On failure, the framework retains:

- trace files for action-by-action debugging,
- screenshots,
- videos.

The default CI retry policy is two retries with one worker to reduce noise from the live public site. Local runs use no retries so failures are visible immediately.

## Flakiness and Maintainability

The suite avoids fixed sleeps and waits for user-visible state, result cards, and network responses. Live public sites can still be affected by third-party scripts, cookie banners, content changes, and transient backend latency.

Flaky tests should be managed by:

- reviewing Playwright traces before changing assertions,
- separating genuine product defects from environment/network instability,
- tagging or quarantining unstable scenarios only with an owner and expiry date,
- tracking retry rate over time in CI.

An optional AI-assisted self-healing approach could analyse failed traces and DOM snapshots to suggest locator updates, but changes should still require human review because self-healing locators can hide real UI regressions.

## Assumptions and Trade-offs

- Tests run against the live public site, so they provide realistic coverage but may be less deterministic than mocked contract tests.
- Sorting and count validation check visible result cards. If the site paginates, deeper cross-page validation would require collecting results across all pages.
- Filter validation asserts exposed result-card data. If the UI does not display a selected filter attribute in each card, the same framework can be extended to validate the filtered API payload.
- The framework is intentionally compact for an assessment while still separating page actions, test data, parsing, and API response handling.
