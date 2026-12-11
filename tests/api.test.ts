import assert from 'node:assert/strict';
import {
  generateTemporaryPassword,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../src/lib/security.ts';
import { isSafeImageUrl } from '../src/server/validators.ts';
import { TAX_RATE } from '../src/shared/types.ts';

function runUnitTests() {
  // 1. scrypt password hashing & constant-time verification
  const hash = hashPassword('DineDeskPass123!');
  assert.equal(verifyPassword('DineDeskPass123!', hash), true, 'Valid password must verify');
  assert.equal(verifyPassword('WrongPassword!', hash), false, 'Wrong password must fail');

  // 2. HMAC session token signing & tamper detection
  const token = signSessionToken({ userId: 42, email: 'guest@dinedesk.com', role: 'CUSTOMER' });
  const verified = verifySessionToken(token);
  assert.ok(verified, 'Valid token must verify');
  assert.equal(verified?.userId, 42);
  assert.equal(verified?.role, 'CUSTOMER');

  const tampered = `${token.slice(0, -4)}aaaa`;
  assert.equal(verifySessionToken(tampered), null, 'Tampered token must be rejected');

  // 3. Safe image URL validation
  assert.equal(isSafeImageUrl('/src/assets/images/dish.jpg'), true);
  assert.equal(isSafeImageUrl('https://example.com/food.jpg'), true);
  assert.equal(isSafeImageUrl('svg://bowl'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false, 'javascript: scheme must be blocked');
  assert.equal(isSafeImageUrl('data:text/html,<script>'), false, 'data: scheme must be blocked');

  // 4. Server tax calculation precision check
  const subtotal = 2850 + 2400; // $52.50
  const tax = Math.round(subtotal * TAX_RATE);
  assert.equal(tax, 420);
  assert.equal(subtotal + tax, 5670);

  // 5. Cryptographic temporary password generator
  const tempA = generateTemporaryPassword();
  const tempB = generateTemporaryPassword();
  assert.equal(tempA.length, 14, 'Generated temporary password should be 14 chars');
  assert.notEqual(tempA, tempB, 'Generated temporary passwords must be unique');
  assert.match(tempA, /[A-Z]/, 'Temp password must contain uppercase letter');
  assert.match(tempA, /[a-z]/, 'Temp password must contain lowercase letter');
  assert.match(tempA, /[0-9]/, 'Temp password must contain digit');
  assert.match(tempA, /[^A-Za-z0-9]/, 'Temp password must contain symbol');

  console.log('✓ Unit security & domain calculation tests passed (5/5).');
}

async function runIntegrationTests() {
  const baseUrl = process.env['TEST_BASE_URL'] || 'http://127.0.0.1:3000';
  let healthOk = false;
  try {
    const r = await fetch(`${baseUrl}/api/health`);
    healthOk = r.ok;
  } catch {
    healthOk = false;
  }

  if (!healthOk) {
    console.log(
      'ℹ Skipping live HTTP integration tests (server not running on ' + baseUrl + ').',
    );
    return;
  }

  // Verify public menu loads from PostgreSQL
  const menuRes = await fetch(`${baseUrl}/api/menu`);
  assert.equal(menuRes.status, 200, 'GET /api/menu should return 200');
  const menuBody = (await menuRes.json()) as { items: Array<{ id: number; priceCents: number }> };
  assert.ok(menuBody.items.length >= 5, 'Seeded PostgreSQL menu should contain items');

  // Register a unique test customer (must receive CUSTOMER role only)
  const uniqueEmail = `qa_${Date.now()}@dinedesk.test`;
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'QA Guest',
      email: uniqueEmail,
      password: 'TestPassword123!',
      role: 'ADMIN', // Attempted privilege escalation must be ignored
    }),
  });
  assert.equal(regRes.status, 201, 'Customer registration should succeed');
  const regData = (await regRes.json()) as {
    user: { role: string };
    token: string;
  };
  assert.equal(regData.user.role, 'CUSTOMER', 'Public signup must never grant ADMIN role');

  // Security check: Customer must be forbidden from Admin & Kitchen endpoints
  const adminDenied = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { Authorization: `Bearer ${regData.token}` },
  });
  assert.equal(adminDenied.status, 403, 'Customer must get 403 on /api/admin/overview');

  // Place order & verify server computes authoritative price
  const firstItem = menuBody.items[0];
  const orderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.token}`,
    },
    body: JSON.stringify({
      orderType: 'PICKUP',
      customerName: 'QA Guest',
      customerPhone: '555-0100',
      paymentMethod: 'DEMO_CARD',
      items: [{ menuItemId: firstItem.id, quantity: 2 }],
    }),
  });
  assert.equal(orderRes.status, 201, 'Customer order placement should return 201');
  const orderData = (await orderRes.json()) as {
    order: { id: number; subtotalCents: number; status: string };
  };
  assert.equal(
    orderData.order.subtotalCents,
    firstItem.priceCents * 2,
    'Subtotal must match authoritative DB price * quantity',
  );

  // Security check: Customer cannot mutate order status directly
  const statusDenied = await fetch(`${baseUrl}/api/orders/${orderData.order.id}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.token}`,
    },
    body: JSON.stringify({ status: 'CONFIRMED' }),
  });
  assert.equal(statusDenied.status, 403, 'Customer cannot transition kitchen order status');

  // Test reservation creation & duplicate slot conflict prevention
  const tablesRes = await fetch(`${baseUrl}/api/tables`);
  const tablesData = (await tablesRes.json()) as { tables: Array<{ id: number }> };
  const targetTableId = tablesData.tables[0].id;
  const futureDate = '2027-06-15';

  const res1 = await fetch(`${baseUrl}/api/reservations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.token}`,
    },
    body: JSON.stringify({
      tableId: targetTableId,
      reservationDate: futureDate,
      timeSlot: '19:30',
      partySize: 2,
      customerName: 'QA Guest',
      customerEmail: uniqueEmail,
      customerPhone: '555-0100',
    }),
  });
  assert.equal(res1.status, 201, 'First reservation for table slot should succeed');
  const res1Body = (await res1.json()) as { reservation: { id: number } };

  const resConflict = await fetch(`${baseUrl}/api/reservations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regData.token}`,
    },
    body: JSON.stringify({
      tableId: targetTableId,
      reservationDate: futureDate,
      timeSlot: '19:30',
      partySize: 2,
      customerName: 'QA Guest 2',
      customerEmail: uniqueEmail,
      customerPhone: '555-0101',
    }),
  });
  assert.equal(resConflict.status, 409, 'Overlapping table reservation must be rejected with 409');

  // Clean up test reservation by cancelling
  const cancelRes = await fetch(`${baseUrl}/api/reservations/${res1Body.reservation.id}/cancel`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${regData.token}` },
  });
  assert.equal(cancelRes.status, 200, 'Customer should be able to cancel own reservation');

  // Security check: Customer cannot access admin staff management
  const staffDenied = await fetch(`${baseUrl}/api/admin/staff`, {
    headers: { Authorization: `Bearer ${regData.token}` },
  });
  assert.equal(staffDenied.status, 403, 'Customer must get 403 on /api/admin/staff');

  // Verify Admin Claim rejects duplicate admins (409) or locks behind server ADMIN_PASSCODE (403)
  const bootstrapRes = await fetch(`${baseUrl}/api/auth/bootstrap-status`);
  const bootstrapData = (await bootstrapRes.json()) as {
    envPasscodeEnabled: boolean;
    firstRunClaimed: boolean;
  };
  const dupAdminRes = await fetch(`${baseUrl}/api/auth/claim-admin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Duplicate Admin Attempt',
      email: `dup_admin_${Date.now()}@dinedesk.test`,
      password: 'AttemptPassword123!',
    }),
  });
  assert.equal(
    dupAdminRes.status,
    bootstrapData.envPasscodeEnabled ? 403 : 409,
    'Claim-admin must block creating a duplicate administrator account',
  );

  console.log('✓ Live PostgreSQL + API integration tests passed (9/9).');
}

runUnitTests();
await runIntegrationTests();
