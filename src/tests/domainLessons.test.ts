import test from 'node:test';
import assert from 'node:assert/strict';

import { ALL_SKILLS } from '../content/skills';
import type { Skill } from '../types/skills';
import { ALL_LESSONS, getLessonById } from '../content/lessons';
import { DOMAIN_LESSONS } from '../content/lessons/domainLessons';
import { LessonSchema } from '../features/learning/types';
import type { LessonTrack } from '../features/learning/types';
import { D3_LESSONS } from '../content/skills/d3-presentasi/lessons';
import { D4_LESSONS } from '../content/skills/d4-data-sql/lessons';
import { D6_LESSONS } from '../content/skills/d6-akuntansi/lessons';
import { D7_LESSONS } from '../content/skills/d7-keuangan-pribadi/lessons';
import { D8_LESSONS } from '../content/skills/d8-operasional/lessons';
import { D9_LESSONS } from '../content/skills/d9-pemasaran/lessons';
import { D10_LESSONS } from '../content/skills/d10-sdm/lessons';
import { D11_LESSONS } from '../content/skills/d11-manajemen-proyek/lessons';
import { D12_LESSONS } from '../content/skills/d12-komunikasi/lessons';
import { D13_LESSONS } from '../content/skills/d13-bahasa-inggris/lessons';
import { D14_LESSONS } from '../content/skills/d14-literasi-digital/lessons';
import { D15_LESSONS } from '../content/skills/d15-karier-akademik/lessons';
import { D16_LESSONS } from '../content/skills/d16-desain-uiux/lessons';
import { D17_LESSONS } from '../content/skills/d17-hukum-kepatuhan/lessons';

interface AuthoredWorkedExample {
  title?: string;
  scenario?: string;
  analysis?: string;
  bestPractice?: string;
  bad?: string;
  good?: string;
  explanation?: string;
}

interface AuthoredSection {
  title?: string;
  heading?: string;
  content: string;
  keyPoints?: string[];
  example?: AuthoredWorkedExample;
}

interface AuthoredLesson {
  id: string;
  domainId?: string;
  skillId?: string;
  title: string;
  summary: string;
  description?: string;
  estimatedMinutes: number;
  lastReviewed?: string;
  sources?: string[];
  disclaimer?: string;
  sections?: AuthoredSection[];
  workedExample?: AuthoredWorkedExample;
}

const AUTHORED_LESSONS: AuthoredLesson[] = [
  ...D3_LESSONS,
  ...D4_LESSONS,
  ...D6_LESSONS,
  ...D7_LESSONS,
  ...D8_LESSONS,
  ...D9_LESSONS,
  ...D10_LESSONS,
  ...D11_LESSONS,
  ...D12_LESSONS,
  ...D13_LESSONS,
  ...D14_LESSONS,
  ...D15_LESSONS,
  ...D16_LESSONS,
  ...D17_LESSONS,
];

const adaptedById = new Map(DOMAIN_LESSONS.map((lesson) => [lesson.id, lesson]));

function ownerFor(lesson: AuthoredLesson): Skill {
  const owners = ALL_SKILLS.filter((skill) => skill.linkedLessons.includes(lesson.id));
  assert.ok(owners.length > 0, `${lesson.id} must have an owning skill`);
  const owner = lesson.skillId
    ? owners.find((skill) => skill.id === lesson.skillId)
    : owners[0];
  assert.ok(owner, `${lesson.id} must resolve its declared owning skill`);
  return owner;
}

function exampleValues(example: AuthoredWorkedExample): string[] {
  return Object.values(example).filter((value): value is string => typeof value === 'string' && value.length > 0);
}

function unique(values: Array<string | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value?.trim())))];
}

