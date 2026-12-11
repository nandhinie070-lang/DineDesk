import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { asc, desc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../../db/index.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { foodCategories, menuItems, reviews } from '../../db/schema.ts';
import { optionalAuth, requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { categorySchema, menuItemSchema, reviewCreateSchema } from '../validators.ts';

export const menuRouter = Router();

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

menuRouter.get('/menu', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const search = String(req.query['search'] || '').trim().toLowerCase();
    const categorySlug = String(req.query['category'] || '').trim();
    const vegFilter = req.query['veg'];
    const includeUnavailable =
      req.query['includeUnavailable'] === 'true' && req.currentUser?.role === 'ADMIN';

    const cats = await db
      .select()
      .from(foodCategories)
      .orderBy(asc(foodCategories.sortOrder), asc(foodCategories.name));

    const items = await db
      .select({
        id: menuItems.id,
        categoryId: menuItems.categoryId,
        categoryName: foodCategories.name,
        categorySlug: foodCategories.slug,
        name: menuItems.name,
        slug: menuItems.slug,
        description: menuItems.description,
        priceCents: menuItems.priceCents,
        imageUrl: menuItems.imageUrl,
        ingredients: menuItems.ingredients,
        isVeg: menuItems.isVeg,
        isAvailable: menuItems.isAvailable,
        isFeatured: menuItems.isFeatured,
        prepTimeMinutes: menuItems.prepTimeMinutes,
      })
      .from(menuItems)
      .innerJoin(foodCategories, eq(menuItems.categoryId, foodCategories.id))
      .orderBy(desc(menuItems.isFeatured), asc(menuItems.id));

    const filtered = items.filter((item) => {
      if (!includeUnavailable && !item.isAvailable) return false;
      if (categorySlug && categorySlug !== 'all' && item.categorySlug !== categorySlug) {
        return false;
      }
      if (vegFilter === 'true' && !item.isVeg) return false;
      if (vegFilter === 'false' && item.isVeg) return false;
      if (search) {
        const hay = `${item.name} ${item.description} ${item.ingredients} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    res.json({
      categories: includeUnavailable ? cats : cats.filter((c) => c.isActive),
      items: filtered,
    });
  } catch (err) {
    console.error('Failed to load menu:', err);
    res.status(500).json({ error: 'Unable to load menu items.' });
  }
});

menuRouter.get('/menu/:id', async (req, res) => {
  try {
    await ensureSeeded();
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }

    const rows = await db
      .select({
        id: menuItems.id,
        categoryId: menuItems.categoryId,
        categoryName: foodCategories.name,
        categorySlug: foodCategories.slug,
        name: menuItems.name,
        slug: menuItems.slug,
        description: menuItems.description,
        priceCents: menuItems.priceCents,
        imageUrl: menuItems.imageUrl,
        ingredients: menuItems.ingredients,
        isVeg: menuItems.isVeg,
        isAvailable: menuItems.isAvailable,
        isFeatured: menuItems.isFeatured,
        prepTimeMinutes: menuItems.prepTimeMinutes,
      })
      .from(menuItems)
      .innerJoin(foodCategories, eq(menuItems.categoryId, foodCategories.id))
      .where(eq(menuItems.id, id))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }

    const itemReviews = await db
      .select()
      .from(reviews)
      .where(eq(reviews.menuItemId, id))
      .orderBy(desc(reviews.createdAt));

    res.json({
      item: rows[0],
      reviews: itemReviews.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Failed to load menu item details:', err);
    res.status(500).json({ error: 'Unable to load dish details.' });
  }
});

menuRouter.get('/reviews', async (_req, res) => {
  try {
    await ensureSeeded();
    const list = await db
      .select()
      .from(reviews)
      .where(eq(reviews.isPublished, true))
      .orderBy(desc(reviews.createdAt))
      .limit(12);

    res.json({
      reviews: list.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    console.error('Failed to load reviews:', err);
    res.status(500).json({ error: 'Unable to load guest reviews.' });
  }
});

menuRouter.post('/reviews', requireAuth, requireRole('CUSTOMER', 'ADMIN'), async (req: AuthRequest, res) => {
  try {
    const parsed = reviewCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review' });
      return;
    }

    const [created] = await db
      .insert(reviews)
      .values({
        userId: req.currentUser!.id,
        menuItemId: parsed.data.menuItemId ?? null,
        authorName: req.currentUser!.name,
        authorRole: 'Verified Guest',
        rating: parsed.data.rating,
        comment: parsed.data.comment,
        isPublished: true,
      })
      .returning();

    res.status(201).json({
      review: {
        ...created,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Failed to save review:', err);
    res.status(500).json({ error: 'Unable to submit review.' });
  }
});

// Admin menu & category management
menuRouter.post(
  '/admin/categories',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res) => {
    try {
      const parsed = categorySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category' });
        return;
      }

      const slug = `${toSlug(parsed.data.name)}-${crypto.randomBytes(2).toString('hex')}`;
      const [created] = await db
        .insert(foodCategories)
        .values({
          name: parsed.data.name,
          slug,
          description: parsed.data.description,
          sortOrder: parsed.data.sortOrder,
          isActive: parsed.data.isActive,
        })
        .returning();

      res.status(201).json({ category: created });
    } catch (err) {
      console.error('Create category failed:', err);
      res.status(500).json({ error: 'Unable to create category.' });
    }
  },
);

menuRouter.patch(
  '/admin/categories/:id',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res) => {
    try {
      const id = Number(req.params['id']);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid category ID.' });
        return;
      }

      const parsed = categorySchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category' });
        return;
      }

      const [updated] = await db
        .update(foodCategories)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(foodCategories.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Category not found.' });
        return;
      }
      res.json({ category: updated });
    } catch (err) {
      console.error('Update category failed:', err);
      res.status(500).json({ error: 'Unable to update category.' });
    }
  },
);

menuRouter.post('/admin/menu', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    const parsed = menuItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid menu item' });
      return;
    }

    const slug = `${toSlug(parsed.data.name)}-${crypto.randomBytes(2).toString('hex')}`;
    const [created] = await db
      .insert(menuItems)
      .values({
        ...parsed.data,
        slug,
      })
      .returning();

    res.status(201).json({ item: created });
  } catch (err) {
    console.error('Create menu item failed:', err);
    res.status(500).json({ error: 'Unable to create menu item.' });
  }
});

menuRouter.patch('/admin/menu/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }

    const parsed = menuItemSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid menu update' });
      return;
    }

    const [updated] = await db
      .update(menuItems)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(menuItems.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }

    res.json({ item: updated });
  } catch (err) {
    console.error('Update menu item failed:', err);
    res.status(500).json({ error: 'Unable to update menu item.' });
  }
});

menuRouter.delete('/admin/menu/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid menu item ID.' });
      return;
    }

    const deleted = await db
      .delete(menuItems)
      .where(eq(menuItems.id, id))
      .returning({ id: menuItems.id });

    if (!deleted[0]) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }

    res.json({ ok: true, id });
  } catch (err) {
    console.error('Delete menu item failed:', err);
    res.status(500).json({ error: 'Unable to delete menu item.' });
  }
});

menuRouter.post(
  '/admin/upload-image',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res) => {
    try {
      const { dataUrl } = req.body as { dataUrl?: string };
      if (!dataUrl || typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Image file data is required.' });
        return;
      }

      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Only PNG, JPG, and WEBP images are supported.' });
        return;
      }

      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 2 * 1024 * 1024) {
        res.status(400).json({ error: 'Image size must be 2MB or smaller.' });
        return;
      }

      const uploadDir = path.resolve(process.cwd(), 'public', 'uploads');
      fs.mkdirSync(uploadDir, { recursive: true });
      const filename = `dish_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const resolvedPath = path.resolve(uploadDir, filename);
      if (!resolvedPath.startsWith(uploadDir + path.sep)) {
        res.status(400).json({ error: 'Invalid file path.' });
        return;
      }

      fs.writeFileSync(resolvedPath, buffer);
      res.status(201).json({ imageUrl: `/uploads/${filename}` });
    } catch (err) {
      console.error('Image upload failed:', err);
      res.status(500).json({ error: 'Unable to upload image.' });
    }
  },
);
