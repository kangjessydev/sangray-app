export const MIN_REAL_REVIEWS = 5;
export const BASELINE_RATING = 4.8;

export interface ColdStartRatingSummary {
  displayRating: number;
  realAverage: number;
  realReviewCount: number;
  minRealReviews: number;
  baselineRating: number;
  isUsingRealOnly: boolean;
}

/**
 * Menghitung rating tampilan menggunakan pendekatan Cold-Start Bayesian Blend
 * (merujuk riset Spiegel Research Center, Northwestern University).
 *
 * - Saat realReviewCount <= 0: tampilkan baseline 4.8, realAverage 0, isUsingRealOnly false.
 * - Saat 0 < realReviewCount < 5: Bayesian blend antara sisa bobot baseline dan total rating nyata.
 * - Saat realReviewCount >= 5: 100% menggunakan rata-rata rating nyata.
 */
export function computeColdStartRating(
  realReviewCount: number,
  sumRealRatings: number,
): ColdStartRatingSummary {
  const safeCount =
    Number.isFinite(realReviewCount) && realReviewCount > 0 ? Math.floor(realReviewCount) : 0;
  const safeSum = Number.isFinite(sumRealRatings) && sumRealRatings > 0 ? sumRealRatings : 0;

  if (safeCount <= 0) {
    return {
      displayRating: BASELINE_RATING,
      realAverage: 0,
      realReviewCount: 0,
      minRealReviews: MIN_REAL_REVIEWS,
      baselineRating: BASELINE_RATING,
      isUsingRealOnly: false,
    };
  }

  const rawRealAverage = safeSum / safeCount;
  const realAverage = Number(rawRealAverage.toFixed(2));

  if (safeCount < MIN_REAL_REVIEWS) {
    const blended =
      ((MIN_REAL_REVIEWS - safeCount) * BASELINE_RATING + safeSum) / MIN_REAL_REVIEWS;
    return {
      displayRating: Number(blended.toFixed(1)),
      realAverage,
      realReviewCount: safeCount,
      minRealReviews: MIN_REAL_REVIEWS,
      baselineRating: BASELINE_RATING,
      isUsingRealOnly: false,
    };
  }

  return {
    displayRating: Number(rawRealAverage.toFixed(1)),
    realAverage,
    realReviewCount: safeCount,
    minRealReviews: MIN_REAL_REVIEWS,
    baselineRating: BASELINE_RATING,
    isUsingRealOnly: true,
  };
}
