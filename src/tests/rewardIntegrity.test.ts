import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSpeedAttackReward,
  capInitialPlacementTier,
  getPlacementTier,
  initialProfile,
  localDateKey,
  migrateLegacyProfile,
  SPEED_ATTACK_DAILY_REWARD_CAP,
  useGameStore,
} from '../store/useGameStore';
import { InitialTierLevel, TierLevel, TIERS } from '../types';

const speedKey = (date = new Date()) => `speed:${localDateKey(date)}`;

const reset = (overrides: Partial<typeof initialProfile> = {}) =>
  useGameStore.setState({
    profile: { ...initialProfile, hasCompletedOnboarding: true, xpClaims: {}, ...overrides },
    lastReward: null,
  });

test('Speed Attack: a perfect 30-answer run is scaled to the modest daily cap', () => {
  let score = 0;
  for (let answer = 1; answer <= 30; answer++) {
    score += 100 * Math.min(answer, 5);
  }

  assert.equal(score, 14000);
  assert.deepEqual(calculateSpeedAttackReward(score), SPEED_ATTACK_DAILY_REWARD_CAP);
  assert.deepEqual(calculateSpeedAttackReward(500), { xp: 5, coins: 3 });
  assert.deepEqual(calculateSpeedAttackReward(-100), { xp: 0, coins: 0 });
  assert.deepEqual(calculateSpeedAttackReward(Number.NaN), { xp: 0, coins: 0 });
});

test('Speed Attack: the daily reward is granted once and replay cannot farm XP or coins', () => {
  reset({ xp: 0, coins: 100 });

  const first = useGameStore.getState().claimSpeedAttackReward(14000);
  assert.deepEqual(first, { granted: true, ...SPEED_ATTACK_DAILY_REWARD_CAP });
  assert.equal(useGameStore.getState().profile.xp, SPEED_ATTACK_DAILY_REWARD_CAP.xp);
  assert.equal(useGameStore.getState().profile.coins, 100 + SPEED_ATTACK_DAILY_REWARD_CAP.coins);
  assert.equal(useGameStore.getState().profile.xpClaims?.[speedKey()], localDateKey());

  const afterFirst = useGameStore.getState().profile;
  const replay = useGameStore.getState().claimSpeedAttackReward(14000);
  assert.deepEqual(replay, { granted: false, xp: 0, coins: 0 });
  assert.equal(useGameStore.getState().profile.xp, afterFirst.xp);
  assert.equal(useGameStore.getState().profile.coins, afterFirst.coins);
});

test('Speed Attack: the award-once claim survives a persisted profile reload', () => {
  reset();
  useGameStore.getState().claimSpeedAttackReward(2000);
  const savedProfile = JSON.parse(JSON.stringify(useGameStore.getState().profile));

  reset(migrateLegacyProfile(savedProfile));
  const replay = useGameStore.getState().claimSpeedAttackReward(2000);
  assert.equal(replay.granted, false);
  assert.equal(useGameStore.getState().profile.xp, savedProfile.xp);
  assert.equal(useGameStore.getState().profile.coins, savedProfile.coins);
});

test('Speed Attack: yesterday\'s claim does not block today\'s capped reward', () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  reset({
    xpClaims: { [speedKey(yesterday)]: localDateKey(yesterday) },
  });

  const reward = useGameStore.getState().claimSpeedAttackReward(14000);
  assert.deepEqual(reward, { granted: true, ...SPEED_ATTACK_DAILY_REWARD_CAP });
  assert.equal(useGameStore.getState().profile.xpClaims?.[speedKey()], localDateKey());
});

test('Speed Attack: a scoreless run does not consume the daily claim', () => {
  reset();
  const empty = useGameStore.getState().claimSpeedAttackReward(0);
  assert.deepEqual(empty, { granted: false, xp: 0, coins: 0 });
  assert.equal(useGameStore.getState().profile.xpClaims?.[speedKey()], undefined);

  const valid = useGameStore.getState().claimSpeedAttackReward(100);
  assert.deepEqual(valid, { granted: true, xp: 1, coins: 1 });
});

test('Placement: high assessment scores never produce a tier above Staf Junior', () => {
  assert.equal(getPlacementTier(8, 10), 2);
  assert.equal(getPlacementTier(10, 10), 2);
  assert.equal(getPlacementTier(3, 10), 2);
  assert.equal(getPlacementTier(2, 10), 1);
  assert.equal(getPlacementTier(0, 10), 1);
  assert.equal(getPlacementTier(1, 0), 1);

  for (const tier of [3, 4, 5, 6, 7] as TierLevel[]) {
    assert.equal(capInitialPlacementTier(tier), 2);
  }
});

test('Placement: store onboarding defensively caps manual or stale senior-tier input', () => {
  for (const tier of [3, 4, 5, 6, 7] as TierLevel[]) {
    reset({ hasCompletedOnboarding: false });
    // Cast represents an old/manual caller attempting to bypass the narrower public type.
    useGameStore.getState().completeOnboarding('Budi', 'player', tier as InitialTierLevel, 'excel');

    const profile = useGameStore.getState().profile;
    assert.equal(profile.currentTier, 2);
    assert.equal(profile.xp, TIERS[2].minXp);
    assert.equal(profile.focusModule, 'excel');
    assert.equal(profile.hasCompletedOnboarding, true);
    assert.equal(useGameStore.getState().currentView, 'office');
  }
});
