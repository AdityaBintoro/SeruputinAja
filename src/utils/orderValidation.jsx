import { z } from 'zod'

export const CUSTOMER_NAME_REGEX = /^[a-zA-Z\s'-]+$/

export const customerNameSchema = z
  .string()
  .trim()
  .min(1, 'Nama pemesan wajib diisi.')
  .regex(CUSTOMER_NAME_REGEX, 'Nama tidak boleh memakai karakter unik atau simbol.')

export const orderInputSchema = z.object({
  customerName: customerNameSchema,
  fulfillment: z.enum(['dine-in', 'take-away']),
  notes: z.string().trim().optional().default(''),
  payment: z.enum(['gateway', 'cash']),
  cashConfirmed: z.boolean(),
})

export function validateCustomerName(value) {
  const parsed = customerNameSchema.safeParse(value ?? '')
  if (parsed.success) {
    return { valid: true, error: '', value: parsed.data }
  }
  return {
    valid: false,
    error: parsed.error.issues[0]?.message || 'Nama pemesan tidak valid.',
    value: (value ?? '').trim(),
  }
}

export function validateOrderInput(payload) {
  return orderInputSchema.safeParse(payload)
}