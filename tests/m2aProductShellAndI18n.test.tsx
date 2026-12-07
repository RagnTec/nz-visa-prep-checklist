import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import 'fake-indexeddb/auto';
import App from '../src/App';
import {
  LOCALE_STORAGE_KEY,
  LocaleProvider,
  readStoredLocale
} from '../src/i18n/LocaleContext';
import {
  getLocalizedRouteLabel,
  hasUntranslatedRouteContent,
  localizeRouteText
} from '../src/i18n/routeContent';
import { GuideHubView } from '../src/components/GuideHubView';
import { LanguageSwitcher } from '../src/components/LanguageSwitcher';

describe('M2-A Product Shell and Internationalisation Foundation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = '';
  });

  it('defaults to zh-CN, switches to en, persists preference under nzVisaPrepChecklist namespace, and updates document.lang', () => {
    expect(readStoredLocale()).toBe('zh-CN');

    render(
      <LocaleProvider>
        <LanguageSwitcher />
      </LocaleProvider>
    );

    expect(document.documentElement.lang).toBe('zh-CN');
    const enBtn = screen.getByRole('button', { name: 'EN' });
    fireEvent.click(enBtn);

    expect(enBtn).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en');
    expect(LOCALE_STORAGE_KEY).toBe('nzVisaPrepChecklist.ui.locale');
    expect(document.documentElement.lang).toBe('en');
  });

  it('preserves stable route IDs and signals explicit fallback for untranslated route content', () => {
    const mockPack = {
      id: 'nz-student-fee-paying',
      jurisdiction: 'nz',
      routeCategory: 'study' as const,
      items: [{ title: '有效护照' }] as unknown as import('../src/domain/types').ChecklistItem[],
      contentTranslations: undefined
    };

    expect(getLocalizedRouteLabel(mockPack, 'en')).toEqual({
      primaryLabel: 'New Zealand · Study Visa',
      displayName: 'Fee Paying Student Visa'
    });
    expect(hasUntranslatedRouteContent(mockPack, 'zh-CN')).toBe(false);
    expect(hasUntranslatedRouteContent(mockPack, 'en')).toBe(true);
    expect(localizeRouteText(mockPack, '有效护照', 'en')).toEqual({
      text: '有效护照',
      isFallback: true
    });
  });

  it('shows explicit source-language fallback notice in GuideHubView when locale is en', () => {
    render(
      <LocaleProvider initialLocale="en">
        <GuideHubView onSelectRoute={() => {}} onBackHome={() => {}} />
      </LocaleProvider>
    );

    expect(screen.getByRole('heading', { name: 'Visa Route Guides' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/original Chinese source text/i);
  });

  it('allows Guide and Discovery navigation without creating an application and preserves Discovery state across language switching', async () => {
    render(<App />);

    const guideNav = await screen.findByRole('button', { name: '签证指南' });
    fireEvent.click(guideNav);
    expect(screen.getByRole('heading', { name: '查找签证路线' })).toBeInTheDocument();

    const discoveryNav = screen.getByRole('button', { name: '路线探索' });
    fireEvent.click(discoveryNav);

    // Select a discovery goal option, then switch language to EN and confirm Discovery stays mounted
    const goalOption = screen.getByRole('checkbox', { name: /学习或提升学历/ });
    fireEvent.click(goalOption);
    expect(goalOption).toBeChecked();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('button', { name: 'Discovery' })).toHaveAttribute('aria-current', 'page');
    expect(goalOption).toBeChecked();
  });
});
