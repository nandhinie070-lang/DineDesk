export type UserRoleName = 'CUSTOMER' | 'KITCHEN' | 'ADMIN';

export type OrderType = 'DINE_IN' | 'DELIVERY' | 'PICKUP';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED';

export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED';

export type PaymentMethod = 'CASH_AT_RESTAURANT' | 'DEMO_CARD' | 'DEMO_UPI';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface AuthUser {
  id: number;
  uid: string | null;
  name: string;
  email: string;
  phone: string;
  address: string;
  role: UserRoleName;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export interface FoodCategoryDTO {
  id: number;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MenuItemDTO {
  id: number;
  categoryId: number;
  categoryName?: string;
  categorySlug?: string;
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  imageUrl: string;
  ingredients: string;
  isVeg: boolean;
  isAvailable: boolean;
  isFeatured: boolean;
  prepTimeMinutes: number;
}

export interface RestaurantTableDTO {
  id: number;
  tableNumber: string;
  name: string;
  capacity: number;
  locationArea: string;
  isAvailable: boolean;
}

export interface ReservationDTO {
  id: number;
  reservationCode: string;
  userId: number;
  tableId: number;
  tableNumber?: string;
  tableName?: string;
  tableCapacity?: number;
  locationArea?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  reservationDate: string;
  timeSlot: string;
  partySize: number;
  status: ReservationStatus;
  specialRequests: string;
  createdAt: string;
}

export interface OrderItemDTO {
  id: number;
  menuItemId: number | null;
  itemNameSnapshot: string;
  unitPriceCentsSnapshot: number;
  quantity: number;
  lineTotalCents: number;
  itemInstructions: string;
}

export interface PaymentDTO {
  id: number;
  orderId: number;
  method: PaymentMethod;
  status: PaymentStatus;
  amountCents: number;
  transactionRef: string;
  isDemo: boolean;
  paidAt: string | null;
}

export interface OrderDTO {
  id: number;
  orderNumber: string;
  userId: number;
  orderType: OrderType;
  tableId: number | null;
  tableNumber?: string | null;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  specialInstructions: string;
  status: OrderStatus;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
  payment: PaymentDTO | null;
}

export interface ReviewDTO {
  id: number;
  menuItemId: number | null;
  authorName: string;
  authorRole: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface CartItem {
  menuItem: MenuItemDTO;
  quantity: number;
  instructions: string;
}

export const ORDER_STATUS_FLOW: OrderStatus[] = [
  'PENDING',
  'CONFIRMED',
  'PREPARING',
  'READY',
  'COMPLETED',
];

export const RESERVATION_TIME_SLOTS = [
  '11:30',
  '12:30',
  '13:30',
  '17:30',
  '18:30',
  '19:30',
  '20:30',
  '21:30',
];

export const TAX_RATE = 0.08; // 8% restaurant tax computed authoritatively on server
