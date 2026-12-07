import { describe, expect, it } from 'vitest';
import type { ReusedFactStates } from '../src/domain/applicationFactMaterialization';
import {
  resolveReusedFactPresentation,
  confirmApplicationReusedFact,
  REUSED_FACT_LABELS
} from '../src/domain/reusedFactPresentation';

describe('Reusable Fact Field Presentation & Application Confirmation Domain', () => {
  const sampleReusedStates: ReusedFactStates = {
    'applicant.dateOfBirth': {
      applicationPath: 'applicant.dateOfBirth',
      factKey: 'dateOfBirth',
      reusePolicy: 'safe_reuse',
      lastConfirmedAt: '2026-08-01T10:00:00.000Z',
      sourceApplicationId: 'app-source-1'
    },
    'applicant.email': {
      applicationPath: 'applicant.email',
      factKey: 'email',
      reusePolicy: 'confirm_reuse',
      status: 'pending_confirmation',
      lastConfirmedAt: '2026-08-01T10:00:00.000Z',
      sourceApplicationId: 'app-source-2'
    },
    'applicant.address': {
      applicationPath: 'applicant.address',
      factKey: 'residentialAddress',
      reusePolicy: 'confirm_reuse',
      status: 'confirmed',
      lastConfirmedAt: '2026-08-01T10:00:00.000Z',
      confirmedAt: '2026-09-02T12:00:00.000Z',
      sourceApplicationId: 'app-source-3'
    }
  };

  it('missing reusedFactState resolves to no_reuse', () => {
    const result = resolveReusedFactPresentation('applicant.unboundField', sampleReusedStates);
    expect(result).toEqual({ kind: 'no_reuse' });

    const resultUndefinedStates = resolveReusedFactPresentation('applicant.email', undefined);
    expect(resultUndefinedStates).toEqual({ kind: 'no_reuse' });

    const resultEmptyPath = resolveReusedFactPresentation('', sampleReusedStates);
    expect(resultEmptyPath).toEqual({ kind: 'no_reuse' });
  });

  it('non-empty answer without reusedFactState does not imply reuse', () => {
    // Even if an answer exists, without a record in reusedFactStates, it must NOT be treated as reused
    const currentAnswer = '1995-06-15';
    const result = resolveReusedFactPresentation('applicant.manualField', sampleReusedStates, currentAnswer);
    expect(result).toEqual({ kind: 'no_reuse' });
  });

  it('safe_reuse resolves to "来自个人资料" without allowing confirmation', () => {
    const result = resolveReusedFactPresentation('applicant.dateOfBirth', sampleReusedStates);
    expect(result).toEqual({
      kind: 'safe_reuse',
      label: REUSED_FACT_LABELS.safe_reuse,
      allowsConfirmation: false,
      lastConfirmedAt: '2026-08-01T10:00:00.000Z'
    });
    if (result.kind === 'safe_reuse') {
      expect(result.label).toBe('来自个人资料');
    }
  });

  it('pending confirm_reuse resolves to "来自个人资料 · 待确认" and allows confirmation', () => {
    const result = resolveReusedFactPresentation('applicant.email', sampleReusedStates);
    expect(result).toEqual({
      kind: 'confirm_reuse_pending',
      label: REUSED_FACT_LABELS.confirm_reuse_pending,
      allowsConfirmation: true,
      lastConfirmedAt: '2026-08-01T10:00:00.000Z'
    });
    if (result.kind === 'confirm_reuse_pending') {
      expect(result.label).toBe('来自个人资料 · 待确认');
    }
  });

  it('confirmed confirm_reuse resolves to "已在本申请确认" and does not allow confirmation', () => {
    const result = resolveReusedFactPresentation('applicant.address', sampleReusedStates);
    expect(result).toEqual({
      kind: 'confirm_reuse_confirmed',
      label: REUSED_FACT_LABELS.confirm_reuse_confirmed,
      allowsConfirmation: false,
      confirmedAt: '2026-09-02T12:00:00.000Z',
      lastConfirmedAt: '2026-08-01T10:00:00.000Z'
    });
    if (result.kind === 'confirm_reuse_confirmed') {
      expect(result.label).toBe('已在本申请确认');
    }
  });

  it('labels do not expose raw internal IDs or policy names', () => {
    for (const label of Object.values(REUSED_FACT_LABELS)) {
      expect(label).not.toMatch(/safe_reuse|confirm_reuse|pending_confirmation|applicant\./);
    }
  });

  it('confirmApplicationReusedFact transitions pending_confirmation to confirmed with explicit timestamp', () => {
    const explicitTimestamp = '2026-09-02T16:45:00.000Z';
    const answers = {
      applicant: {
        email: 'alice.confirmed@example.com'
      }
    };
    const answersSnapshot = JSON.stringify(answers);

    const result = confirmApplicationReusedFact({
      applicationPath: 'applicant.email',
      reusedFactStates: sampleReusedStates,
      confirmedAt: explicitTimestamp
    });

    expect(result.success).toBe(true);
    if (!result.success) return;

    // Confirmed fact updated correctly
    expect(result.updatedState).toEqual({
      applicationPath: 'applicant.email',
      factKey: 'email',
      reusePolicy: 'confirm_reuse',
      status: 'confirmed',
      confirmedAt: explicitTimestamp,
      lastConfirmedAt: '2026-08-01T10:00:00.000Z',
      sourceApplicationId: 'app-source-2'
    });

    // Reused fact states map updated
    expect(result.reusedFactStates['applicant.email']).toEqual(result.updatedState);

    // Other reused fact states remain intact
    expect(result.reusedFactStates['applicant.dateOfBirth']).toEqual(sampleReusedStates['applicant.dateOfBirth']);
    expect(result.reusedFactStates['applicant.address']).toEqual(sampleReusedStates['applicant.address']);

    // Application answer is completely unmutated
    expect(JSON.stringify(answers)).toBe(answersSnapshot);
  });

  it('confirmApplicationReusedFact fails when confirming a safe_reuse fact', () => {
    const result = confirmApplicationReusedFact({
      applicationPath: 'applicant.dateOfBirth',
      reusedFactStates: sampleReusedStates,
      confirmedAt: '2026-09-02T16:50:00.000Z'
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/safe_reuse/);
    }
  });

  it('confirmApplicationReusedFact fails when confirming a non-existent state', () => {
    const result = confirmApplicationReusedFact({
      applicationPath: 'applicant.nonexistent',
      reusedFactStates: sampleReusedStates,
      confirmedAt: '2026-09-02T16:50:00.000Z'
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/No materialized fact state found/);
    }
  });
});
