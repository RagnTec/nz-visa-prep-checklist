import type {
  GenerationTaskDefinition,
  PromptTemplateDefinition
} from '../../../domain/generationTypes';

export const NZ_STUDENT_STUDY_CONTINUITY_TASK_KEY = 'nz.student.studyContinuity';
export const NZ_STUDENT_STUDY_CONTINUITY_TEMPLATE_KEY = 'nz.student.template.studyContinuity';

/**
 * Human-readable semantic labels from questions.zh-CN.json
 * to prevent raw internal enum codes from leaking into canonical prompts.
 */
export const NZ_STUDY_RELATION_LABELS: Readonly<Record<string, string>> = {
  continuation: '基本延续',
  adjacent_capability: '相邻拓展',
  significant_transition: '明显转向',
  unclear: '暂不明确'
};

export const NZ_APPLICANT_TYPE_LABELS: Readonly<Record<string, string>> = {
  recent_graduate_no_formal_work: '我近期完成学业，目前没有工作经历',
  employed_or_previously_employed: '我目前或过去有工作经历',
  non_recent_graduate_no_formal_work: '我并非近期毕业，目前没有工作经历',
  other_or_unclear: '以上都不完全符合，或我不确定如何归类'
};

export const NZ_EDUCATION_RECORD_LABELS: Readonly<Record<string, string>> = {
  completed_qualification: '已完成一项或多项学历、课程或培训',
  currently_enrolled: '目前仍在学习',
  incomplete_or_withdrawn: '曾有未完成、中断或退出的学习',
  other_or_unclear: '其他情况，或暂不明确'
};

/**
 * Projects raw NZ student survey answers with internal enum codes into
 * human-readable Chinese semantic labels for generation context.
 * Does not mutate the input object.
 */
export function projectNzStudentAnswersForGeneration(
  rawAnswers: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!rawAnswers || typeof rawAnswers !== 'object') return rawAnswers;

  const projected: Record<string, unknown> = { ...rawAnswers };

  // Project background answers
  if (projected.background && typeof projected.background === 'object') {
    const bg = { ...(projected.background as Record<string, unknown>) };
    if (typeof bg.studyRelation === 'string' && NZ_STUDY_RELATION_LABELS[bg.studyRelation]) {
      bg.studyRelation = NZ_STUDY_RELATION_LABELS[bg.studyRelation];
    }
    if (typeof bg.applicantType === 'string' && NZ_APPLICANT_TYPE_LABELS[bg.applicantType]) {
      bg.applicantType = NZ_APPLICANT_TYPE_LABELS[bg.applicantType];
    }
    projected.background = bg;
  }

  // Project education answers
  if (projected.education && typeof projected.education === 'object') {
    const edu = { ...(projected.education as Record<string, unknown>) };
    if (Array.isArray(edu.recordContexts)) {
      edu.recordContexts = edu.recordContexts.map((val) =>
        typeof val === 'string' && NZ_EDUCATION_RECORD_LABELS[val]
          ? NZ_EDUCATION_RECORD_LABELS[val]
          : val
      );
    }
    projected.education = edu;
  }

  return projected;
}

/**
 * Generation task definition for explaining the connection between chosen program
 * and prior study/work background (corresponds to background.studyConnection ChecklistItem).
 */
