import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DOC_UTILITY_CREDITS_PER_FILE,
  DOC_UTILITY_CREDIT_PRICE_INR,
  DOC_UTILITY_FREE_FILES,
  DOC_UTILITY_GST_RATE,
  DOC_UTILITY_PLANS,
  DOC_UTILITY_PURCHASE_PLAN_IDS,
  DOC_UTILITY_YEARLY_UNLIMITED_INR,
  computeDocUtilityGstBreakdown,
  resolveDocUtilityPack,
} from './docUtility';

test('credit pricing and 18% GST breakdown match required tiers', () => {
  assert.equal(DOC_UTILITY_FREE_FILES, 5);
  assert.equal(DOC_UTILITY_CREDIT_PRICE_INR, 1);
  assert.equal(DOC_UTILITY_CREDITS_PER_FILE, 1.5);
  assert.equal(DOC_UTILITY_GST_RATE, 0.18);
  assert.equal(DOC_UTILITY_YEARLY_UNLIMITED_INR, 2000);

  assert.deepEqual(DOC_UTILITY_PURCHASE_PLAN_IDS, [
    'credits_300',
    'credits_600',
    'credits_900',
    'unlimited_yearly',
  ]);

  assert.deepEqual(computeDocUtilityGstBreakdown(300), {
    subtotalInr: 300,
    gstRate: 0.18,
    gstInr: 54,
    totalInr: 354,
    totalPaise: 35_400,
  });

  assert.equal(DOC_UTILITY_PLANS.credits_300.totalInr, 354);
  assert.equal(DOC_UTILITY_PLANS.credits_600.totalInr, 708);
  assert.equal(DOC_UTILITY_PLANS.credits_900.totalInr, 1062);
  assert.equal(DOC_UTILITY_PLANS.unlimited_yearly.totalInr, 2360);
  assert.equal(DOC_UTILITY_PLANS.unlimited_yearly.validityDays, 365);
});

test('fresh pack requires trial activation before converting', () => {
  const pack = resolveDocUtilityPack(null);
  assert.equal(pack.trialActivated, false);
  assert.equal(pack.freeFilesRemaining, 5);
  assert.equal(pack.canConvert, false);
  assert.equal(pack.needsCreditPurchase, false);
});

test('activated free trial grants 5 free files and triggers credit flyer afterwards', () => {
  const activeTrial = resolveDocUtilityPack({
    status: 'active',
    trialActivated: true,
    freeFilesUsed: 3,
    creditsBalance: 0,
  });
  assert.equal(activeTrial.freeFilesRemaining, 2);
  assert.equal(activeTrial.canConvert, true);
  assert.equal(activeTrial.needsCreditPurchase, false);

  const exhaustedTrial = resolveDocUtilityPack({
    status: 'active',
    trialActivated: true,
    freeFilesUsed: 5,
    creditsBalance: 0,
  });
  assert.equal(exhaustedTrial.freeFilesRemaining, 0);
  assert.equal(exhaustedTrial.canConvert, false);
  assert.equal(exhaustedTrial.needsCreditPurchase, true);
});

test('decimal credit balance supports 1.5 credits per file and blocks below 1.5', () => {
  const enough = resolveDocUtilityPack({
    status: 'active',
    trialActivated: true,
    freeFilesUsed: 5,
    creditsBalance: 298.5,
  });
  assert.equal(enough.canConvert, true);
  assert.equal(enough.needsCreditPurchase, false);
  assert.equal(enough.creditsBalance, 298.5);

  const low = resolveDocUtilityPack({
    status: 'active',
    trialActivated: true,
    freeFilesUsed: 5,
    creditsBalance: 1,
  });
  assert.equal(low.canConvert, false);
  assert.equal(low.needsCreditPurchase, true);
});

test('yearly unlimited and legacy 1_year active records unlock unlimited conversions', () => {
  const now = new Date('2026-12-13T00:00:00.000Z');
  const future = new Date('2027-12-13T00:00:00.000Z').toISOString();

  const unlimited = resolveDocUtilityPack(
    {
      status: 'active',
      planId: 'unlimited_yearly',
      trialActivated: true,
      freeFilesUsed: 5,
      creditsBalance: 0,
      unlimitedExpiresAt: future,
    },
    now,
  );
  assert.equal(unlimited.isUnlimitedActive, true);
  assert.equal(unlimited.canConvert, true);
  assert.equal(unlimited.needsCreditPurchase, false);

  const legacy = resolveDocUtilityPack(
    {
      status: 'active',
      planId: '1_year',
      expiresAt: future,
    },
    now,
  );
  assert.equal(legacy.isUnlimitedActive, true);
  assert.equal(legacy.canConvert, true);
});
