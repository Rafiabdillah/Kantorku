import test from 'node:test';
import assert from 'node:assert/strict';

import { LEVELS } from '../content/levels';
import { ALL_SKILLS, getSkillById } from '../content/skills';
import { ALL_LESSONS, getLessonCompetencySkillId } from '../content/lessons';
import {
  SENIOR_EXCEL_LEVELS,
  SENIOR_CODING_LEVELS,
  SENIOR_WEB_LEVELS,
  SENIOR_WORD_LEVELS,
  SENIOR_LEVELS,
} from '../content/seniorLevels';
import {
  SENIOR_EXCEL_LESSONS,
  SENIOR_CODING_LESSONS,
  SENIOR_WEB_LESSONS,
  SENIOR_WORD_LESSONS,
  SENIOR_LESSONS,
  TIER4_WORD_LESSONS,
} from '../content/lessons/seniorLessons';
import { LessonSchema } from '../features/learning/types';
import type { Lesson } from '../features/learning/types';
import type { LevelItem, SheetGrid, WebRequirements, WordRequirements } from '../types';
import { evaluateExcelChecks } from '../engine/evaluation';
import { extractFormulaFunctions } from '../engine/formula';
import { extractFunctionName, runCodeWithTests } from '../engine/codeSandbox';
import { validateWebContent } from '../engine/webValidator';
import { validateWordDocument } from '../engine/wordValidator';

const NEW_LESSONS: Lesson[] = [...TIER4_WORD_LESSONS, ...SENIOR_LESSONS];
const TRACKS = ['excel', 'web', 'coding', 'word'] as const;
const SENIOR_TIERS = [5, 6, 7] as const;
const SUPPORTED_FORMULAS = new Set([
  'SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTA', 'ROUND', 'IF', 'AND', 'OR',
  'IFERROR', 'COUNTIF', 'SUMIF', 'AVERAGEIF', 'SUMIFS', 'COUNTIFS', 'COUNTBLANK',
  'VALUE', 'PROPER', 'VLOOKUP', 'XLOOKUP', 'CONCAT', 'CONCATENATE', 'LEFT', 'RIGHT',
  'MID', 'LEN', 'UPPER', 'LOWER', 'TRIM', 'PMT',
]);
const WEB_REQUIREMENT_KEYS = new Set<keyof WebRequirements>([
  'requiredTags', 'requiredClasses', 'minMediaQueries', 'requireFlexbox', 'requireGrid',
  'requireSemantic', 'requireImgAlt', 'responsiveCheck',
]);
const WORD_REQUIREMENT_KEYS = new Set<keyof WordRequirements>([
  'scale', 'minWords', 'requiredKeywords', 'requireH1', 'requireH2', 'requireTable',
  'minTableRows', 'requireList', 'requireBold', 'academicPreset', 'requireFootnote',
]);

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

function cloneSheet(sheet: SheetGrid): SheetGrid {
  return JSON.parse(JSON.stringify(sheet)) as SheetGrid;
}

function parseExcelSolution(reference: string): Array<[string, string]> {
  return reference
    .split(/,\s*(?=[A-Z]+\d+:\s)/)
    .map((part) => part.match(/^([A-Z]+\d+):\s*([\s\S]*)$/))
    .filter((match): match is RegExpMatchArray => match !== null)
    .map((match) => [match[1], match[2].trim()]);
}

function assertMissionStory(level: LevelItem): void {
  assert.ok(level.story.trim().length >= 40, `${level.id} needs an authored story`);
  assert.ok(level.dialogue.length > 0 && level.dialogue.every((line) => line.text.trim()), `${level.id} needs dialogue`);
  assert.equal(level.objectives.length, 3, `${level.id} needs three objectives`);
  assert.ok(level.objectives.every((objective) => objective.text.trim()), `${level.id} has an empty objective`);
  assert.ok(level.hints.length >= 3 && level.hints.every((hint) => hint.trim()), `${level.id} needs three hints`);
  assert.ok(level.bossHelp.trim(), `${level.id} needs boss help`);
  assert.ok(level.referenceSolution.trim(), `${level.id} needs a reference solution`);
  assert.ok(level.solutionExplanation.trim(), `${level.id} needs a solution explanation`);
  assert.ok(level.commonMistakes.length > 0, `${level.id} needs common mistakes`);
  assert.ok(level.xpReward > 0 && level.coinReward > 0, `${level.id} needs rewards`);
  assert.ok(level.skillsTaught.length > 0, `${level.id} needs a teachable skill`);
}

