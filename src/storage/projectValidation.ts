import { z } from 'zod';
import { parsePreparationFieldKey } from '../domain/preparationFieldState';

const checklistStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'prepared',
  'needs_review',
  'not_applicable'
]);

const preparationFieldStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'prepared',
  'needs_review',
  'not_applicable'
]);

const isoTimestamp = (value: string): boolean =>
  /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));

const savedProjectSchema = z.object({
  id: z.string().min(1),
  routeId: z.string().min(1).optional(),
  schemaVersion: z.number().int().positive().optional(),
  surveyCompleted: z.boolean().optional(),
  answers: z.record(z.string().min(1), z.unknown()),
  statuses: z.record(z.string().min(1), checklistStatusSchema),
  updatedAt: z.string().refine(isoTimestamp, 'updatedAt must be a valid ISO timestamp'),
  reusedFactStates: z.unknown().optional(),
  preparationFieldStatuses: z.record(
    z.string().min(1),
    z.object({
      status: preparationFieldStatusSchema,
      sourceItemId: z.string().trim().min(1).optional(),
      memo: z.string().max(4000).optional()
    }).passthrough()
  ).optional(),
  inactiveChecklistState: z.object({
    itemIds: z.array(z.string().trim().min(1)),
    fieldKeys: z.array(z.string().trim().min(1))
  }).optional()
}).passthrough().superRefine((project, context) => {
  if (project.id !== project.id.trim()) {
    context.addIssue({ code: 'custom', path: ['id'], message: 'id must not contain leading or trailing whitespace' });
  }
  if (project.routeId !== undefined && project.routeId !== project.routeId.trim()) {
    context.addIssue({ code: 'custom', path: ['routeId'], message: 'routeId must not contain leading or trailing whitespace' });
  }
  for (const key of Object.keys(project.preparationFieldStatuses ?? {})) {
    if (!parsePreparationFieldKey(key)) {
      context.addIssue({
        code: 'custom',
        path: ['preparationFieldStatuses', key],
        message: 'preparation field key must use <formItemId>::<fieldKey>'
      });
    }
  }
  for (const key of project.inactiveChecklistState?.fieldKeys ?? []) {
    if (!parsePreparationFieldKey(key)) {
      context.addIssue({
        code: 'custom',
        path: ['inactiveChecklistState', 'fieldKeys', key],
        message: 'inactive preparation field key must use <formItemId>::<fieldKey>'
      });
    }
  }
});

export interface ProjectValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export function validateSavedProjectShape(input: unknown): ProjectValidationResult {
  const result = savedProjectSchema.safeParse(input);
  if (result.success) return { valid: true, errors: [] };
  return {
    valid: false,
    errors: result.error.issues.map((issue) => `${issue.path.join('.') || 'project'}: ${issue.message}`)
  };
}