test('all 42 authored domain lessons are registered, resolvable, and globally unique', () => {
  assert.equal(AUTHORED_LESSONS.length, 42);
  assert.equal(DOMAIN_LESSONS.length, 42);
  assert.equal(new Set(DOMAIN_LESSONS.map((lesson) => lesson.id)).size, 42);
  assert.equal(new Set(ALL_LESSONS.map((lesson) => lesson.id)).size, ALL_LESSONS.length);

  for (const authored of AUTHORED_LESSONS) {
    const adapted = adaptedById.get(authored.id);
    assert.ok(adapted, `${authored.id} must be adapted`);
    assert.equal(getLessonById(authored.id), adapted, `${authored.id} must resolve through the registry`);
    assert.ok(ALL_LESSONS.includes(adapted), `${authored.id} must be included in ALL_LESSONS`);
  }

  for (const skill of ALL_SKILLS) {
    for (const lessonId of skill.linkedLessons) {
      assert.ok(getLessonById(lessonId), `${skill.id} links to missing lesson ${lessonId}`);
    }
  }
});

test('every adapted domain lesson passes LessonSchema without invented assessment steps', () => {
  for (const lesson of DOMAIN_LESSONS) {
    const parsed = LessonSchema.safeParse(lesson);
    assert.equal(parsed.success, true, `${lesson.id}: ${parsed.error?.issues.map((issue) => issue.message).join(', ')}`);
    assert.ok(lesson.steps.length >= 3, `${lesson.id} must have a readable lesson flow`);
    assert.equal(lesson.steps.some((step) => step.type === 'kuis'), false, `${lesson.id} must not invent quiz questions`);
    assert.deepEqual(lesson.relatedLevels, [], `${lesson.id} must not link domain practice IDs as LEVELS missions`);
    assert.equal('quizScore' in lesson, false, `${lesson.id} must not fabricate a quiz score`);
  }
});

test('domain lessons use the documented canonical tracks and practice-progression tiers', () => {
  const domainTracks: Record<string, LessonTrack> = {
    D3: 'word',
    D4: 'coding',
    D6: 'excel',
    D7: 'excel',
    D8: 'excel',
    D9: 'word',
    D10: 'word',
    D11: 'word',
    D12: 'word',
    D13: 'word',
    D14: 'web',
    D15: 'word',
    D16: 'web',
    D17: 'word',
  };
  const overrides: Record<string, LessonTrack> = {
    'D9-LES-03': 'excel',
    'D10-LES-02': 'excel',
    'D11-LES-02': 'excel',
  };

  for (const lesson of DOMAIN_LESSONS) {
    const domain = lesson.id.split('-')[0];
    assert.equal(lesson.track, overrides[lesson.id] ?? domainTracks[domain], `${lesson.id} has the wrong track`);
    assert.equal(lesson.tier, Number(lesson.id.match(/-(\d+)$/)?.[1]) + 1, `${lesson.id} has the wrong tier`);
  }
});

test('skill ownership, prerequisites, and case links come from ALL_SKILLS', () => {
  for (const authored of AUTHORED_LESSONS) {
    const lesson = adaptedById.get(authored.id)!;
    const owner = ownerFor(authored);
    assert.equal(lesson.skillId, owner.id, `${lesson.id} must use its linkedLessons owner`);
    assert.deepEqual(lesson.prerequisites, owner.prerequisites, `${lesson.id} must carry skill prerequisites`);
    assert.deepEqual(lesson.relatedCaseFiles, owner.linkedCases, `${lesson.id} must derive case links from its owner`);
  }

  const shared = adaptedById.get('D8-LES-03')!;
  const sharedOwners = ALL_SKILLS.filter((skill) => skill.linkedLessons.includes(shared.id));
  assert.deepEqual(sharedOwners.map((skill) => skill.id), ['D8-SKILL-02', 'D8-SKILL-03']);
  assert.equal(shared.skillId, sharedOwners[0].id, 'the first ALL_SKILLS owner must be canonical for a shared lesson');
});

