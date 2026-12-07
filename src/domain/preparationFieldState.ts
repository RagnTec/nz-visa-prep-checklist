/**
 * Builds a collision-free key for storing preparation field status in SavedProject.
 * Format: `<formItemId>::<fieldKey>`
 */
export function buildPreparationFieldKey(formItemId: string, fieldKey: string): string {
  return `${formItemId.trim()}::${fieldKey.trim()}`;
}

/**
 * Parses a composite preparation field key back into formItemId and fieldKey.
 */
export function parsePreparationFieldKey(
  compositeKey: string
): { formItemId: string; fieldKey: string } | undefined {
  const parts = compositeKey.split('::');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return undefined;
  }
  return { formItemId: parts[0], fieldKey: parts[1] };
}

/**
 * Builds a deterministic DOM ID for a preparation field row container.
 */
export function buildPreparationFieldDomId(formItemId: string, fieldKey: string): string {
  return `prep-field-row-${formItemId.trim()}-${fieldKey.trim()}`;
}

/**
 * Builds a deterministic DOM ID for a checklist item details element.
 */
export function buildChecklistItemDomId(itemId: string): string {
  return `checklist-item-${itemId.trim()}`;
}
