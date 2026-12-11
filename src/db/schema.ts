import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // CUSTOMER | KITCHEN | ADMIN
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').unique(), // Firebase Auth UID (nullable for email/password accounts)
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'), // scrypt hash for email/password users
    phone: text('phone').default(''),
    address: text('address').default(''),
    roleId: integer('role_id')
      .references(() => roles.id)
      .notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    mustChangePassword: boolean('must_change_password').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_users_role_id').on(table.roleId)],
);

export const foodCategories = pgTable('food_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description').default('').notNull(),
  sortOrder: integer('sort_order').default(0).notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const menuItems = pgTable(
  'menu_items',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => foodCategories.id, { onDelete: 'restrict' })
      .notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    description: text('description').notNull(),
    priceCents: integer('price_cents').notNull(),
    imageUrl: text('image_url').default('').notNull(),
    ingredients: text('ingredients').default('').notNull(),
    isVeg: boolean('is_veg').default(false).notNull(),
    isAvailable: boolean('is_available').default(true).notNull(),
    isFeatured: boolean('is_featured').default(false).notNull(),
    prepTimeMinutes: integer('prep_time_minutes').default(15).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_menu_items_category').on(table.categoryId),
    index('idx_menu_items_available').on(table.isAvailable),
  ],
);

export const restaurantTables = pgTable('restaurant_tables', {
  id: serial('id').primaryKey(),
  tableNumber: text('table_number').notNull().unique(),
  name: text('name').notNull(),
  capacity: integer('capacity').notNull(),
  locationArea: text('location_area').default('Main Dining').notNull(),
  isAvailable: boolean('is_available').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reservations = pgTable(
  'reservations',
  {
    id: serial('id').primaryKey(),
    reservationCode: text('reservation_code').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    tableId: integer('table_id')
      .references(() => restaurantTables.id, { onDelete: 'restrict' })
      .notNull(),
    customerName: text('customer_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    customerPhone: text('customer_phone').notNull(),
    reservationDate: text('reservation_date').notNull(), // YYYY-MM-DD
    timeSlot: text('time_slot').notNull(), // HH:MM
    partySize: integer('party_size').notNull(),
    status: text('status').default('PENDING').notNull(), // PENDING | CONFIRMED | REJECTED | CANCELLED | COMPLETED
    specialRequests: text('special_requests').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_reservations_user').on(table.userId),
    index('idx_reservations_date_slot').on(table.reservationDate, table.timeSlot),
    uniqueIndex('uniq_active_table_slot')
      .on(table.tableId, table.reservationDate, table.timeSlot)
      .where(sql`status IN ('PENDING', 'CONFIRMED')`),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: serial('id').primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    orderType: text('order_type').notNull(), // DINE_IN | DELIVERY | PICKUP
    tableId: integer('table_id').references(() => restaurantTables.id, {
      onDelete: 'set null',
    }),
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone').notNull(),
    deliveryAddress: text('delivery_address').default('').notNull(),
    specialInstructions: text('special_instructions').default('').notNull(),
    status: text('status').default('PENDING').notNull(), // PENDING | CONFIRMED | PREPARING | READY | COMPLETED | CANCELLED
    subtotalCents: integer('subtotal_cents').notNull(),
    taxCents: integer('tax_cents').notNull(),
    totalCents: integer('total_cents').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_orders_user').on(table.userId),
    index('idx_orders_status').on(table.status),
    index('idx_orders_created').on(table.createdAt),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull(),
    menuItemId: integer('menu_item_id').references(() => menuItems.id, {
      onDelete: 'set null',
    }),
    itemNameSnapshot: text('item_name_snapshot').notNull(),
    unitPriceCentsSnapshot: integer('unit_price_cents_snapshot').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalCents: integer('line_total_cents').notNull(),
    itemInstructions: text('item_instructions').default('').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_order_items_order').on(table.orderId)],
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    orderId: integer('order_id')
      .references(() => orders.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'restrict' })
      .notNull(),
    method: text('method').notNull(), // CASH_AT_RESTAURANT | DEMO_CARD | DEMO_UPI
    status: text('status').default('PENDING').notNull(), // PENDING | PAID | FAILED | REFUNDED
    amountCents: integer('amount_cents').notNull(),
    transactionRef: text('transaction_ref').notNull(),
    isDemo: boolean('is_demo').default(true).notNull(),
    paidAt: timestamp('paid_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_payments_user').on(table.userId)],
);

export const reviews = pgTable(
  'reviews',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    menuItemId: integer('menu_item_id').references(() => menuItems.id, {
      onDelete: 'set null',
    }),
    authorName: text('author_name').notNull(),
    authorRole: text('author_role').default('Verified Guest').notNull(),
    rating: integer('rating').notNull(),
    comment: text('comment').notNull(),
    isPublished: boolean('is_published').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_reviews_menu_item').on(table.menuItemId)],
);

export const authBootstrap = pgTable('auth_bootstrap', {
  id: integer('id').primaryKey(),
  adminPasswordHash: text('admin_password_hash').notNull(),
  claimedByEmail: text('claimed_by_email').notNull(),
  claimedAt: timestamp('claimed_at').defaultNow().notNull(),
});

// Drizzle Relations
export const rolesRelations = relations(roles, ({ many }) => ({
  users: many(users),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  role: one(roles, { fields: [users.roleId], references: [roles.id] }),
  orders: many(orders),
  reservations: many(reservations),
  payments: many(payments),
  reviews: many(reviews),
}));

export const foodCategoriesRelations = relations(foodCategories, ({ many }) => ({
  items: many(menuItems),
}));

export const menuItemsRelations = relations(menuItems, ({ one, many }) => ({
  category: one(foodCategories, {
    fields: [menuItems.categoryId],
    references: [foodCategories.id],
  }),
  orderItems: many(orderItems),
  reviews: many(reviews),
}));

export const restaurantTablesRelations = relations(restaurantTables, ({ many }) => ({
  reservations: many(reservations),
  orders: many(orders),
}));

export const reservationsRelations = relations(reservations, ({ one }) => ({
  user: one(users, { fields: [reservations.userId], references: [users.id] }),
  table: one(restaurantTables, {
    fields: [reservations.tableId],
    references: [restaurantTables.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  table: one(restaurantTables, {
    fields: [orders.tableId],
    references: [restaurantTables.id],
  }),
  items: many(orderItems),
  payment: one(payments),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, { fields: [orderItems.orderId], references: [orders.id] }),
  menuItem: one(menuItems, {
    fields: [orderItems.menuItemId],
    references: [menuItems.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  order: one(orders, { fields: [payments.orderId], references: [orders.id] }),
  user: one(users, { fields: [payments.userId], references: [users.id] }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  user: one(users, { fields: [reviews.userId], references: [users.id] }),
  menuItem: one(menuItems, {
    fields: [reviews.menuItemId],
    references: [menuItems.id],
  }),
}));