test('senior registries contain exactly 36 missions, 36 senior lessons, and 6 Word tier-4 lessons', () => {
  assert.equal(SENIOR_LEVELS.length, 36);
  assert.equal(SENIOR_EXCEL_LEVELS.length, 9);
  assert.equal(SENIOR_CODING_LEVELS.length, 9);
  assert.equal(SENIOR_WEB_LEVELS.length, 9);
  assert.equal(SENIOR_WORD_LEVELS.length, 9);
  assert.equal(SENIOR_LESSONS.length, 36);
  assert.equal(SENIOR_EXCEL_LESSONS.length, 9);
  assert.equal(SENIOR_CODING_LESSONS.length, 9);
  assert.equal(SENIOR_WEB_LESSONS.length, 9);
  assert.equal(SENIOR_WORD_LESSONS.length, 9);
  assert.equal(TIER4_WORD_LESSONS.length, 6);
  assert.equal(NEW_LESSONS.length, 42);
});

test('all new content is wired into the central registries', () => {
  const levelIds = new Set(LEVELS.map((level) => level.id));
  const lessonIds = new Set(ALL_LESSONS.map((lesson) => lesson.id));
  for (const level of SENIOR_LEVELS) assert.ok(levelIds.has(level.id), `${level.id} is not registered`);
  for (const lesson of NEW_LESSONS) assert.ok(lessonIds.has(lesson.id), `${lesson.id} is not registered`);
});

test('registry IDs and new titles, objectives, and skill IDs are unique', () => {
  assert.deepEqual(duplicates(LEVELS.map((level) => level.id)), []);
  assert.deepEqual(duplicates(ALL_LESSONS.map((lesson) => lesson.id)), []);
  assert.deepEqual(duplicates([...SENIOR_LEVELS, ...NEW_LESSONS].map((item) => item.title)), []);
  assert.deepEqual(duplicates([
    ...SENIOR_LEVELS.flatMap((level) => level.objectives.map((objective) => objective.text)),
    ...NEW_LESSONS.flatMap((lesson) => lesson.objectives),
  ]), []);
  assert.deepEqual(duplicates(NEW_LESSONS.map((lesson) => lesson.id)), []);
});

test('tiers 4-7 have mission coverage and senior lesson coverage in every track', () => {
  for (const tier of [4, 5, 6, 7] as const) {
    for (const track of TRACKS) {
      const missions = LEVELS.filter((level) => level.tier === tier && level.module === track);
      const lessons = ALL_LESSONS.filter((lesson) => lesson.tier === tier && lesson.track === track);
      const newLessons = NEW_LESSONS.filter((lesson) => lesson.tier === tier && lesson.track === track);
      assert.ok(missions.length >= 3, `tier ${tier} ${track} has fewer than three missions`);
      assert.ok(lessons.length > 0, `tier ${tier} ${track} has no lessons`);
      if (tier === 4) {
        if (track === 'word') assert.equal(newLessons.length, 6);
      } else {
        assert.equal(missions.length, 3, `tier ${tier} ${track} must have exactly three new missions`);
        assert.equal(newLessons.length, 3, `tier ${tier} ${track} must have exactly three new lessons`);
      }
    }
  }
});

test('new lessons use canonical competency IDs and senior missions require baseline mastery', () => {
  const skillIds = new Set(ALL_SKILLS.map((skill) => skill.id));
  for (const lesson of NEW_LESSONS) {
    assert.ok(skillIds.has(lesson.skillId), `${lesson.id} has a noncanonical skill ID ${lesson.skillId}`);
    assert.equal(getLessonCompetencySkillId(lesson), lesson.skillId);
  }
  for (const level of SENIOR_LEVELS) {
    assert.equal(level.prerequisiteSkills?.length, 1, `${level.id} needs a baseline prerequisite`);
    assert.ok(skillIds.has(level.prerequisiteSkills![0]), `${level.id} has an unknown prerequisite`);
    assert.equal(getSkillById(level.prerequisiteSkills![0])?.domain, ({ excel: 'D1', word: 'D2', coding: 'D5', web: 'D5' } as const)[level.module]);
  }
});

