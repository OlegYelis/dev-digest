export interface ReviewStamp {
  id: string;
  headSha: string;
  createdAt: string;
}

const HOUR = 3_600_000;

export function reviewAgeHours(review: ReviewStamp): number {
  return Math.floor((Date.now() - new Date(review.createdAt).getTime()) / HOUR);
}

export function isReviewStale(review: ReviewStamp, currentHeadSha: string, maxAgeHours = 72): boolean {
  if (review.headSha !== currentHeadSha) return true;
  return reviewAgeHours(review) >= maxAgeHours;
}

export function formatReviewAge(review: ReviewStamp): string {
  const h = reviewAgeHours(review);
  if (h < 1) return 'just now';
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}
