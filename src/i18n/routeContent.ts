import type { RoutePack } from '../domain/route';
import { formatRouteDisplayName, formatRoutePrimaryLabel } from './index';
import type { AvailableLocale } from './types';

/**
 * Presentation adapter for route and checklist text.
 * Never mutates stable route/question/item/field IDs or stored answer values.
 * Returns original source text when no reviewed translation exists for the target locale.
 */
export function localizeRouteText(
  pack: Pick<RoutePack, 'contentTranslations'>,
  sourceText: string,
  locale: AvailableLocale
): { readonly text: string; readonly isFallback: boolean } {
  if (locale === 'zh-CN') {
    return { text: sourceText, isFallback: false };
  }
  const translated = pack.contentTranslations?.[sourceText];
  if (typeof translated === 'string' && translated.trim().length > 0) {
    return { text: translated, isFallback: false };
  }
  return { text: sourceText, isFallback: true };
}

/**
 * Indicates whether a route pack has untranslated long-form policy/checklist content
 * in the active locale so UI views can display an explicit fallback notice.
 */
export function hasUntranslatedRouteContent(
  pack: Pick<RoutePack, 'contentTranslations' | 'items'>,
  locale: AvailableLocale
): boolean {
  if (locale === 'zh-CN') return false;
  const translations = pack.contentTranslations;
  if (!translations) return true;
  return pack.items.some((item) => !translations[item.title]);
}

export function getLocalizedRouteLabel(
  pack: Pick<RoutePack, 'id' | 'jurisdiction' | 'routeCategory'>,
  locale: AvailableLocale
): { readonly primaryLabel: string; readonly displayName: string } {
  return {
    primaryLabel: formatRoutePrimaryLabel(pack.jurisdiction, pack.routeCategory, locale),
    displayName: formatRouteDisplayName(pack.id, locale)
  };
}
