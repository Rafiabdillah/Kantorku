import type { QuizQuestion } from './types';

function normalizeAnswer(value: unknown): unknown {
  if (typeof value === 'string') return value.trim().toLowerCase();
  if (Array.isArray(value)) return value.map(normalizeAnswer);
  return value;
}

export function isQuizAnswerCorrect(question: QuizQuestion, answer: unknown): boolean {
  const normalizedAnswer = normalizeAnswer(answer);
  const normalizedExpected = normalizeAnswer(question.correctAnswer);
  if (Array.isArray(normalizedAnswer) && Array.isArray(normalizedExpected)) {
    return (
      normalizedAnswer.length === normalizedExpected.length &&
      normalizedAnswer.every((item, index) => item === normalizedExpected[index])
    );
  }
  if (typeof normalizedAnswer === 'number' && typeof normalizedExpected === 'string') {
    return Number.isFinite(normalizedAnswer) && String(normalizedAnswer) === normalizedExpected;
  }
  if (typeof normalizedAnswer === 'string' && typeof normalizedExpected === 'number') {
    return normalizedAnswer !== '' && Number(normalizedAnswer) === normalizedExpected;
  }
  return normalizedAnswer === normalizedExpected;
}

export function scoreQuiz(questions: QuizQuestion[], answers: Record<string, unknown>): number {
  if (questions.length === 0) return 0;
  const correct = questions.filter((question) =>
    isQuizAnswerCorrect(question, answers[question.id])
  ).length;
  return Math.round((correct / questions.length) * 100);
}
