export interface ApiCredentials {
  apiId: number;
  apiHash: string;
}

export interface LoginPreparation {
  checked: boolean;
  apiIdIssue: string;
  apiHashIssue: string;
  libraryAvailable: boolean;
}

const API_ID_ISSUE: string = 'API ID 应为 1 至 2147483647 的十进制整数';
const API_HASH_ISSUE: string = 'API Hash 应为 32 位十六进制字符';

function apiIdIssue(value: number): string {
  return Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? '' : API_ID_ISSUE;
}

function apiHashIssue(value: string): string {
  return typeof value === 'string' && value.length === 32 && /^[0-9a-fA-F]{32}$/.test(value) ? '' : API_HASH_ISSUE;
}

function apiIdTextIssue(value: string): string {
  const text = value.trim();
  return /^[0-9]{1,10}$/.test(text) ? apiIdIssue(Number(text)) : API_ID_ISSUE;
}

export function emptyLoginPreparation(): LoginPreparation {
  return { checked: false, apiIdIssue: '', apiHashIssue: '', libraryAvailable: false };
}

// This result contains no credential values and has no transport, storage or account side effects.
export function inspectLoginPreparation(apiId: string, apiHash: string, libraryAvailable: boolean): LoginPreparation {
  return { checked: true, apiIdIssue: apiIdTextIssue(apiId), apiHashIssue: apiHashIssue(apiHash.trim()), libraryAvailable };
}

export function parseApiCredentials(apiId: string, apiHash: string): ApiCredentials {
  const issue = apiIdTextIssue(apiId) || apiHashIssue(apiHash.trim());
  if (issue) throw new Error(issue);
  return { apiId: Number(apiId.trim()), apiHash: apiHash.trim() };
}

// Enforce the same int32 boundary for callers that do not go through the welcome page.
export function validateApiCredentials(apiId: number, apiHash: string): void {
  const issue = apiIdIssue(apiId) || apiHashIssue(apiHash);
  if (issue) throw new Error(issue);
}
