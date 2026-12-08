import { UI_SURVEY_PAGE_PREFIX } from './config';
import type { PreparationMode } from '../domain/progressivePreparation';

const MODE_KEY_SUFFIX = 'mode.';

export function getSavedPreparationMode(projectId = 'default'): PreparationMode | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(`${UI_SURVEY_PAGE_PREFIX}${MODE_KEY_SUFFIX}${projectId}`);
    if (raw === 'quick' || raw === 'detailed') return raw;
    return null;
  } catch {
    return null;
  }
}

export function setSavedPreparationMode(mode: PreparationMode, projectId = 'default'): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (mode !== 'quick' && mode !== 'detailed') return;
    window.localStorage.setItem(`${UI_SURVEY_PAGE_PREFIX}${MODE_KEY_SUFFIX}${projectId}`, mode);
  } catch {}
}

export function clearSavedPreparationMode(projectId = 'default'): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(`${UI_SURVEY_PAGE_PREFIX}${MODE_KEY_SUFFIX}${projectId}`);
  } catch {}
}
