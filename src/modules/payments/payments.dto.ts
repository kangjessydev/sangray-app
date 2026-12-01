import { z } from 'zod';

export const updatePaymentSettingsSchema = z
  .object({
    bankTransfer: z
      .object({
        bankName: z.string().trim().min(2, { message: 'Nama bank minimal 2 karakter' }).max(50),
        accountNumber: z.string().trim().min(5, { message: 'Nomor rekening minimal 5 karakter' }).max(50),
        accountHolder: z.string().trim().min(2, { message: 'Nama pemilik rekening minimal 2 karakter' }).max(100),
        instruction: z.string().max(500).optional(),
      })
      .strict(),
    gopayQris: z
      .object({
        merchantName: z.string().trim().min(2, { message: 'Nama merchant minimal 2 karakter' }).max(100),
        qrisImageUrl: z.string().trim().max(2_900_000).optional().or(z.literal('')),
        instruction: z.string().max(500).optional(),
      })
      .strict(),
  })
  .strict();

export type UpdatePaymentSettingsDto = z.infer<typeof updatePaymentSettingsSchema>;

export const confirmPaymentSchema = z
  .object({
    transactionReference: z.string().trim().max(100).optional(),
    note: z.string().trim().max(255).optional(),
  })
  .strict();

export type ConfirmPaymentDto = z.infer<typeof confirmPaymentSchema>;