test('every senior mission has authored narrative, guidance, rewards, and a module contract', () => {
  for (const level of SENIOR_LEVELS) {
    assertMissionStory(level);
    assert.ok(!/\b(?:TODO|TBD|lorem ipsum|coming soon)\b/i.test(JSON.stringify(level.initialData)), `${level.id} has placeholder data`);
    if (level.module === 'excel') {
      assert.ok(level.initialData.excel && Object.keys(level.initialData.excel).length > 0, `${level.id} needs a sheet`);
      assert.ok(level.excelChecks && level.excelChecks.length > 0, `${level.id} needs Excel checks`);
    } else if (level.module === 'coding') {
      assert.ok(level.initialData.code?.trim(), `${level.id} needs starter code`);
      assert.ok(level.testCases && level.testCases.length >= 4, `${level.id} needs test cases`);
    } else if (level.module === 'web') {
      assert.ok(level.initialData.html?.trim() && level.initialData.css?.trim(), `${level.id} needs a web scaffold`);
      assert.ok(level.webRequirements && Object.keys(level.webRequirements).length > 0, `${level.id} needs web requirements`);
    } else {
      assert.ok(level.initialData.word?.trim(), `${level.id} needs a Word draft`);
      assert.ok(level.wordRequirements && Object.keys(level.wordRequirements).length > 0, `${level.id} needs Word requirements`);
    }
  }
});

