import type { AtomicRuleCondition, ChecklistItem, ChecklistRule, RuleEvaluation, RuleExpression } from './types';
import { conditionMatches, evaluateRuleExpression } from './checklist';
import type { SupportedLocale } from '../i18n/types';

export interface RuleConditionExplanation {
  readonly label: string;
  readonly operator: AtomicRuleCondition['operator'];
  readonly expected: string;
  readonly actual: string;
}

export type RuleExpressionExplanation =
  | (RuleConditionExplanation & { readonly matchState: RuleEvaluation })
  | { readonly kind: 'all' | 'any'; readonly matchState: RuleEvaluation; readonly children: readonly RuleExpressionExplanation[] }
  | { readonly kind: 'not'; readonly matchState: RuleEvaluation; readonly child: RuleExpressionExplanation };

export interface ChecklistExplanation {
  readonly itemId: string;
  readonly inclusion: 'default' | 'rule';
  readonly ruleIds: readonly string[];
  readonly conditions: readonly RuleConditionExplanation[];
  readonly expressions: readonly RuleExpressionExplanation[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readPath(data: Record<string, unknown>, path: string): unknown {
  let current: unknown = data;
  for (const key of path.split('.')) {
    if (!isRecord(current) || !Object.prototype.hasOwnProperty.call(current, key)) return undefined;
    current = current[key];
  }
  return current;
}

function collectConditions(expression: RuleExpression): AtomicRuleCondition[] {
  if ('field' in expression && 'operator' in expression) return [expression];
  if ('all' in expression) return expression.all.flatMap(collectConditions);
  if ('any' in expression) return expression.any.flatMap(collectConditions);
  return collectConditions(expression.not);
}

function buildQuestionMap(questions: Record<string, unknown>): Map<string, Record<string, unknown>> {
  const result = new Map<string, Record<string, unknown>>();
  const pages = Array.isArray(questions.pages) ? questions.pages : [];
  for (const page of pages) {
    if (!isRecord(page) || !Array.isArray(page.elements)) continue;
    for (const element of page.elements) {
      if (isRecord(element) && typeof element.name === 'string') result.set(element.name, element);
    }
  }
  return result;
}

function formatValue(
  value: unknown,
  question: Record<string, unknown> | undefined,
  locale: SupportedLocale
): string {
  if (value === undefined || value === null || value === '') {
    return locale === 'en' ? 'Not provided' : '未提供';
  }
  const choices = Array.isArray(question?.choices) ? question.choices : [];
  const formatSingle = (entry: unknown): string => {
    const choice = choices.find((candidate) => isRecord(candidate) && candidate.value === entry);
    if (isRecord(choice) && typeof choice.text === 'string') return choice.text;
    if (typeof entry === 'boolean') return locale === 'en' ? (entry ? 'Yes' : 'No') : (entry ? '是' : '否');
    if (typeof entry === 'string' || typeof entry === 'number') return String(entry);
    return locale === 'en' ? 'Complex value' : '复杂值';
  };
  return Array.isArray(value)
    ? value.map(formatSingle).join(locale === 'en' ? ', ' : '、')
    : formatSingle(value);
}

function buildExpressionExplanation(
  expression: RuleExpression,
  answers: Record<string, unknown>,
  questionMap: Map<string, Record<string, unknown>>,
  locale: SupportedLocale
): RuleExpressionExplanation {
  if ('field' in expression && 'operator' in expression) {
    const question = questionMap.get(expression.field);
    return {
      label: question && typeof question.title === 'string' ? question.title : (locale === 'en' ? 'Questionnaire fact' : '问卷事实'),
      operator: expression.operator,
      expected: formatValue(expression.value, question, locale),
      actual: formatValue(readPath(answers, expression.field), question, locale),
      matchState: evaluateRuleExpression(expression, answers)
    };
  }
  if ('all' in expression) {
    return {
      kind: 'all',
      matchState: evaluateRuleExpression(expression, answers),
      children: expression.all.map((child) => buildExpressionExplanation(child, answers, questionMap, locale))
    };
  }
  if ('any' in expression) {
    return {
      kind: 'any',
      matchState: evaluateRuleExpression(expression, answers),
      children: expression.any.map((child) => buildExpressionExplanation(child, answers, questionMap, locale))
    };
  }
  return {
    kind: 'not',
    matchState: evaluateRuleExpression(expression, answers),
    child: buildExpressionExplanation(expression.not, answers, questionMap, locale)
  };
}

/** Presentation-only explanation of why each active checklist item was included. */
export function buildChecklistExplanations(
  answers: Record<string, unknown>,
  items: readonly ChecklistItem[],
  rules: readonly ChecklistRule[],
  questions: Record<string, unknown>,
  locale: SupportedLocale = 'zh-CN'
): Record<string, ChecklistExplanation> {
  const questionMap = buildQuestionMap(questions);
  const result: Record<string, ChecklistExplanation> = {};
  for (const item of items) {
    const matchedRules = rules.filter((rule) =>
      conditionMatches(rule.when, answers) && rule.addChecklistItems.includes(item.id)
    );
    const conditions = matchedRules.flatMap((rule) => collectConditions(rule.when)).map((condition) => {
      const question = questionMap.get(condition.field);
      return {
        label: question && typeof question.title === 'string' ? question.title : (locale === 'en' ? 'Questionnaire fact' : '问卷事实'),
        operator: condition.operator,
        expected: formatValue(condition.value, question, locale),
        actual: formatValue(readPath(answers, condition.field), question, locale)
      };
    });
    result[item.id] = {
      itemId: item.id,
      inclusion: matchedRules.length > 0 ? 'rule' : 'default',
      ruleIds: matchedRules.map((rule) => rule.id),
      conditions,
      expressions: matchedRules.map((rule) => buildExpressionExplanation(rule.when, answers, questionMap, locale))
    };
  }
  return result;
}
