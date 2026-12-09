import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { app } from '../app';
import { signAccessToken } from '../auth/token.service';
import { AuditEvent } from '../models/audit-event.model';
import { Facility } from '../models/resource.model';
import { InventoryItem, InventoryMovement } from '../models/inventory.model';
import { Membership, type MembershipRole } from '../models/membership.model';
import { Organization } from '../models/organization.model';
import { RefreshSession } from '../models/refresh-session.model';
import { User } from '../models/user.model';

const mongoUri = process.env.MONGODB_URI;
const integrationDescribe = mongoUri && process.env.WARDPILOT_INTEGRATION_TESTS === 'true' ? describe : describe.skip;
type Actor = { token: string; userId: Types.ObjectId; sessionId: Types.ObjectId };

integrationDescribe('operations inventory HTTP integration (replica-set MongoDB)', () => {
  let organizationId: Types.ObjectId;
  let facilityId: Types.ObjectId;
  let owner: Actor;

  async function createActor(orgId: Types.ObjectId, role: MembershipRole, email: string): Promise<Actor> {
    const userId = new Types.ObjectId();
    const sessionId = new Types.ObjectId();
    await User.create({ _id: userId, email, passwordHash: 'integration-only-hash', firstName: 'Operations', lastName: 'Tester' });
    await Membership.create({ userId, organizationId: orgId, role, status: 'active' });
    await RefreshSession.create({
      _id: sessionId, userId, organizationId: orgId, tokenHash: `integration-${sessionId}`,
      expiresAt: new Date(Date.now() + 60 * 60_000), revokedAt: null,
    });
    return { userId, sessionId, token: signAccessToken({ userId: String(userId), organizationId: String(orgId), sessionId: String(sessionId) }) };
  }

  const auth = (actor: Actor) => ({ Authorization: `Bearer ${actor.token}` });
  const itemPayload = (itemCode = 'GLOVE-001') => ({
    facilityId: String(facilityId), itemCode, name: 'Sterile Gloves', category: 'ppe',
    unit: 'box', reorderPoint: 10, parLevel: 25,
  });

  beforeAll(async () => {
    await mongoose.connect(mongoUri!, { dbName: 'wardpilot_operations_test', serverSelectionTimeoutMS: 10_000 });
    await Promise.all([Organization, User, Membership, RefreshSession, Facility, InventoryItem, InventoryMovement, AuditEvent].map((model) => model.init()));
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})));
    organizationId = new Types.ObjectId();
    await Organization.create({ _id: organizationId, name: 'Operations Hospital Group', slug: 'operations-hospital-group' });
    owner = await createActor(organizationId, 'owner', 'owner@operations.test');
    facilityId = new Types.ObjectId();
    await Facility.create({
      _id: facilityId, organizationId, name: 'Central Hospital', code: 'CENTRAL',
      address: { line1: '1 Main Road', city: 'Kolkata', country: 'India' }, timezone: 'Asia/Kolkata',
    });
  });

  afterEach(() => { vi.restoreAllMocks(); });
  afterAll(async () => { await mongoose.disconnect(); });

  it('creates an inventory item and its audit event as one durable operation', async () => {
    const response = await request(app).post('/api/v1/operations/inventory').set(auth(owner)).send(itemPayload());
    expect(response.status).toBe(201);
    expect(await InventoryItem.countDocuments({ organizationId })).toBe(1);
    expect(await AuditEvent.countDocuments({ organizationId, action: 'inventory_item.created' })).toBe(1);
  });

  it('rolls back inventory item creation when the required audit write fails', async () => {
    vi.spyOn(AuditEvent.prototype, 'save').mockImplementationOnce(async () => { throw new Error('simulated audit storage failure'); });

    const response = await request(app).post('/api/v1/operations/inventory').set(auth(owner)).send(itemPayload('ROLLBACK-001'));

    expect(response.status).toBe(500);
    expect(await InventoryItem.countDocuments({ organizationId, itemCode: 'ROLLBACK-001' })).toBe(0);
    expect(await AuditEvent.countDocuments({ organizationId, action: 'inventory_item.created' })).toBe(0);
  });

  it('rejects reuse of an inventory idempotency key when the reference changes', async () => {
    const created = await request(app).post('/api/v1/operations/inventory').set(auth(owner)).send(itemPayload('IDEMP-001'));
    expect(created.status).toBe(201);
    const itemId = created.body.data._id as string;
    const movement = {
      type: 'receive', quantityChange: 5, reason: 'Initial delivery received',
      reference: 'PO-REFERENCE-001', idempotencyKey: 'inventory-receipt-0001',
    };

    const first = await request(app).post(`/api/v1/operations/inventory/${itemId}/movements`).set(auth(owner)).send(movement);
    expect(first.status).toBe(201);

    const reused = await request(app).post(`/api/v1/operations/inventory/${itemId}/movements`).set(auth(owner)).send({
      ...movement, reference: 'PO-REFERENCE-OTHER',
    });
    expect(reused.status).toBe(409);
    expect(reused.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    const item = await InventoryItem.findOne({ _id: itemId, organizationId }).lean();
    expect(item?.onHand).toBe(5);
    expect(await InventoryMovement.countDocuments({ organizationId, itemId })).toBe(1);
  });
});
