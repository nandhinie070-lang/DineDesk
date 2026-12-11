import { z } from 'zod';

export function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/images/') || url.startsWith('/uploads/')) return true;
  if (url.startsWith('svg://')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address').max(150),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  phone: z.string().trim().max(30).optional().default(''),
  address: z.string().trim().max(300).optional().default(''),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const adminClaimSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(150),
  password: z.string().min(8, 'Admin password must be at least 8 characters').max(128),
});

export const adminPasscodeSchema = z.object({
  passcode: z.string().min(1, 'Passcode is required'),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(30).default(''),
  address: z.string().trim().max(300).default(''),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(240).optional().default(''),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const menuItemSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(500),
  priceCents: z.number().int().min(50).max(500000),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine(isSafeImageUrl, 'Invalid image URL protocol')
    .optional()
    .default(''),
  ingredients: z.string().trim().max(400).optional().default(''),
  isVeg: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  prepTimeMinutes: z.number().int().min(1).max(180).default(15),
});

export const createOrderSchema = z.object({
  orderType: z.enum(['DINE_IN', 'DELIVERY', 'PICKUP']),
  tableId: z.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(2).max(80),
  customerPhone: z.string().trim().min(6).max(30),
  deliveryAddress: z.string().trim().max(300).optional().default(''),
  specialInstructions: z.string().trim().max(400).optional().default(''),
  paymentMethod: z.enum(['CASH_AT_RESTAURANT', 'DEMO_CARD', 'DEMO_UPI']),
  items: z
    .array(
      z.object({
        menuItemId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(50),
        instructions: z.string().trim().max(200).optional().default(''),
      }),
    )
    .min(1, 'Order must contain at least one item')
    .max(50),
});

export const orderStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED']),
});

export const createReservationSchema = z.object({
  tableId: z.number().int().positive(),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/, 'Select a valid time slot'),
  partySize: z.number().int().min(1).max(20),
  customerName: z.string().trim().min(2).max(80),
  customerEmail: z.string().trim().email().max(150),
  customerPhone: z.string().trim().min(6).max(30),
  specialRequests: z.string().trim().max(300).optional().default(''),
});

export const reservationStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED']),
});

export const tableSchema = z.object({
  tableNumber: z.string().trim().min(1).max(20),
  name: z.string().trim().min(2).max(80),
  capacity: z.number().int().min(1).max(24),
  locationArea: z.string().trim().min(2).max(60).default('Main Dining'),
  isAvailable: z.boolean().default(true),
});

export const staffCreateSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(150),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
    generateTemporaryPassword: z.boolean().optional().default(false),
    requirePasswordChange: z.boolean().optional().default(true),
    phone: z.string().trim().max(30).optional().default(''),
  })
  .refine(
    (data) => data.generateTemporaryPassword || (typeof data.password === 'string' && data.password.length >= 8),
    {
      message: 'Provide an initial password (at least 8 characters) or select temporary password generation.',
      path: ['password'],
    },
  );

export const staffUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  isActive: z.boolean().optional(),
});

export const staffResetPasswordSchema = z
  .object({
    mode: z.enum(['generate', 'manual']).default('generate'),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128).optional(),
    requirePasswordChange: z.boolean().optional().default(true),
  })
  .refine(
    (data) => data.mode === 'generate' || (typeof data.newPassword === 'string' && data.newPassword.length >= 8),
    {
      message: 'Enter a temporary password of at least 8 characters.',
      path: ['newPassword'],
    },
  );

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128)
      .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), {
        message: 'New password must include at least one letter and one number',
      }),
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must differ from your current temporary password.',
    path: ['newPassword'],
  });

export const customerStatusSchema = z.object({
  isActive: z.boolean(),
});

export const reviewCreateSchema = z.object({
  menuItemId: z.number().int().positive().nullable().optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(500),
});
