import type { Page, Response } from '@playwright/test';

export type MortgageResultsApiPayload = {
  totalCount: number;
  raw: unknown;
  url: string;
  countSource: string;
};

export async function waitForMortgageResultsApiResponse(
  page: Page,
  trigger: () => Promise<unknown>,
  timeout = 30_000
): Promise<MortgageResultsApiPayload> {
  const responsePromise = page.waitForResponse(
    async (response) => isJsonResponse(response) && (await hasTotalCount(response)),
    { timeout }
  );

  await trigger();

  const response = await responsePromise;
  const raw = await response.json();
  const apiCount = findApiCount(raw);

  if (!apiCount) {
    throw new Error(`Matched response did not expose a result count: ${response.url()}`);
  }

  return {
    totalCount: apiCount.value,
    raw,
    url: response.url(),
    countSource: apiCount.source
  };
}

function isJsonResponse(response: Response): boolean {
  const contentType = response.headers()['content-type'] ?? '';
  return response.ok() && contentType.toLowerCase().includes('application/json');
}

async function hasTotalCount(response: Response): Promise<boolean> {
  try {
    const body = await response.json();
    return Boolean(findApiCount(body));
  } catch {
    return false;
  }
}

function findApiCount(value: unknown): { value: number; source: string } | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  if ('totalCount' in value && typeof value.totalCount === 'number') {
    return { value: value.totalCount, source: 'totalCount' };
  }

  if ('resultsViewModel' in value && value.resultsViewModel && typeof value.resultsViewModel === 'object') {
    const resultsViewModel = value.resultsViewModel as { results?: unknown };
    if (Array.isArray(resultsViewModel.results)) {
      return { value: resultsViewModel.results.length, source: 'resultsViewModel.results.length' };
    }
  }

  if ('results' in value && Array.isArray(value.results)) {
    return { value: value.results.length, source: 'results.length' };
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const nested = findApiCount(item);
      if (nested) {
        return nested;
      }
    }
    return undefined;
  }

  for (const nestedValue of Object.values(value)) {
    const nested = findApiCount(nestedValue);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}
