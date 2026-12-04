import { z } from 'zod';

export const STAFF_ROLES = ['owner', 'courier'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type StaffUiRole = 'ADMIN' | 'COURIER';

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Format email tidak valid'),
    password: z.string().min(6, 'Password minimal 6 karakter').max(100),
  })
  .strict();

export type LoginDto = z.infer<typeof loginSchema>;
