import { describe, expect, it } from 'vitest';
import {
  nzStudentFeePayingRoutePack,
  nzStudentStudyContinuityTask,
  nzStudentStudyContinuityTemplate,
  NZ_STUDENT_STUDY_CONTINUITY_TASK_KEY,
  NZ_STUDENT_STUDY_CONTINUITY_TEMPLATE_KEY,
  projectNzStudentAnswersForGeneration
} from '../src/content/nz/student-fee-paying';
import { buildGenerationContext } from '../src/domain/generationContext';
import { buildCanonicalPrompt, createGenerationRequest } from '../src/domain/promptBuilder';

describe('C4C-1.1: Study Continuity Pilot Semantic Hardening', () => {
  it('A. programName and institutionName are independent generation_input requirements', () => {
    const programReq = nzStudentStudyContinuityTask.factRequirements.find(
      (r) => r.factKey === 'programName'
    );
    expect(programReq).toBeDefined();
    expect(programReq?.label).toBe('拟就读课程');
    expect(programReq?.required).toBe(true);
    expect(programReq?.source).toEqual({
      type: 'generation_input',
      inputKey: 'programName'
    });
    expect(programReq?.recoveryHint).toBe('请补充拟就读的课程名称');

    const instReq = nzStudentStudyContinuityTask.factRequirements.find(
      (r) => r.factKey === 'institutionName'
    );
    expect(instReq).toBeDefined();
    expect(instReq?.label).toBe('教育机构');
    expect(instReq?.required).toBe(true);
    expect(instReq?.source).toEqual({
      type: 'generation_input',
      inputKey: 'institutionName'
    });
    expect(instReq?.recoveryHint).toBe('请补充教育机构名称');
  });

  it('B. personal background facts have sensitivity = personal', () => {
    const personalFactKeys = [
      'studyRelation',
      'priorExperienceSummary',
      'targetCapabilityOrGoal',
      'applicantType',
      'educationRecordContexts'
    ];

    for (const key of personalFactKeys) {
      const req = nzStudentStudyContinuityTask.factRequirements.find((r) => r.factKey === key);
      expect(req).toBeDefined();
      expect(req?.sensitivity).toBe('personal');
    }
  });

  it('C. program and institution facts maintain sensitivity = normal', () => {
    const normalFactKeys = ['programName', 'institutionName'];

    for (const key of normalFactKeys) {
      const req = nzStudentStudyContinuityTask.factRequirements.find((r) => r.factKey === key);
      expect(req).toBeDefined();
      expect(req?.sensitivity).toBe('normal');
    }
  });

  it('D. Prompt and Task do not demand unprovided currentStageRationale', () => {
    const factKeys = nzStudentStudyContinuityTask.factRequirements.map((r) => r.factKey);
    expect(factKeys).not.toContain('currentStageRationale');

    // Prompt instructions should not force model to fabricate "why at this specific stage"
    expect(nzStudentStudyContinuityTemplate.userPromptTemplate).not.toContain(
      '阐明为什么在当前阶段选择该课程'
    );
    expect(nzStudentStudyContinuityTemplate.userPromptTemplate).not.toContain(
      '为什么现在是这个时间点'
    );
    expect(nzStudentStudyContinuityTemplate.systemInstruction).not.toContain('当前阶段');
  });

  it('E. internal enum codes do not leak into canonical Prompt, displaying human-readable labels', () => {
    const rawAnswers: Record<string, unknown> = {
      background: {
        applicantType: 'employed_or_previously_employed',
        studyRelation: 'adjacent_capability'
      },
      education: {
        recordContexts: ['completed_qualification']
      }
    };

    const runtimeInputs = {
      programName: 'Master of Information Technology',
      institutionName: 'University of Auckland',
      priorExperienceSummary: '5年软件研发经验',
      targetCapabilityOrGoal: '拓展云计算与分布式系统架构设计能力'
    };

    const projectedAnswers = projectNzStudentAnswersForGeneration(rawAnswers);

    const context = buildGenerationContext({
      task: nzStudentStudyContinuityTask,
      route: nzStudentFeePayingRoutePack,
      answers: projectedAnswers,
      runtimeInputs
    });

    const promptResult = buildCanonicalPrompt(
      nzStudentStudyContinuityTask,
      context,
      nzStudentStudyContinuityTemplate
    );

    // Prompt MUST NOT contain raw internal enum codes
    expect(promptResult.userPrompt).not.toContain('employed_or_previously_employed');
    expect(promptResult.userPrompt).not.toContain('adjacent_capability');
    expect(promptResult.userPrompt).not.toContain('completed_qualification');

    // Prompt MUST contain user-facing Chinese labels from existing question options
    expect(promptResult.userPrompt).toContain('相邻拓展');
    expect(promptResult.userPrompt).toContain('我目前或过去有工作经历');
    expect(promptResult.userPrompt).toContain('已完成一项或多项学历、课程或培训');
  });

  it('F. missing programName or institutionName produces separate NEEDS USER INPUT markers', () => {
    const rawAnswers: Record<string, unknown> = {
      background: {
        studyRelation: 'continuation'
      }
    };

    // Missing institutionName, priorExperienceSummary, targetCapabilityOrGoal
    const runtimeInputs = {
      programName: 'Bachelor of Arts'
    };

    const context = buildGenerationContext({
      task: nzStudentStudyContinuityTask,
      route: nzStudentFeePayingRoutePack,
      answers: projectNzStudentAnswersForGeneration(rawAnswers),
      runtimeInputs
    });

    const promptResult = buildCanonicalPrompt(
      nzStudentStudyContinuityTask,
      context,
      nzStudentStudyContinuityTemplate
    );

    expect(promptResult.hasMissingRequiredFacts).toBe(true);
    expect(promptResult.missingRequiredFactKeys).toContain('institutionName');
    expect(promptResult.missingRequiredFactKeys).toContain('priorExperienceSummary');
    expect(promptResult.missingRequiredFactKeys).toContain('targetCapabilityOrGoal');
    expect(promptResult.missingRequiredFactKeys).not.toContain('programName');

    expect(promptResult.userPrompt).toContain('拟就读课程：Bachelor of Arts');
    expect(promptResult.userPrompt).toContain('[NEEDS USER INPUT: 教育机构]');
    expect(promptResult.userPrompt).toContain('[NEEDS USER INPUT: 过往相关经历简述]');
    expect(promptResult.userPrompt).toContain('[NEEDS USER INPUT: 学习目标与运用方向]');
  });

  it('G. Pilot does not depend on passport, DOB, address or unrelated person facts', () => {
    const sourceTypes = nzStudentStudyContinuityTask.factRequirements.map(
      (r) => r.source.type
    );
    expect(sourceTypes).not.toContain('person_fact');

    const factKeys = nzStudentStudyContinuityTask.factRequirements.map((r) => r.factKey);
    expect(factKeys).not.toContain('passportNumber');
    expect(factKeys).not.toContain('dateOfBirth');
    expect(factKeys).not.toContain('address');
    expect(factKeys).not.toContain('phone');
    expect(factKeys).not.toContain('email');
  });

  it('H. targetRef correctly points to background.studyConnection', () => {
    expect(nzStudentStudyContinuityTask.targetRef).toEqual({
      kind: 'checklist_item',
      targetId: 'background.studyConnection'
    });
  });

  it('I. creates decoupled GenerationRequest preserving sensitivity metadata in includedFacts', () => {
    const rawAnswers: Record<string, unknown> = {
      background: {
        studyRelation: 'significant_transition'
      }
    };

    const runtimeInputs = {
      programName: 'Postgraduate Diploma in Business Administration',
      institutionName: 'AUT University',
      priorExperienceSummary: '拥有多年设计背景，负责产品规划',
      targetCapabilityOrGoal: '掌握商业分析与管理方法'
    };

    const context = buildGenerationContext({
      task: nzStudentStudyContinuityTask,
      route: nzStudentFeePayingRoutePack,
      answers: projectNzStudentAnswersForGeneration(rawAnswers),
      runtimeInputs
    });

    const promptResult = buildCanonicalPrompt(
      nzStudentStudyContinuityTask,
      context,
      nzStudentStudyContinuityTemplate
    );

    const request = createGenerationRequest(
      nzStudentStudyContinuityTask,
      promptResult,
      context
    );

    expect(request.taskKey).toBe('nz.student.studyContinuity');
    expect(request.metadata.routeId).toBe('nz-student-fee-paying');
    expect(request.metadata.includedFacts).toEqual(
      expect.arrayContaining([
        { factKey: 'programName', sensitivity: 'normal' },
        { factKey: 'institutionName', sensitivity: 'normal' },
        { factKey: 'studyRelation', sensitivity: 'personal' },
        { factKey: 'priorExperienceSummary', sensitivity: 'personal' },
        { factKey: 'targetCapabilityOrGoal', sensitivity: 'personal' }
      ])
    );
  });
});
