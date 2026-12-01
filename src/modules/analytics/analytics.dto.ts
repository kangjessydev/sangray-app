import { z } from 'zod';

export const analyticsRangeEnum = z.enum(['today', '7d', '30d']);
export type AnalyticsRange = z.infer<typeof analyticsRangeEnum>;

export const analyticsOverviewQuerySchema = z
  .object({
    range: analyticsRangeEnum.optional().default('7d'),
  })
  .strict();

export type AnalyticsOverviewQueryDto = z.infer<typeof analyticsOverviewQuerySchema>;
