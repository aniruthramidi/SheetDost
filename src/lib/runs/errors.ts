// Plain-language errors for non-technical users. Raw errors may contain
// customer data/tokens: never show/log them verbatim beyond key + this text.
// HTTP status codes are word-boundary matched so ids/counts that merely
// contain the digits (e.g. error 14013, row 1500) are not misclassified.
export function plainError(raw?: string | null): string {
  if (!raw) return "Something went wrong with this row.";
  const s = raw.toLowerCase();
  if (/missing unique key/.test(s)) return "This row has no unique key (for example, no email), so we could not match it in Zoho. Fill it in the sheet and retry.";
  if (/is required/.test(s)) return "A required Zoho field is empty in this row. Fill it in the sheet and retry.";
  if (/valid email/.test(s)) return "The email address in this row does not look valid. Fix it in the sheet and retry.";
  if (/valid phone/.test(s)) return "The phone number in this row does not look valid. Fix it in the sheet and retry.";
  if (/duplicate unique key/.test(s)) return "Another row in the sheet has the same unique key. Keep only one of them and retry.";
  if (/\b429\b|rate limit|too many|credit/.test(s)) return "Zoho asked us to slow down (rate limit). Wait a few minutes and retry.";
  if (/\b40[13]\b|unauthor|forbidden|invalid token|expired.*token|oauth/.test(s)) return "The connection to Google or Zoho has expired. Reconnect it on the Connections page, then retry.";
  if (/queue unavailable|redis/.test(s)) return "SheetDost could not start this run (background worker unavailable). Try again shortly.";
  if (/timed out|timeout|stuck/.test(s)) return "This run took too long and was stopped. Retry; already-synced rows will not duplicate.";
  if (/no result/.test(s)) return "Zoho did not confirm this row. Retry to check it safely — it will not duplicate.";
  if (/\b5\d\d\b|server error|econn|network|fetch failed/.test(s)) return "Zoho or Google had a temporary problem. Wait a few minutes and retry.";
  if (/pick a|choose a|map at least|must be mapped/.test(s)) return "This sync is not fully set up yet. Open the sync and finish the setup steps.";
  return "This row could not be synced. Check the row in your sheet, fix anything that looks wrong, and retry.";
}
export const plainRunError = plainError;
