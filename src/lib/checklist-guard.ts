export interface ChecklistEvaluationInput {
  requiredTemplateIds: string[];
  results: Array<{
    templateId: string;
    humanChecked: boolean;
    checkedBy: string | null;
  }>;
}

export interface ChecklistCompletenessResult {
  complete: boolean;
  totalRequired: number;
  completedCount: number;
  missingTemplateIds: string[];
}

/**
 * Memastikan seluruh butir checklist wajib sudah dicentang secara eksplisit
 * oleh manusia (checkedBy terisi dan humanChecked === true).
 */
export function evaluateChecklistCompleteness(
  input: ChecklistEvaluationInput,
): ChecklistCompletenessResult {
  const checkedSet = new Set(
    input.results
      .filter((item) => item.humanChecked && Boolean(item.checkedBy))
      .map((item) => item.templateId),
  );

  const missingTemplateIds = input.requiredTemplateIds.filter(
    (id) => !checkedSet.has(id),
  );

  return {
    complete:
      input.requiredTemplateIds.length > 0 && missingTemplateIds.length === 0,
    totalRequired: input.requiredTemplateIds.length,
    completedCount: input.requiredTemplateIds.length - missingTemplateIds.length,
    missingTemplateIds,
  };
}
