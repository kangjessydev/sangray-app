import { z } from 'zod';

export const STAFF_ROLES = ['owner', 'manager', 'staff', 'courier'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export type StaffUiRole = 'ADMIN' | 'COURIER';

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Format email tidak valid'),
    password: z.string().min(6, 'Password minimal 6 karakter').max(100),
  })
  .strict();

export const createAdminSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Format email tidak valid'),
    password: z.string().min(8, 'Password admin minimal 8 karakter').max(100),
    fullName: z.string().trim().min(1, 'Nama lengkap wajib diisi').max(120),
    role: z.enum(STAFF_ROLES).default('staff'),
  })
  .strict();

export type LoginDto = z.infer<typeof loginSchema>;
export type CreateAdminDto = z.infer<typeof createAdminSchema>;