test('every authored section and worked example is preserved in explanation or tips steps', () => {
  for (const authored of AUTHORED_LESSONS) {
    const lesson = adaptedById.get(authored.id)!;
    for (const section of authored.sections ?? []) {
      const title = section.title ?? section.heading ?? `Bagian ${(authored.sections ?? []).indexOf(section) + 1}`;
      const step = lesson.steps.find((candidate) => candidate.type === 'penjelasan' && candidate.title === title);
      assert.ok(step && step.type === 'penjelasan', `${authored.id} must map section "${title}" to an explanation`);
      assert.ok(step.content.includes(section.content), `${authored.id} must preserve section content`);
      for (const point of section.keyPoints ?? []) {
        assert.ok(step.content.includes(point), `${authored.id} must preserve key point "${point}"`);
      }
      for (const value of exampleValues(section.example ?? {})) {
        assert.ok(step.content.includes(value), `${authored.id} must preserve its section example`);
      }
    }

    if (authored.workedExample) {
      const values = exampleValues(authored.workedExample);
      const step = lesson.steps.find((candidate) =>
        (candidate.type === 'penjelasan' || candidate.type === 'tips') &&
        values.every((value) => `${candidate.title}\n${candidate.content}`.includes(value)),
      );
      assert.ok(step, `${authored.id} must preserve its complete worked example in one readable step`);
      assert.equal(step.type, 'tips', `${authored.id} worked example should use the canonical tips step`);
    }
  }
});

test('three-point summaries use only authored key points or documented verbatim fallbacks', () => {
  for (const authored of AUTHORED_LESSONS) {
    const lesson = adaptedById.get(authored.id)!;
    const owner = ownerFor(authored);
    const sections = authored.sections ?? [];
    const summaries = lesson.steps.filter((step) => step.type === 'ringkasan');
    assert.equal(summaries.length, 1, `${authored.id} must have one three-point summary`);
    const summary = summaries[0];
    assert.equal(summary.type, 'ringkasan');
    if (summary.type !== 'ringkasan') continue;
    assert.equal(summary.points.length, 3, `${authored.id} must have exactly three summary points`);

    const keyPoints = unique(sections.flatMap((section) => section.keyPoints ?? []));
    const allowed = keyPoints.length >= 3
      ? keyPoints
      : unique([
          ...sections.map((section) => section.content),
          authored.summary,
          authored.description,
          ...Object.values(owner.canDo),
        ]);
    for (const point of summary.points) {
      assert.ok(allowed.includes(point), `${authored.id} summary point must be authored verbatim: ${point}`);
    }
    assert.deepEqual(lesson.objectives, summary.points, `${authored.id} objectives should reuse authored takeaways`);
  }
});

test('source URLs, review dates, and disclaimers remain available in canonical lesson content', () => {
  for (const authored of AUTHORED_LESSONS) {
    const lesson = adaptedById.get(authored.id)!;
    const owner = ownerFor(authored);
    const readableText = [
      lesson.title,
      ...lesson.steps.flatMap((step) => [
        step.title,
        ...('content' in step ? [step.content] : []),
        ...('points' in step ? step.points : []),
      ]),
    ].join('\n');
    const metadata = lesson.steps.find((step) => step.type === 'tips' && step.title === 'Sumber & catatan materi');
    assert.ok(metadata && metadata.type === 'tips', `${authored.id} must expose source metadata`);

    for (const source of authored.sources?.length ? authored.sources : owner.sources) {
      assert.ok(metadata.content.includes(source), `${authored.id} must preserve source: ${source}`);
    }
    if (authored.disclaimer) {
      assert.ok(metadata.content.includes(authored.disclaimer), `${authored.id} must preserve its disclaimer`);
    }
    const reviewed = authored.lastReviewed ?? owner.lastReviewed;
    assert.ok(metadata.content.includes(reviewed), `${authored.id} must preserve its review date`);
    for (const value of [authored.title, authored.summary, authored.description, authored.domainId]) {
      if (value) assert.ok(readableText.includes(value), `${authored.id} must preserve authored text: ${value}`);
    }
  }
});
