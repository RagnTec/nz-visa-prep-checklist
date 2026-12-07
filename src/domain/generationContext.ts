import type { ChecklistItem } from './types';
import type { PersonFactProfile } from './personFacts';
import { getAnswerValue, isMeaningfulAnswerValue } from './applicationFactMaterialization';
import type {
  GenerationContext,
  GenerationFact,
  GenerationFactRequirement,
  GenerationFactSourceSpec,
  GenerationFactValue,
  GenerationTaskDefinition,
  MissingGenerationFact,
  GenerationConflict,
  GenerationEvidenceRef
} from './generationTypes';

export interface BuildGenerationContextInput {
  readonly task: GenerationTaskDefinition;
  readonly route: {
    readonly id: string;
    readonly title?: string;
    readonly jurisdiction?: string;
    readonly routeCategory?: string;
  };
  readonly answers?: Record<string, unknown>;
  /**
   * Materialized / resolved application facts explicitly supplied by caller.
   * GenerationContext is a pure consumer and NEVER re-materializes or binds raw answers itself.
   */
  readonly applicationFacts?: Record<string, unknown>;
  /**
   * Resolved person facts / profile supplied by caller.
   * GenerationContext is a pure consumer and does not persist or materialize PersonFactProfile.
   */
  readonly personFacts?: PersonFactProfile | Record<string, unknown>;
  readonly runtimeInputs?: Record<string, GenerationFactValue>;
  readonly evidenceItems?: readonly ChecklistItem[];
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deterministically formats a fact value into a clean, human-readable string.
 * Language-neutral representation preventing arbitrary JSON.stringify in prompt templates.
 */
export function formatFactValue(value: GenerationFactValue): string {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (Array.isArray(value)) {
    return value.filter((v) => typeof v === 'string' && v.trim() !== '').join(', ');
  }
  if (isPlainRecord(value)) {
    const sortedKeys = Object.keys(value).sort();
    const entries: string[] = [];
    for (const k of sortedKeys) {
      const v = value[k];
      if (isMeaningfulAnswerValue(v)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          entries.push(`${k}: ${v}`);
        } else if (Array.isArray(v)) {
          const strList = v.filter((item): item is string => typeof item === 'string' && item.trim() !== '');
          entries.push(`${k}: ${strList.join(', ')}`);
        } else {
          entries.push(`${k}: [COMPLEX VALUE]`);
        }
      }
    }
    return entries.join('; ');
  }
  return '';
}

function resolveSourceRef(spec: GenerationFactSourceSpec): string {
  switch (spec.type) {
    case 'answer':
      return `answer:${spec.path}`;
    case 'application_fact':
      return `application_fact:${spec.factKey}`;
    case 'person_fact':
      return `person_fact:${spec.factKey}`;
    case 'route_metadata':
      return `route_metadata:${spec.field}`;
    case 'generation_input':
      return `generation_input:${spec.inputKey}`;
  }
}

function extractRawFactValue(
  spec: GenerationFactSourceSpec,
  input: BuildGenerationContextInput
): unknown {
  switch (spec.type) {
    case 'answer': {
      if (!input.answers) return undefined;
      return getAnswerValue(input.answers, spec.path);
    }
    case 'application_fact': {
      if (!input.applicationFacts) return undefined;
      return input.applicationFacts[spec.factKey];
    }
    case 'person_fact': {
      if (!input.personFacts || !isPlainRecord(input.personFacts)) return undefined;
      const pf = input.personFacts;
      // Handle PersonFactProfile shape ({ facts: { [key]: { value: ... } } })
      if (isPlainRecord(pf.facts)) {
        const entry = pf.facts[spec.factKey];
        if (isPlainRecord(entry) && 'value' in entry) {
          return entry.value;
        }
        return entry;
      }
      return pf[spec.factKey];
    }
    case 'route_metadata': {
      switch (spec.field) {
        case 'routeId':
          return input.route.id;
        case 'title':
          return input.route.title;
        case 'jurisdiction':
          return input.route.jurisdiction;
        case 'routeCategory':
          return input.route.routeCategory;
      }
    }
    case 'generation_input': {
      if (!input.runtimeInputs) return undefined;
      return input.runtimeInputs[spec.inputKey];
    }
  }
}

function sanitizeFactValue(val: unknown): GenerationFactValue | undefined {
  if (!isMeaningfulAnswerValue(val)) {
    return undefined;
  }
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return val;
  }
  if (Array.isArray(val)) {
    const strings = val.filter((item): item is string => typeof item === 'string');
    return strings.length > 0 ? strings : undefined;
  }
  if (isPlainRecord(val)) {
    return val;
  }
  return undefined;
}

/**
 * Pure runtime projection builder for GenerationContext.
 * Extracts declared facts, tracks provenance, and identifies missing requirements.
 */
export function buildGenerationContext(
  input: BuildGenerationContextInput
): GenerationContext {
  const { task, route } = input;
  const knownFacts: GenerationFact[] = [];
  const missingFacts: MissingGenerationFact[] = [];
  const conflicts: GenerationConflict[] = [];
  const warnings: string[] = [];

  for (const req of task.factRequirements) {
    const rawVal = extractRawFactValue(req.source, input);
    const sanitizedVal = sanitizeFactValue(rawVal);
    const sourceRef = resolveSourceRef(req.source);

    if (sanitizedVal !== undefined) {
      knownFacts.push({
        factKey: req.factKey,
        label: req.label,
        value: sanitizedVal,
        formattedValue: formatFactValue(sanitizedVal),
        sourceType: req.source.type,
        sourceRef,
        sensitivity: req.sensitivity
      });
    } else {
      missingFacts.push({
        factKey: req.factKey,
        label: req.label,
        required: req.required,
        sourceType: req.source.type,
        sourceRef,
        recoveryHint: req.recoveryHint
      });
    }
  }

  const evidenceReferences: GenerationEvidenceRef[] = (input.evidenceItems ?? []).map((item) => ({
    itemId: item.id,
    title: item.title
  }));

  return {
    taskKey: task.taskKey,
    routeId: route.id,
    knownFacts,
    missingFacts,
    conflicts,
    warnings,
    evidenceReferences
  };
}
