/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Canonical adapters for the authored D3-D17 domain lesson packs.
 */

import { ALL_SKILLS } from '../skills';
import type { Skill } from '../../types/skills';
import { LessonSchema } from '../../features/learning/types';
import type { Lesson, LessonStep, LessonTrack } from '../../features/learning/types';
import { D3_LESSONS } from '../skills/d3-presentasi/lessons';
import { D4_LESSONS } from '../skills/d4-data-sql/lessons';
import { D6_LESSONS } from '../skills/d6-akuntansi/lessons';
import { D7_LESSONS } from '../skills/d7-keuangan-pribadi/lessons';
import { D8_LESSONS } from '../skills/d8-operasional/lessons';
import { D9_LESSONS } from '../skills/d9-pemasaran/lessons';
import { D10_LESSONS } from '../skills/d10-sdm/lessons';
import { D11_LESSONS } from '../skills/d11-manajemen-proyek/lessons';
import { D12_LESSONS } from '../skills/d12-komunikasi/lessons';
import { D13_LESSONS } from '../skills/d13-bahasa-inggris/lessons';
import { D14_LESSONS } from '../skills/d14-literasi-digital/lessons';
import { D15_LESSONS } from '../skills/d15-karier-akademik/lessons';
import { D16_LESSONS } from '../skills/d16-desain-uiux/lessons';
import { D17_LESSONS } from '../skills/d17-hukum-kepatuhan/lessons';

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

interface AuthoredDomainLesson {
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

const AUTHORED_DOMAIN_LESSONS: AuthoredDomainLesson[] = [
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

// These packs have no legacyModuleMapping. Tracks follow the office artifact:
// documents/narratives use Word, calculations use Excel, SQL uses Coding, and
// browser/AI/interface safety uses Web. Quantitative lessons override their domain default.
const DOMAIN_TRACKS: Record<string, LessonTrack> = {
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

const TRACK_OVERRIDES: Record<string, LessonTrack> = {
  'D9-LES-03': 'excel',
  'D10-LES-02': 'excel',
  'D11-LES-02': 'excel',
};

const ownersByLessonId = new Map<string, Skill[]>();
for (const skill of ALL_SKILLS) {
  for (const lessonId of skill.linkedLessons) {
    const owners = ownersByLessonId.get(lessonId) ?? [];
    owners.push(skill);
    ownersByLessonId.set(lessonId, owners);
  }
}

function domainIdOf(lesson: AuthoredDomainLesson): string {
  return lesson.domainId ?? lesson.id.split('-')[0];
}

function owningSkill(lesson: AuthoredDomainLesson): Skill {
  const owners = ownersByLessonId.get(lesson.id) ?? [];
  if (lesson.skillId) {
    const explicitOwner = owners.find((skill) => skill.id === lesson.skillId);
    if (!explicitOwner) {
      throw new Error(`${lesson.id} declares unlinked skill ${lesson.skillId}`);
    }
    return explicitOwner;
  }
  const owner = owners[0];
  if (!owner) {
    throw new Error(`${lesson.id} has no owning skill in ALL_SKILLS.linkedLessons`);
  }
  // Canonical Lesson has one skillId. D8-LES-03 is shared by two skills; the
  // first ALL_SKILLS owner is canonical (both owners have the same case link).
  return owner;
}

function trackFor(lesson: AuthoredDomainLesson): LessonTrack {
  const track = TRACK_OVERRIDES[lesson.id] ?? DOMAIN_TRACKS[domainIdOf(lesson)];
  if (!track) throw new Error(`${lesson.id} has no canonical track mapping`);
  return track;
}

function tierFor(lesson: AuthoredDomainLesson): Lesson['tier'] {
  // The three authored core lessons in each pack progress from intermediate
  // onboarding (tier 2) to applied work (tier 4), matching their practice order.
  const sequence = Number(lesson.id.match(/-(\d+)$/)?.[1]);
  const tier = sequence + 1;
  if (!Number.isInteger(tier) || tier < 2 || tier > 4) {
    throw new Error(`${lesson.id} has no sensible canonical tier`);
  }
  return tier as Lesson['tier'];
}

function unique(values: Array<string | undefined>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value?.trim())))];
}

