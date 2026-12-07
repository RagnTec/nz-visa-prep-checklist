import { describe, expect, it } from 'vitest';
import type {
  GenerationTargetRef,
  GenerationTaskDefinition,
  PromptTemplateDefinition
} from '../src/domain/generationTypes';
import { buildGenerationContext, formatFactValue } from '../src/domain/generationContext';
import { buildCanonicalPrompt, createGenerationRequest } from '../src/domain/promptBuilder';

describe('Generation Domain Contract (Phase C4B & C4B.1)', () => {
  const syntheticTask: GenerationTaskDefinition = {
    taskKey: 'synthetic.study.continuity',
    title: '学习计划与经历延续说明',
    outputType: 'statement',
    templateKey: 'synthetic.template.studyContinuity',
    factRequirements: [
      {
        factKey: 'applicantName',
        label: '申请人姓名',
        required: true,
        source: { type: 'person_fact', factKey: 'displayName' },
        sensitivity: 'personal'
      },
      {
        factKey: 'chosenProgram',
        label: '拟就读课程',
        required: true,
        source: { type: 'answer', path: 'study.programName' },
        sensitivity: 'normal',
        recoveryHint: '请在问卷中填写拟就读课程名称'
      },
      {
        factKey: 'continuityType',
        label: '过往经历关联类型',
        required: true,
        source: { type: 'answer', path: 'study.continuityType' },
        sensitivity: 'normal'
      },
      {
        factKey: 'academicGoal',
        label: '个人学术目标补充',
        required: false,
        source: { type: 'generation_input', inputKey: 'userAcademicGoal' },
        sensitivity: 'normal'
      },
      {
        factKey: 'currentPassportNumber',
        label: '护照号码',
        required: false,
        source: { type: 'application_fact', factKey: 'passportNumber' },
        sensitivity: 'sensitive'
      }
    ]
  };

  const syntheticTemplate: PromptTemplateDefinition = {
    templateKey: 'synthetic.template.studyContinuity',
    systemInstruction: '你是一位严谨的签证材料辅助整理助手，负责基于真实事实起草学习计划说明。',
    userPromptTemplate:
      '请根据以下事实撰写一份学习计划与经历延续说明：\n' +
      '- 申请人：{{applicantName}}\n' +
      '- 拟就读课程：{{chosenProgram}}\n' +
      '- 经历关联：{{continuityType}}\n' +
      '- 个人目标：{{academicGoal}}\n' +
      '要求：客观真实，不夸大，不编造未提及的事实。'
  };

  const syntheticRoute = {
    id: 'synthetic-route-id',
    title: '新西兰 · 自费学生签证',
    jurisdiction: 'nz',
    routeCategory: 'study'
  };

  it('A. parses known facts from synthetic answer and person_fact sources', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Master of Information Technology',
          continuityType: '基本延续'
        }
      },
      personFacts: {
        displayName: '张三'
      }
    });

    const programFact = context.knownFacts.find((f) => f.factKey === 'chosenProgram');
    expect(programFact).toBeDefined();
    expect(programFact?.value).toBe('Master of Information Technology');
    expect(programFact?.formattedValue).toBe('Master of Information Technology');

    const nameFact = context.knownFacts.find((f) => f.factKey === 'applicantName');
    expect(nameFact).toBeDefined();
    expect(nameFact?.value).toBe('张三');
  });

  it('B. identifies missing required fact and populates missingFacts with recoveryHint', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          continuityType: '基本延续'
          // study.programName is missing
        }
      },
      personFacts: { displayName: '张三' }
    });

    const missingProgram = context.missingFacts.find((f) => f.factKey === 'chosenProgram');
    expect(missingProgram).toBeDefined();
    expect(missingProgram?.required).toBe(true);
    expect(missingProgram?.sourceType).toBe('answer');
    expect(missingProgram?.sourceRef).toBe('answer:study.programName');
    expect(missingProgram?.recoveryHint).toBe('请在问卷中填写拟就读课程名称');
  });

  it('C. resolves generation_input when supplied in runtimeInputs', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Data Science MSc',
          continuityType: '相邻拓展'
        }
      },
      personFacts: { displayName: '李四' },
      runtimeInputs: {
        userAcademicGoal: '希望掌握前沿大数据工程技能'
      }
    });

    const goalFact = context.knownFacts.find((f) => f.factKey === 'academicGoal');
    expect(goalFact).toBeDefined();
    expect(goalFact?.value).toBe('希望掌握前沿大数据工程技能');
    expect(goalFact?.sourceType).toBe('generation_input');
    expect(goalFact?.sourceRef).toBe('generation_input:userAcademicGoal');
  });

  it('D. marks generation_input as missing when not supplied in runtimeInputs', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Data Science MSc',
          continuityType: '相邻拓展'
        }
      },
      personFacts: { displayName: '李四' }
      // runtimeInputs omitted
    });

    const missingGoal = context.missingFacts.find((f) => f.factKey === 'academicGoal');
    expect(missingGoal).toBeDefined();
    expect(missingGoal?.required).toBe(false);
    expect(missingGoal?.sourceType).toBe('generation_input');
  });

  it('E. preserves fact provenance with stable sourceType and sourceRef', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        'study.programName': 'Bachelor of Nursing',
        'study.continuityType': '基本延续'
      },
      personFacts: { displayName: '王五' }
    });

    const programFact = context.knownFacts.find((f) => f.factKey === 'chosenProgram');
    expect(programFact?.sourceType).toBe('answer');
    expect(programFact?.sourceRef).toBe('answer:study.programName');

    const nameFact = context.knownFacts.find((f) => f.factKey === 'applicantName');
    expect(nameFact?.sourceType).toBe('person_fact');
    expect(nameFact?.sourceRef).toBe('person_fact:displayName');
  });

  it('F. preserves sensitivity metadata directly into GenerationFact', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Bachelor of Arts',
          continuityType: '基本延续'
        }
      },
      applicationFacts: {
        passportNumber: 'E12345678'
      },
      personFacts: { displayName: '赵六' }
    });

    const passportFact = context.knownFacts.find((f) => f.factKey === 'currentPassportNumber');
    expect(passportFact?.sensitivity).toBe('sensitive');

    const nameFact = context.knownFacts.find((f) => f.factKey === 'applicantName');
    expect(nameFact?.sensitivity).toBe('personal');

    const programFact = context.knownFacts.find((f) => f.factKey === 'chosenProgram');
    expect(programFact?.sensitivity).toBe('normal');
  });

  it('G. outputs explicit [NEEDS USER INPUT] marker when required fact is missing without hallucinating values', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          continuityType: '基本延续'
          // chosenProgram missing
        }
      },
      personFacts: { displayName: '钱七' }
    });

    const promptResult = buildCanonicalPrompt(syntheticTask, context, syntheticTemplate);

    expect(promptResult.hasMissingRequiredFacts).toBe(true);
    expect(promptResult.missingRequiredFactKeys).toContain('chosenProgram');
    expect(promptResult.userPrompt).toContain('[NEEDS USER INPUT: 拟就读课程]');
    expect(promptResult.userPrompt).not.toContain('undefined');
    expect(promptResult.userPrompt).not.toContain('null');
  });

  it('H. produces complete prompt with resolved facts when all required facts are available', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Master of Professional Accounting',
          continuityType: '基本延续'
        }
      },
      personFacts: { displayName: '孙八' },
      runtimeInputs: {
        userAcademicGoal: '通过 CPA 认证并在跨国企业执业'
      }
    });

    const promptResult = buildCanonicalPrompt(syntheticTask, context, syntheticTemplate);

    expect(promptResult.hasMissingRequiredFacts).toBe(false);
    expect(promptResult.missingRequiredFactKeys).toEqual([]);
    expect(promptResult.userPrompt).toContain('申请人：孙八');
    expect(promptResult.userPrompt).toContain('拟就读课程：Master of Professional Accounting');
    expect(promptResult.userPrompt).toContain('经历关联：基本延续');
    expect(promptResult.userPrompt).toContain('个人目标：通过 CPA 认证并在跨国企业执业');
  });

  it('I. does not treat optional missing fact as critical blocker', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Master of Science',
          continuityType: '基本延续'
        }
      },
      personFacts: { displayName: '周九' }
      // userAcademicGoal (optional) is omitted
    });

    const promptResult = buildCanonicalPrompt(syntheticTask, context, syntheticTemplate);

    // Optional missing fact does not flag hasMissingRequiredFacts
    expect(promptResult.hasMissingRequiredFacts).toBe(false);
    expect(promptResult.missingRequiredFactKeys).toEqual([]);
    expect(promptResult.userPrompt).toContain('[NOT PROVIDED: 个人学术目标补充]');
  });

  it('J. creates decoupled GenerationRequest without SavedProject or credentials', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Bachelor of Design',
          continuityType: '转向学习'
        }
      },
      personFacts: { displayName: '吴十' }
    });

    const promptResult = buildCanonicalPrompt(syntheticTask, context, syntheticTemplate);
    const request = createGenerationRequest(syntheticTask, promptResult, context);

    expect(request.taskKey).toBe('synthetic.study.continuity');
    expect(request.metadata.routeId).toBe('synthetic-route-id');
    expect(request.metadata.includedFacts).toEqual(
      expect.arrayContaining([
        { factKey: 'chosenProgram', sensitivity: 'normal' },
        { factKey: 'continuityType', sensitivity: 'normal' },
        { factKey: 'applicantName', sensitivity: 'personal' }
      ])
    );

    // Confirm request object does not leak private credentials or whole persistence entities
    const rawKeys = Object.keys(request);
    expect(rawKeys).not.toContain('apiKey');
    expect(rawKeys).not.toContain('savedProject');
    expect(rawKeys).not.toContain('token');
  });

  it('K. produces deterministic canonical prompt for identical context and template', () => {
    const input = {
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Master of Engineering',
          continuityType: '基本延续'
        }
      },
      personFacts: { displayName: '郑十一' }
    };

    const context1 = buildGenerationContext(input);
    const context2 = buildGenerationContext(input);

    const prompt1 = buildCanonicalPrompt(syntheticTask, context1, syntheticTemplate);
    const prompt2 = buildCanonicalPrompt(syntheticTask, context2, syntheticTemplate);

    expect(prompt1.userPrompt).toBe(prompt2.userPrompt);
    expect(prompt1.systemInstruction).toBe(prompt2.systemInstruction);
  });

  it('L. marks undeclared template placeholders as configuration error with warning, not user missing fact', () => {
    const invalidTemplate: PromptTemplateDefinition = {
      templateKey: 'synthetic.template.studyContinuity',
      userPromptTemplate: '申请人：{{applicantName}}，就读代码：{{institutionDliCode}}'
    };

    const context = buildGenerationContext({
      task: syntheticTask, // syntheticTask declares applicantName, but NOT institutionDliCode
      route: syntheticRoute,
      personFacts: { displayName: '王十二' }
    });

    const promptResult = buildCanonicalPrompt(syntheticTask, context, invalidTemplate);

    expect(promptResult.userPrompt).toContain('申请人：王十二');
    expect(promptResult.userPrompt).toContain('[UNKNOWN TEMPLATE FACT: institutionDliCode]');
    expect(promptResult.warnings).toContain('Unknown prompt placeholder: institutionDliCode');

    // Crucially: an undeclared placeholder must NOT be attributed to user missing facts
    expect(promptResult.missingRequiredFactKeys).not.toContain('institutionDliCode');
  });

  it('M. formats object fact values deterministically with sorted keys', () => {
    const unorderedObj1 = { z: 'last', a: 'first', m: 'middle' };
    const unorderedObj2 = { a: 'first', m: 'middle', z: 'last' };
    expect(formatFactValue(unorderedObj1)).toBe('a: first; m: middle; z: last');
    expect(formatFactValue(unorderedObj1)).toBe(formatFactValue(unorderedObj2));

    // Nested objects format safely without [object Object]
    const nested = { simple: 'value', complex: { inner: 'data' } };
    expect(formatFactValue(nested)).toBe('complex: [COMPLEX VALUE]; simple: value');
  });

  it('N. resolves route_metadata mapping routeId to route.id and other metadata fields', () => {
    const routeTask: GenerationTaskDefinition = {
      taskKey: 'synthetic.route.task',
      title: '路线元数据测试任务',
      outputType: 'summary',
      templateKey: 'synthetic.template.route',
      factRequirements: [
        {
          factKey: 'taskRouteId',
          label: '路线代码',
          required: true,
          source: { type: 'route_metadata', field: 'routeId' },
          sensitivity: 'normal'
        },
        {
          factKey: 'taskRouteTitle',
          label: '路线名称',
          required: true,
          source: { type: 'route_metadata', field: 'title' },
          sensitivity: 'normal'
        }
      ]
    };

    const context = buildGenerationContext({
      task: routeTask,
      route: syntheticRoute
    });

    const routeIdFact = context.knownFacts.find((f) => f.factKey === 'taskRouteId');
    expect(routeIdFact).toBeDefined();
    expect(routeIdFact?.value).toBe('synthetic-route-id');
    expect(routeIdFact?.sourceRef).toBe('route_metadata:routeId');

    const routeTitleFact = context.knownFacts.find((f) => f.factKey === 'taskRouteTitle');
    expect(routeTitleFact).toBeDefined();
    expect(routeTitleFact?.value).toBe('新西兰 · 自费学生签证');
  });

  it('O. throws deterministic error when buildCanonicalPrompt has mismatched taskKey in context', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute
    });
    const mismatchedTask: GenerationTaskDefinition = {
      ...syntheticTask,
      taskKey: 'different.task.key'
    };
    expect(() =>
      buildCanonicalPrompt(mismatchedTask, context, syntheticTemplate)
    ).toThrowError('Generation context task mismatch: expected "different.task.key", received "synthetic.study.continuity"');
  });

  it('P. throws deterministic error when buildCanonicalPrompt has mismatched templateKey', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute
    });
    const mismatchedTemplate: PromptTemplateDefinition = {
      templateKey: 'wrong.template.key',
      userPromptTemplate: 'test'
    };
    expect(() =>
      buildCanonicalPrompt(syntheticTask, context, mismatchedTemplate)
    ).toThrowError('Generation template mismatch: expected "synthetic.template.studyContinuity", received "wrong.template.key"');
  });

  it('Q. throws deterministic error when createGenerationRequest has mismatched identity fields', () => {
    const context = buildGenerationContext({
      task: syntheticTask,
      route: syntheticRoute,
      answers: {
        study: {
          programName: 'Test Program',
          continuityType: '基本延续'
        }
      },
      personFacts: { displayName: '测试人' }
    });
    const prompt = buildCanonicalPrompt(syntheticTask, context, syntheticTemplate);

    const wrongTaskKey: GenerationTaskDefinition = {
      ...syntheticTask,
      taskKey: 'wrong.task'
    };
    expect(() => createGenerationRequest(wrongTaskKey, prompt, context)).toThrowError(
      'Generation request task mismatch with prompt'
    );

    const wrongTemplateTask: GenerationTaskDefinition = {
      ...syntheticTask,
      templateKey: 'wrong.template'
    };
    expect(() => createGenerationRequest(wrongTemplateTask, prompt, context)).toThrowError(
      'Generation request template mismatch with prompt'
    );
  });

  it('R. enforces GenerationTargetRef discriminated union structure', () => {
    const checklistRef: GenerationTargetRef = {
      kind: 'checklist_item',
      targetId: 'item-123'
    };
    expect(checklistRef.kind).toBe('checklist_item');
    expect(checklistRef.targetId).toBe('item-123');

    const formRef: GenerationTargetRef = {
      kind: 'official_form_field',
      targetId: 'form-ds160',
      fieldKey: 'passportNumber'
    };
    expect(formRef.kind).toBe('official_form_field');
    expect(formRef.targetId).toBe('form-ds160');
    expect(formRef.fieldKey).toBe('passportNumber');
  });

  it('formats fact values predictably without blind JSON.stringify', () => {
    expect(formatFactValue('Hello')).toBe('Hello');
    expect(formatFactValue(123)).toBe('123');
    expect(formatFactValue(true)).toBe('true');
    expect(formatFactValue(false)).toBe('false');
    expect(formatFactValue(['A', 'B', 'C'])).toBe('A, B, C');
  });
});
