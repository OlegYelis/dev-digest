/** ISO timestamp → YYYY-MM-DD (UTC). */
export function formatDate(iso: string): string {
  return iso.slice(0, 10);
}