export const nzStudentStudyContinuityTask: GenerationTaskDefinition = {
  taskKey: NZ_STUDENT_STUDY_CONTINUITY_TASK_KEY,
  title: '整理本次课程选择与过往经历的联系',
  outputType: 'statement',
  templateKey: NZ_STUDENT_STUDY_CONTINUITY_TEMPLATE_KEY,
  targetRef: {
    kind: 'checklist_item',
    targetId: 'background.studyConnection'
  },
  factRequirements: [
    {
      factKey: 'programName',
      label: '拟就读课程',
      required: true,
      source: { type: 'generation_input', inputKey: 'programName' },
      sensitivity: 'normal',
      recoveryHint: '请补充拟就读的课程名称'
    },
    {
      factKey: 'institutionName',
      label: '教育机构',
      required: true,
      source: { type: 'generation_input', inputKey: 'institutionName' },
      sensitivity: 'normal',
      recoveryHint: '请补充教育机构名称'
    },
    {
      factKey: 'studyRelation',
      label: '课程与既往经历关系',
      required: true,
      source: { type: 'answer', path: 'background.studyRelation' },
      sensitivity: 'personal',
      recoveryHint: '请在问卷中选择本次课程与过往经历的关系（延续、拓展或转向）'
    },
    {
      factKey: 'priorExperienceSummary',
      label: '过往相关经历简述',
      required: true,
      source: { type: 'generation_input', inputKey: 'priorExperienceSummary' },
      sensitivity: 'personal',
      recoveryHint: '请简要列出与本次学习最相关的过往专业、岗位或核心经验'
    },
    {
      factKey: 'targetCapabilityOrGoal',
      label: '学习目标与运用方向',
      required: true,
      source: { type: 'generation_input', inputKey: 'targetCapabilityOrGoal' },
      sensitivity: 'personal',
      recoveryHint: '请简述希望通过课程建立的能力或完成学习后的实际运用方向'
    },
    {
      factKey: 'applicantType',
      label: '申请人背景类型参考',
      required: false,
      source: { type: 'answer', path: 'background.applicantType' },
      sensitivity: 'personal'
    },
    {
      factKey: 'educationRecordContexts',
      label: '既有教育记录概况参考',
      required: false,
      source: { type: 'answer', path: 'education.recordContexts' },
      sensitivity: 'personal'
    }
  ]
};

/**
 * Localized prompt template for nz.student.studyContinuity.
 * Focuses strictly on factual alignment between prior background and chosen course,
 * without speculation or unprovided stage rationales.
 */
export const nzStudentStudyContinuityTemplate: PromptTemplateDefinition = {
  templateKey: NZ_STUDENT_STUDY_CONTINUITY_TEMPLATE_KEY,
  systemInstruction:
    '你是一位严谨的签证材料整理辅助助手。你的职责是基于用户提供的客观事实，起草一份关于“当前课程选择与既往学习或工作经历之间联系”的事实说明草稿。严格遵守事实边界，严禁编造任何经历、夸大课程作用、虚构细节或承诺特定职位/薪资/签证结果；保持中立、诚实与严谨的陈述语气。',
  userPromptTemplate:
    '请根据以下经过核对的事实信息，整理一份关于“本次课程选择与既往经历联系”的陈述草稿：\n\n' +
    '【课程与经历事实】\n' +
    '- 拟就读课程：{{programName}}\n' +
    '- 教育机构：{{institutionName}}\n' +
    '- 课程与经历关联定位：{{studyRelation}}\n' +
    '- 过往相关经历简述：{{priorExperienceSummary}}\n' +
    '- 学习目标与运用方向：{{targetCapabilityOrGoal}}\n' +
    '- 申请人背景类型参考：{{applicantType}}\n' +
    '- 既往教育记录概况参考：{{educationRecordContexts}}\n\n' +
    '【写作与事实要求】\n' +
    '1. 严格依据上述事实进行结构化陈述，重点阐述本次课程与过往经历之间的客观联系，说明其属于延续、相邻拓展还是方向转向。\n' +
    '2. 说明希望通过该课程具体发展的知识与能力，以及完成学习后的实际运用方向。\n' +
    '3. 严禁虚构任何未在上述事实中提及的学校细节、过往任职、工作成果或个人动机；遇到标记为待补充的信息，明确保留占位或提示。\n' +
    '4. 语气保持务实严谨，不得使用夸张修饰，不得对签证获批、未来受雇或收入回报作任何推测性承诺。\n' +
    '5. 输出内容为供申请人核对的事实梳理草稿，不代表官方移民建议或最终递交文书。'
};