function summaryPoints(lesson: AuthoredDomainLesson, skill: Skill): [string, string, string] {
  const sections = lesson.sections ?? [];
  const sectionKeyPoints = sections.map((section) => section.keyPoints ?? []);
  // Take one point per section before filling remaining slots, so the summary
  // represents the whole lesson rather than only its opening section.
  const keyPoints = unique([
    ...sectionKeyPoints.map((points) => points[0]),
    ...sectionKeyPoints.flat(),
  ]);
  if (keyPoints.length >= 3) return [keyPoints[0], keyPoints[1], keyPoints[2]];

  // D7/D14/D15 author complete section takeaways without a keyPoints field.
  // D13/D16 only author summary/description, so use the owning skill's first
  // competency statement. Every fallback is copied verbatim, never rewritten.
  const candidates = unique([
    ...sections.map((section) => section.content),
    lesson.summary,
    lesson.description,
    ...Object.values(skill.canDo),
  ]);
  if (candidates.length < 3) throw new Error(`${lesson.id} lacks three authored summary points`);
  return [candidates[0], candidates[1], candidates[2]];
}

function formatWorkedExample(example: AuthoredWorkedExample): string {
  return [
    example.scenario,
    example.analysis,
    example.bad && `Contoh yang perlu dihindari:\n${example.bad}`,
    example.good && `Contoh yang baik:\n${example.good}`,
    example.explanation,
    example.bestPractice && `Praktik terbaik:\n${example.bestPractice}`,
  ]
    .filter((part): part is string => Boolean(part))
    .join('\n\n');
}

function sectionStep(section: AuthoredSection, index: number): LessonStep {
  const keyPoints = section.keyPoints?.length
    ? `Poin kunci:\n${section.keyPoints.map((point) => `• ${point}`).join('\n')}`
    : undefined;
  const example = section.example ? formatWorkedExample(section.example) : undefined;
  return {
    type: 'penjelasan',
    title: section.title ?? section.heading ?? `Bagian ${index + 1}`,
    content: [section.content, keyPoints, example].filter(Boolean).join('\n\n'),
  };
}

function workedExampleStep(example: AuthoredWorkedExample): LessonStep {
  return {
    type: 'tips',
    title: example.title ?? 'Contoh buruk dan baik',
    content: formatWorkedExample(example),
  };
}

function metadataStep(lesson: AuthoredDomainLesson, skill: Skill): LessonStep {
  const sources = lesson.sources?.length ? lesson.sources : skill.sources;
  const reviewed = lesson.lastReviewed ?? skill.lastReviewed;
  const content = [
    `Domain: ${domainIdOf(lesson)}`,
    `Terakhir ditinjau: ${reviewed}`,
    sources.length ? `Sumber:\n${sources.map((source) => `• ${source}`).join('\n')}` : undefined,
    lesson.disclaimer ? `Catatan materi:\n${lesson.disclaimer}` : undefined,
  ]
    .filter(Boolean)
    .join('\n\n');
  return { type: 'tips', title: 'Sumber & catatan materi', content };
}

function commonMistakes(lesson: AuthoredDomainLesson): string[] {
  const mistakes = unique([
    lesson.workedExample?.bad,
    ...(lesson.sections ?? []).flatMap((section) => (section.example?.bad ? [section.example.bad] : [])),
    lesson.workedExample?.analysis,
    lesson.description && `Belum menerapkan materi inti: ${lesson.description}`,
  ]);
  if (mistakes.length === 0) {
    mistakes.push(...unique([lesson.summary, lesson.title]));
  }
  return mistakes;
}

function adaptLesson(lesson: AuthoredDomainLesson): Lesson {
  const skill = owningSkill(lesson);
  const points = summaryPoints(lesson, skill);
  const sections = lesson.sections ?? [];
  const steps: LessonStep[] = [
    {
      type: 'penjelasan',
      title: 'Ringkasan materi',
      content: unique([lesson.summary, lesson.description]).join('\n\n'),
    },
    ...sections.map(sectionStep),
  ];
  if (lesson.workedExample) steps.push(workedExampleStep(lesson.workedExample));
  steps.push(metadataStep(lesson, skill));
  steps.push({ type: 'ringkasan', title: 'Ringkasan tiga poin', points });

  return LessonSchema.parse({
    id: lesson.id,
    track: trackFor(lesson),
    tier: tierFor(lesson),
    skillId: skill.id,
    title: lesson.title,
    objectives: points,
    estimatedMinutes: lesson.estimatedMinutes,
    prerequisites: [...skill.prerequisites],
    steps,
    commonMistakes: commonMistakes(lesson),
    glossaryTerms: [],
    // D*-LEVEL-* identifiers belong to domain practice, not LEVELS missions.
    relatedLevels: [],
    relatedCaseFiles: [...skill.linkedCases],
  });
}

const seenIds = new Set<string>();
export const DOMAIN_LESSONS: Lesson[] = AUTHORED_DOMAIN_LESSONS.map((lesson) => {
  if (seenIds.has(lesson.id)) throw new Error(`Duplicate domain lesson ID: ${lesson.id}`);
  seenIds.add(lesson.id);
  return adaptLesson(lesson);
});
