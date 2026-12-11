import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  foodCategories,
  menuItems,
  restaurantTables,
  reviews,
  roles,
  users,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeedInternal().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeedInternal(): Promise<void> {
  // 1. Ensure core roles exist
  const roleSeeds = [
    { name: 'CUSTOMER', description: 'Restaurant guest able to browse, order, and reserve tables.' },
    { name: 'KITCHEN', description: 'Kitchen staff managing live order preparation and fulfillment.' },
    { name: 'ADMIN', description: 'Restaurant administrator with full operational access.' },
  ];

  for (const r of roleSeeds) {
    await db.insert(roles).values(r).onConflictDoNothing({ target: roles.name });
  }

  const allRoles = await db.select().from(roles);
  const roleMap = new Map(allRoles.map((r) => [r.name, r.id]));

  // Ensure workspace owner email is provisioned as ADMIN for immediate Google Sign-In
  const adminRoleId = roleMap.get('ADMIN');
  if (adminRoleId) {
    await db
      .insert(users)
      .values({
        name: 'Restaurant Owner',
        email: 'nandhinie070@gmail.com',
        roleId: adminRoleId,
        isActive: true,
      })
      .onConflictDoNothing({ target: users.email });
  }

  // 2. Seed categories if empty
  const [{ value: catCount }] = await db.select({ value: count() }).from(foodCategories);
  if (catCount === 0) {
    await db
      .insert(foodCategories)
      .values([
        {
          name: 'Starters & Shareables',
          slug: 'starters',
          description: 'Wood-fired flatbreads, crisp seasonal greens, and small plates.',
          sortOrder: 1,
        },
        {
          name: 'Signature Mains',
          slug: 'mains',
          description: 'Sustainably sourced seafood, hearth-roasted poultry, and prime cuts.',
          sortOrder: 2,
        },
        {
          name: 'Artisan Bowls & Risotto',
          slug: 'bowls-risotto',
          description: 'Slow-simmered grains, wild mushrooms, and garden harvests.',
          sortOrder: 3,
        },
        {
          name: 'Desserts & Pastries',
          slug: 'desserts',
          description: 'House-made Italian classics and seasonal fruit tarts.',
          sortOrder: 4,
        },
        {
          name: 'Craft Beverages',
          slug: 'beverages',
          description: 'Botanical infusions, cold-pressed juices, and spiced teas.',
          sortOrder: 5,
        },
      ])
      .onConflictDoNothing();
  }

  const categories = await db.select().from(foodCategories);
  const catBySlug = new Map(categories.map((c) => [c.slug, c.id]));

  // 3. Seed menu items if empty
  const [{ value: itemCount }] = await db.select({ value: count() }).from(menuItems);
  if (itemCount === 0) {
    await db
      .insert(menuItems)
      .values([
        {
          categoryId: catBySlug.get('mains')!,
          name: 'Herb-Crusted Atlantic Salmon',
          slug: 'herb-crusted-atlantic-salmon',
          description:
            'Pan-seared center-cut salmon finished with fresh dill crust, charred green asparagus, and warm saffron beurre blanc.',
          priceCents: 2850,
          imageUrl: '/src/assets/images/dish_herb_salmon_1797013243975.jpg',
          ingredients: 'Atlantic salmon, fresh dill, thyme, asparagus, saffron, cultured butter, Meyer lemon',
          isVeg: false,
          isAvailable: true,
          isFeatured: true,
          prepTimeMinutes: 18,
        },
        {
          categoryId: catBySlug.get('bowls-risotto')!,
          name: 'Wild Mushroom & Black Truffle Risotto',
          slug: 'wild-mushroom-truffle-risotto',
          description:
            'Creamy carnaroli risotto folded with roasted chanterelles, shaved black truffle, and aged Parmigiano-Reggiano tuile.',
          priceCents: 2400,
          imageUrl: '/src/assets/images/dish_truffle_risotto_1797013243707.jpg',
          ingredients: 'Carnaroli rice, chanterelle mushrooms, black truffle, Parmigiano-Reggiano, vegetable stock, thyme',
          isVeg: true,
          isAvailable: true,
          isFeatured: true,
          prepTimeMinutes: 20,
        },
        {
          categoryId: catBySlug.get('mains')!,
          name: 'Wood-Fired Rosemary Chicken',
          slug: 'wood-fired-rosemary-chicken',
          description:
            'Pasture-raised half chicken roasted in our oak hearth with blistered heirloom carrots, fingerling potatoes, and pan jus.',
          priceCents: 2600,
          imageUrl: '/src/assets/images/dish_woodfired_chicken_1797013243494.jpg',
          ingredients: 'Free-range chicken, rosemary, heirloom carrots, fingerling potatoes, garlic, roasted pan jus',
          isVeg: false,
          isAvailable: true,
          isFeatured: true,
          prepTimeMinutes: 24,
        },
        {
          categoryId: catBySlug.get('starters')!,
          name: 'Heirloom Burrata Flatbread',
          slug: 'heirloom-burrata-flatbread',
          description:
            '72-hour fermented sourdough crust topped with Pugliese burrata, roasted cherry tomatoes, sweet basil, and cold-pressed olive oil.',
          priceCents: 1850,
          imageUrl: '/src/assets/images/dish_burrata_flatbread_1797013244834.jpg',
          ingredients: 'Sourdough, Pugliese burrata, heirloom cherry tomatoes, sweet basil, extra-virgin olive oil, sea salt',
          isVeg: true,
          isAvailable: true,
          isFeatured: true,
          prepTimeMinutes: 14,
        },
        {
          categoryId: catBySlug.get('desserts')!,
          name: 'Espresso Mascarpone Tiramisu',
          slug: 'espresso-mascarpone-tiramisu',
          description:
            'House-baked savoiardi steeped in single-origin espresso, layered with whipped mascarpone cream and dark Valrhona cocoa.',
          priceCents: 1300,
          imageUrl: '/src/assets/images/dish_espresso_tiramisu_1797013246260.jpg',
          ingredients: 'Mascarpone, single-origin espresso, ladyfingers, organic eggs, Valrhona cocoa, Madagascar vanilla',
          isVeg: true,
          isAvailable: true,
          isFeatured: true,
          prepTimeMinutes: 8,
        },
        {
          categoryId: catBySlug.get('starters')!,
          name: 'Charred Broccolini & Tahini Crunch',
          slug: 'charred-broccolini-tahini',
          description:
            'Hearth-blistered broccolini tossed with toasted sesame dukkah, lemon tahini emulsion, and pickled shallots.',
          priceCents: 1450,
          imageUrl: 'svg://greens',
          ingredients: 'Broccolini, sesame tahini, toasted hazelnuts, coriander seed, preserved lemon, red shallot',
          isVeg: true,
          isAvailable: true,
          isFeatured: false,
          prepTimeMinutes: 10,
        },
        {
          categoryId: catBySlug.get('mains')!,
          name: 'Chargrilled Lamb Cutlets',
          slug: 'chargrilled-lamb-cutlets',
          description:
            'Herb-marinated New Zealand lamb cutlets served over crushed mint pea puree with roasted garlic jus.',
          priceCents: 3400,
          imageUrl: 'svg://grill',
          ingredients: 'Lamb rack, garden mint, sweet peas, smoked garlic, cracked black pepper, olive oil',
          isVeg: false,
          isAvailable: true,
          isFeatured: false,
          prepTimeMinutes: 22,
        },
        {
          categoryId: catBySlug.get('bowls-risotto')!,
          name: 'Harissa Roasted Cauliflower Bowl',
          slug: 'harissa-cauliflower-bowl',
          description:
            'Spiced roasted cauliflower over nutty farro, pomegranate seeds, baby kale, and whipped herb yogurt.',
          priceCents: 1900,
          imageUrl: 'svg://bowl',
          ingredients: 'Cauliflower, organic farro, rose harissa, pomegranate, baby kale, Greek yogurt, mint',
          isVeg: true,
          isAvailable: true,
          isFeatured: false,
          prepTimeMinutes: 15,
        },
        {
          categoryId: catBySlug.get('desserts')!,
          name: 'Cardamom & Honey Yuzu Tart',
          slug: 'cardamom-honey-yuzu-tart',
          description:
            'Crisp almond sablé filled with silky citrus yuzu curd, wildflower honey meringue, and crushed pistachios.',
          priceCents: 1250,
          imageUrl: 'svg://tart',
          ingredients: 'Yuzu juice, wildflower honey, green cardamom, almond flour, butter, pistachio',
          isVeg: true,
          isAvailable: true,
          isFeatured: false,
          prepTimeMinutes: 8,
        },
        {
          categoryId: catBySlug.get('beverages')!,
          name: 'Botanical Cucumber & Mint Tonic',
          slug: 'botanical-cucumber-tonic',
          description:
            'Cold-pressed English cucumber, garden mint, elderflower cordial, and sparkling tonic over hand-cut ice.',
          priceCents: 750,
          imageUrl: 'svg://beverage',
          ingredients: 'English cucumber, fresh mint, elderflower, lime zest, artisanal tonic water',
          isVeg: true,
          isAvailable: true,
          isFeatured: false,
          prepTimeMinutes: 5,
        },
      ])
      .onConflictDoNothing();
  }

  // 4. Seed restaurant tables if empty
  const [{ value: tableCount }] = await db.select({ value: count() }).from(restaurantTables);
  if (tableCount === 0) {
    await db
      .insert(restaurantTables)
      .values([
        { tableNumber: 'T01', name: 'Window Alcove Two', capacity: 2, locationArea: 'Main Dining' },
        { tableNumber: 'T02', name: 'Oak Booth Four', capacity: 4, locationArea: 'Main Dining' },
        { tableNumber: 'T03', name: 'Garden Terrace Four', capacity: 4, locationArea: 'Garden Terrace' },
        { tableNumber: 'T04', name: 'Hearthside Six', capacity: 6, locationArea: 'Open Kitchen' },
        { tableNumber: 'T05', name: 'Private Conservatory Eight', capacity: 8, locationArea: 'Private Room' },
        { tableNumber: 'T06', name: 'Courtyard Two', capacity: 2, locationArea: 'Garden Terrace' },
      ])
      .onConflictDoNothing();
  }

  // 5. Seed initial guest reviews if empty
  const [{ value: reviewCount }] = await db.select({ value: count() }).from(reviews);
  if (reviewCount === 0) {
    const salmon = await db
      .select()
      .from(menuItems)
      .where(eq(menuItems.slug, 'herb-crusted-atlantic-salmon'))
      .limit(1);
    const risotto = await db
      .select()
      .from(menuItems)
      .where(eq(menuItems.slug, 'wild-mushroom-truffle-risotto'))
      .limit(1);

    await db.insert(reviews).values([
      {
        menuItemId: salmon[0]?.id ?? null,
        authorName: 'Ananya Krishnan',
        authorRole: 'Culinary Critic, Metro Table',
        rating: 5,
        comment:
          'The herb-crusted salmon arrived crisp at the edges with saffron butter still steaming. Table booking and live order updates felt effortless.',
        isPublished: true,
      },
      {
        menuItemId: risotto[0]?.id ?? null,
        authorName: 'Marcus Lindqvist',
        authorRole: 'Regular Guest',
        rating: 5,
        comment:
          'Booked the Garden Terrace for four and ordered straight from our table. The truffle risotto had deep umami and came out right on time.',
        isPublished: true,
      },
      {
        menuItemId: null,
        authorName: 'Priya Deshmukh',
        authorRole: 'Hospitality Consultant',
        rating: 5,
        comment:
          'DineDesk bridges kitchen precision with warm hospitality. Real-time order milestones mean zero guesswork between courses.',
        isPublished: true,
      },
    ]);
  }
}

// Allow running directly via `npm run db:seed`
const isDirectRun = process.argv[1]?.endsWith('seed.ts');
if (isDirectRun) {
  import('dotenv/config')
    .then(() => ensureSeeded())
    .then(() => {
      console.log('DineDesk PostgreSQL database seeded successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
