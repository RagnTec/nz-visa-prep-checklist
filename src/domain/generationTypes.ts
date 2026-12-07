/**
 * Domain types for Preparation Assistance and Generation Architecture (Phase C4B).
 *
 * Local-first, provider-agnostic core contracts shared across:
 * 1. Copy Prompt
 * 2. Local Model generation
 * 3. Remote API generation
 */

export type GenerationOutputType = 'statement' | 'explanation' | 'summary' | 'other';

export type FactSensitivity = 'normal' | 'personal' | 'sensitive';

export type GenerationFactSourceType =
  | 'answer'
  | 'application_fact'
  | 'person_fact'
  | 'route_metadata'
  | 'generation_input';

/**
 * Controlled generation fact value contract.
 * Restricts values to primitives, string lists, or simple key-value maps.
 */
export type GenerationFactValue =
  | string
  | number
  | boolean
  | readonly string[]
  | Record<string, unknown>;

export interface AnswerSourceSpec {
  readonly type: 'answer';
  /** Path in SavedProject.answers, e.g. "study.hasOffer" */
  readonly path: string;
}

export interface ApplicationFactSourceSpec {
  readonly type: 'application_fact';
  /** Canonical application fact key */
  readonly factKey: string;
}

export interface PersonFactSourceSpec {
  readonly type: 'person_fact';
  /** Canonical person fact key, e.g. "dateOfBirth", "email" */
  readonly factKey: string;
}

export interface RouteMetadataSourceSpec {
  readonly type: 'route_metadata';
  /** Metadata field from active RoutePack */
  readonly field: 'routeId' | 'title' | 'jurisdiction' | 'routeCategory';
}

export interface GenerationInputSourceSpec {
  readonly type: 'generation_input';
  /** Key for transient task-level user input */
  readonly inputKey: string;
}

export type GenerationFactSourceSpec =
  | AnswerSourceSpec
  | ApplicationFactSourceSpec
  | PersonFactSourceSpec
  | RouteMetadataSourceSpec
  | GenerationInputSourceSpec;

/**
 * Declares a single fact required or desired by a GenerationTask.
 */
export interface GenerationFactRequirement {
  readonly factKey: string;
  readonly label: string;
  readonly required: boolean;
  readonly source: GenerationFactSourceSpec;
  readonly sensitivity: FactSensitivity;
  readonly recoveryHint?: string;
}

/**
 * Target pointer linking a generation task to an existing checklist item or form field.
 * Discriminated union guarantees official_form_field must provide fieldKey, while checklist_item does not.
 */
export interface ChecklistItemTargetRef {
  readonly kind: 'checklist_item';
  readonly targetId: string;
}

export interface OfficialFormFieldTargetRef {
  readonly kind: 'official_form_field';
  readonly targetId: string;
  readonly fieldKey: string;
}

export type GenerationTargetRef = ChecklistItemTargetRef | OfficialFormFieldTargetRef;

/**
 * Canonical task definition for a structured text generation task.
 * Maintained as an independent domain concept outside of ChecklistItem.
 */
export interface GenerationTaskDefinition {
  readonly taskKey: string;
  readonly title: string;
  readonly outputType: GenerationOutputType;
  readonly templateKey: string;
  readonly factRequirements: readonly GenerationFactRequirement[];
  readonly targetRef?: GenerationTargetRef;
}

/**
 * An individual resolved fact with full provenance and sensitivity metadata.
 */
export interface GenerationFact {
  readonly factKey: string;
  readonly label: string;
  readonly value: GenerationFactValue;
  readonly formattedValue: string;
  readonly sourceType: GenerationFactSourceType;
  readonly sourceRef: string;
  readonly sensitivity: FactSensitivity;
}

/**
 * An unresolved fact that could not be extracted from the specified source.
 */
export interface MissingGenerationFact {
  readonly factKey: string;
  readonly label: string;
  readonly required: boolean;
  readonly sourceType: GenerationFactSourceType;
  readonly sourceRef: string;
  readonly recoveryHint?: string;
}

/**
 * Minimal contract for contradictory fact values if encountered.
 */
export interface GenerationConflict {
  readonly factKey: string;
  readonly description: string;
  readonly conflictingSources: readonly {
    readonly sourceType: GenerationFactSourceType;
    readonly sourceRef: string;
    readonly value: GenerationFactValue;
  }[];
}

/**
 * Minimal reference to an existing checklist item as an evidence pointer.
 * Note: this points to a task/item definition, NOT actual document file contents.
 */
export interface GenerationEvidenceRef {
  readonly itemId: string;
  readonly title: string;
}

/**
 * Pure runtime projection representing all contextual facts gathered for a generation task.
 * NEVER persisted directly to storage.
 */
export interface GenerationContext {
  readonly taskKey: string;
  readonly routeId: string;
  readonly knownFacts: readonly GenerationFact[];
  readonly missingFacts: readonly MissingGenerationFact[];
  readonly conflicts: readonly GenerationConflict[];
  readonly warnings: readonly string[];
  readonly evidenceReferences: readonly GenerationEvidenceRef[];
}

/**
 * Template definition for assembling canonical prompts.
 */
export interface PromptTemplateDefinition {
  readonly templateKey: string;
  readonly systemInstruction?: string;
  readonly userPromptTemplate: string;
}

/**
 * Deterministic build result representing the single canonical prompt shared by all channels.
 */
export interface CanonicalPromptResult {
  readonly taskKey: string;
  readonly templateKey: string;
  readonly targetLanguage?: 'zh-CN' | 'en';
  readonly systemInstruction?: string;
  readonly userPrompt: string;
  readonly hasMissingRequiredFacts: boolean;
  readonly missingRequiredFactKeys: readonly string[];
  readonly warnings: readonly string[];
}

export interface GenerationFactSensitivityMeta {
  readonly factKey: string;
  readonly sensitivity: FactSensitivity;
}

/**
 * Provider-agnostic generation request payload for Local / Remote executors.
 * Does NOT contain API keys, UI state, or database records.
 */
export interface GenerationRequest {
  readonly taskKey: string;
  readonly prompt: CanonicalPromptResult;
  readonly metadata: {
    readonly routeId: string;
    readonly includedFacts: readonly GenerationFactSensitivityMeta[];
  };
}
