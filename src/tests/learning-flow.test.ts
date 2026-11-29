import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDomainPracticeGate,
  isPracticeScorePassing,
} from '../components/skills/SkillsMapView';
import { D4_LEVELS } from '../content/skills/d4-data-sql/levels';
import { D12_LEVELS } from '../content/skills/d12-komunikasi/levels';
import { getSkillById } from '../content/skills';
import type { PlayerProfile, SkillReviewState } from '../types';

const NOW = new Date('2026-11-01T12:00:00.000Z');

type GateProfile = Pick<PlayerProfile, 'currentTier' | 'skillMastery' | 'reviewBySkillId'>;

function review(readiness: number, dueAt = '2026-11-02T12:00:00.000Z'): SkillReviewState {
  return {
    skillId: 'D12-SKILL-01',
    sourceId: 'D12-LEVEL-01',
    score: readiness,
    readiness,
    attempts: 1,
    lapses: 0,
    intervalDays: 1,
    lastAttemptAt: '2026-11-01T11:00:00.000Z',
    dueAt,
    variantIndex: 1,
  };
}

function profile(overrides: Partial<GateProfile> = {}): GateProfile {
  return {
    currentTier: 2,
    skillMastery: {},
    reviewBySkillId: {},
    ...overrides,
  };
}

test('Domain practice gate rejects missing or mismatched skills', () => {
  const level = D12_LEVELS[0];
  const wrongDomainSkill = getSkillById('D1-SKILL-01');

  assert.deepEqual(getDomainPracticeGate(profile(), level, undefined, NOW), {
    allowed: false,
    reason: 'missing-skill',
    missingPrerequisites: [],
  });
  assert.equal(
    getDomainPracticeGate(profile(), level, wrongDomainSkill, NOW).reason,
    'missing-skill',
  );
});

test('Domain practice gate enforces tier before prerequisite readiness', () => {
  const level = D12_LEVELS[1];
  const skill = getSkillById(level.skillId);
  assert.ok(skill);

  const gate = getDomainPracticeGate(profile({ currentTier: 1 }), level, skill, NOW);
  assert.equal(gate.allowed, false);
  assert.equal(gate.reason, 'tier');
});

test('Domain practice gate requires both prerequisite mastery and current review readiness', () => {
  const level = D12_LEVELS[1];
  const skill = getSkillById(level.skillId);
  assert.ok(skill);

  const lowMastery = getDomainPracticeGate(profile({
    skillMastery: { 'D12-SKILL-01': 69 },
    reviewBySkillId: { 'D12-SKILL-01': review(90) },
  }), level, skill, NOW);
  assert.equal(lowMastery.reason, 'prerequisites');
  assert.deepEqual(lowMastery.missingPrerequisites, ['D12-SKILL-01']);

  const lowReadiness = getDomainPracticeGate(profile({
    skillMastery: { 'D12-SKILL-01': 90 },
    reviewBySkillId: { 'D12-SKILL-01': review(69) },
  }), level, skill, NOW);
  assert.equal(lowReadiness.reason, 'prerequisites');

  const decayedReadiness = getDomainPracticeGate(profile({
    skillMastery: { 'D12-SKILL-01': 90 },
    reviewBySkillId: { 'D12-SKILL-01': review(90, '2026-10-24T12:00:00.000Z') },
  }), level, skill, NOW);
  assert.equal(decayedReadiness.reason, 'prerequisites');

  const ready = getDomainPracticeGate(profile({
    skillMastery: { 'D12-SKILL-01': 70 },
    reviewBySkillId: { 'D12-SKILL-01': review(70) },
  }), level, skill, NOW);
  assert.deepEqual(ready, { allowed: true, reason: null, missingPrerequisites: [] });
});

test('Domain practice scoring uses configured thresholds and tier defaults', () => {
  assert.equal(isPracticeScorePassing({ tier: 1 }, 69), false);
  assert.equal(isPracticeScorePassing({ tier: 1 }, 70), true);
  assert.equal(isPracticeScorePassing({ tier: 3 }, 79), false);
  assert.equal(isPracticeScorePassing({ tier: 3 }, 80), true);
  assert.equal(isPracticeScorePassing({ tier: 1, passThreshold: 85 }, 84), false);
  assert.equal(isPracticeScorePassing({ tier: 1, passThreshold: 85 }, 85), true);
  assert.equal(isPracticeScorePassing({ tier: 1 }, Number.NaN), false);
});

test('D4 levels use SQL practice with resolvable progressive exercises', () => {
  assert.ok(D4_LEVELS.length > 0);
  assert.ok(D4_LEVELS.every((level) => level.engine === 'sql-practice-engine'));
  const exerciseIds = new Set(D4_LEVELS.flatMap((level) => level.exerciseIds));
  assert.deepEqual([...exerciseIds].sort(), [
    'januaryLaptop', 'januaryRows', 'joinedSales', 'leftSales', 'minimumAmountLimited', 'regionTotals',
  ]);
});
