import { describe, expect, it } from 'vitest';
import {
  buildPreparationFieldKey,
  parsePreparationFieldKey
} from '../src/domain/preparationFieldState';

describe('Preparation Field State composite key contract', () => {
  it('performs round-trip building and parsing cleanly', () => {
    const formItemId = 'item-us-ds160';
    const fieldKey = 'sevisId';

    const compositeKey = buildPreparationFieldKey(formItemId, fieldKey);
    expect(compositeKey).toBe('item-us-ds160::sevisId');

    const parsed = parsePreparationFieldKey(compositeKey);
    expect(parsed).toEqual({
      formItemId: 'item-us-ds160',
      fieldKey: 'sevisId'
    });
  });

  it('guarantees different forms with identical fieldKey do not collide', () => {
    const keyFormA = buildPreparationFieldKey('item-nz-online-main', 'intendedTravelDate');
    const keyFormB = buildPreparationFieldKey('item-nz-online-supplementary', 'intendedTravelDate');

    expect(keyFormA).not.toBe(keyFormB);
    expect(keyFormA).toBe('item-nz-online-main::intendedTravelDate');
    expect(keyFormB).toBe('item-nz-online-supplementary::intendedTravelDate');

    expect(parsePreparationFieldKey(keyFormA)?.formItemId).toBe('item-nz-online-main');
    expect(parsePreparationFieldKey(keyFormB)?.formItemId).toBe('item-nz-online-supplementary');
  });

  it('trims leading and trailing whitespace from formItemId and fieldKey', () => {
    const compositeKey = buildPreparationFieldKey('   item-us-ds160   ', '   sevisId   ');
    expect(compositeKey).toBe('item-us-ds160::sevisId');

    const parsed = parsePreparationFieldKey(compositeKey);
    expect(parsed).toEqual({
      formItemId: 'item-us-ds160',
      fieldKey: 'sevisId'
    });
  });

  it('rejects invalid composite keys by returning undefined', () => {
    // Missing delimiter
    expect(parsePreparationFieldKey('item-us-ds160')).toBeUndefined();
    expect(parsePreparationFieldKey('item_without_separator')).toBeUndefined();

    // Empty string
    expect(parsePreparationFieldKey('')).toBeUndefined();

    // Only delimiter
    expect(parsePreparationFieldKey('::')).toBeUndefined();

    // Missing formItemId
    expect(parsePreparationFieldKey('::fieldKey')).toBeUndefined();

    // Missing fieldKey
    expect(parsePreparationFieldKey('formItemId::')).toBeUndefined();

    // Multiple delimiters
    expect(parsePreparationFieldKey('form-A::middle::fieldKey')).toBeUndefined();
    expect(parsePreparationFieldKey('a::b::c::d')).toBeUndefined();
  });

  it('adheres to the three-state readiness contract', () => {
    const validStates: import('../src/domain/types').PreparationFieldReadiness[] = [
      'not_started',
      'prepared',
      'not_applicable'
    ];
    const statuses: import('../src/domain/types').PreparationFieldStatus[] = validStates.map((status) => ({
      status,
      sourceItemId: status === 'prepared' ? 'item-doc-1' : undefined,
      memo: status === 'not_applicable' ? 'Confirmed inapplicable by user' : undefined
    }));

    expect(statuses).toHaveLength(3);
    expect(statuses[0].status).toBe('not_started');
    expect(statuses[1].status).toBe('prepared');
    expect(statuses[2].status).toBe('not_applicable');
  });
});