test('portfolio risk mission guidance matches its actual worksheet columns', () => {
  const level = SENIOR_LEVELS.find((item) => item.id === 'excel-t7-02')!;
  assert.match(level.workedExample, /E2=B2\*C2/);
  assert.match(level.workedExample, /F2=ROUND\(E2\*D2;0\)/);
  assert.match(level.workedExample, /G2=IF\(OR\(E2>=\$K\$2;H2="Tidak"\)/);
  assert.ok(level.objectives[0].text.includes('E2 sampai F6'));
  assert.ok(level.objectives[1].text.includes('G2 sampai G6'));
});

test('senior Excel checks use supported formulas and pass declarative grading and mutations', () => {
  for (const level of SENIOR_EXCEL_LEVELS) {
    const checks = level.excelChecks!;
    assert.ok(checks.some((check) => check.mutation), `${level.id} needs mutation metadata`);
    for (const check of checks) {
      assert.ok(check.objective >= 0 && check.objective < level.objectives.length, `${level.id} has an invalid objective index`);
      assert.ok(typeof check.expected === 'string' || typeof check.expected === 'number', `${level.id} has an invalid expected value`);
    }
    const solution = parseExcelSolution(level.referenceSolution);
    assert.ok(solution.length > 0, `${level.id} reference solution cannot be parsed`);
    for (const [, formula] of solution) {
      for (const name of extractFormulaFunctions(formula)) {
        assert.ok(SUPPORTED_FORMULAS.has(name), `${level.id} uses unsupported formula ${name}`);
      }
    }

    const start = cloneSheet(level.initialData.excel!);
    assert.equal(evaluateExcelChecks(start, checks).passed, false, `${level.id} starter already passes`);
    const solved = cloneSheet(start);
    for (const [address, raw] of solution) solved[address] = { ...(solved[address] ?? { raw: '' }), raw };
    const result = evaluateExcelChecks(solved, checks);
    assert.equal(result.passed, true, `${level.id} failed grading: ${JSON.stringify(result.results.filter((check) => !check.ok))}`);
  }
});

test('senior coding missions have public and hidden tests with solvable references and failing starters', async () => {
  for (const level of SENIOR_CODING_LEVELS) {
    const cases = level.testCases!;
    assert.ok(cases.filter((item) => !item.hidden).length >= 2, `${level.id} needs public tests`);
    assert.ok(cases.filter((item) => item.hidden).length >= 2, `${level.id} needs hidden tests`);
    const functionName = extractFunctionName(level.initialData.code!);
    assert.equal(extractFunctionName(level.referenceSolution), functionName, `${level.id} changes the required function`);
    let reference = await runCodeWithTests(level.referenceSolution, cases, functionName);
    if (reference.friendlyError?.includes('terlalu lama')) {
      reference = await runCodeWithTests(level.referenceSolution, cases, functionName);
    }
    assert.equal(reference.success, true, `${level.id} reference failed: ${reference.friendlyError ?? reference.error}`);
    const starter = await runCodeWithTests(level.initialData.code!, cases, functionName);
    assert.equal(starter.success, false, `${level.id} starter already passes`);
  }
});

test('senior web missions use supported requirements, fail as drafts, and progress breakpoints', () => {
  for (const level of SENIOR_WEB_LEVELS) {
    const requirements = level.webRequirements!;
    for (const key of Object.keys(requirements) as Array<keyof WebRequirements>) {
      assert.ok(WEB_REQUIREMENT_KEYS.has(key), `${level.id} uses unsupported web requirement ${key}`);
    }
    assert.equal(
      validateWebContent(level.initialData.html!, level.initialData.css!, requirements).passed,
      false,
      `${level.id} web starter already passes`,
    );
    const minimum = level.tier === 5 ? 1 : level.tier === 6 ? 2 : 3;
    assert.ok((requirements.minMediaQueries ?? 0) >= minimum, `${level.id} lacks progressive breakpoints`);
  }
});

test('senior Word missions use supported requirements, fail as drafts, and progress document scale', () => {
  for (const level of SENIOR_WORD_LEVELS) {
    const requirements = level.wordRequirements!;
    for (const key of Object.keys(requirements) as Array<keyof WordRequirements>) {
      assert.ok(WORD_REQUIREMENT_KEYS.has(key), `${level.id} uses unsupported Word requirement ${key}`);
    }
    assert.equal(
      validateWordDocument(level.initialData.word!, requirements).passed,
      false,
      `${level.id} Word starter already passes`,
    );
    const minimum = level.tier === 5 ? 75 : level.tier === 6 ? 125 : 160;
    assert.ok((requirements.minWords ?? 0) >= minimum, `${level.id} lacks progressive document length`);
  }
});

test('every new lesson has authored steps, quiz content, resolvable prerequisites, and related missions', () => {
  const lessonIds = new Set(ALL_LESSONS.map((lesson) => lesson.id));
  const levelById = new Map(LEVELS.map((level) => [level.id, level]));
  const questionIds: string[] = [];
  for (const lesson of NEW_LESSONS) {
    const parsed = LessonSchema.safeParse(lesson);
    assert.equal(parsed.success, true, `${lesson.id} failed schema validation`);
    assert.ok(lesson.steps.length >= 3, `${lesson.id} needs at least three steps`);
    const quizzes = lesson.steps.filter((step) => step.type === 'kuis');
    assert.ok(quizzes.length > 0, `${lesson.id} needs quiz or interactive content`);
    for (const quiz of quizzes) {
      assert.ok(quiz.questions.length >= 2, `${lesson.id} needs two authored questions`);
      for (const question of quiz.questions) questionIds.push(question.id);
    }
    assert.ok(lesson.prerequisites.every((id) => lessonIds.has(id)), `${lesson.id} has a dangling prerequisite`);
    assert.ok(lesson.relatedLevels.length > 0, `${lesson.id} has no related mission`);
    for (const levelId of lesson.relatedLevels) {
      const level = levelById.get(levelId);
      assert.ok(level, `${lesson.id} references missing level ${levelId}`);
      assert.equal(level.module, lesson.track, `${lesson.id} links to a different track`);
      assert.equal(level.tier, lesson.tier, `${lesson.id} links to a different tier`);
    }
  }
  assert.deepEqual(duplicates(questionIds), []);
});

test('every senior mission skill has exactly one matching new lesson', () => {
  for (const level of SENIOR_LEVELS) {
    const lessons = SENIOR_LESSONS.filter((lesson) => lesson.relatedLevels.includes(level.id));
    assert.equal(lessons.length, 1, `${level.id} must have one senior lesson`);
    assert.ok(level.skillsTaught.length > 0, `${level.id} must retain its teachable skill`);
    assert.equal(getLessonCompetencySkillId(lessons[0]), level.prerequisiteSkills?.[0]);
  }
});

test('all six Word tier-4 lessons support the existing Word tier-4 missions', () => {
  const wordTier4Ids = new Set(LEVELS.filter((level) => level.module === 'word' && level.tier === 4).map((level) => level.id));
  const linked = new Set<string>();
  for (const lesson of TIER4_WORD_LESSONS) {
    assert.equal(lesson.track, 'word');
    assert.equal(lesson.tier, 4);
    assert.ok(lesson.prerequisites.length > 0, `${lesson.id} needs prerequisites`);
    for (const levelId of lesson.relatedLevels) {
      assert.ok(wordTier4Ids.has(levelId), `${lesson.id} links outside Word tier 4`);
      linked.add(levelId);
    }
  }
  assert.deepEqual([...wordTier4Ids].filter((id) => !linked.has(id)), []);
});
