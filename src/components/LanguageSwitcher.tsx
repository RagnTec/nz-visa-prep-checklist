import React from 'react';
import { useI18n } from '../i18n/LocaleContext';
import type { AvailableLocale } from '../i18n/types';

export const LanguageSwitcher: React.FC = () => {
  const { locale, setLocale, t } = useI18n();

  const handleSelect = (next: AvailableLocale) => {
    if (next !== locale) {
      setLocale(next);
    }
  };

  return (
    <div className="language-switcher" role="group" aria-label={t('languageLabel')}>
      <button
        type="button"
        className={`lang-btn ${locale === 'zh-CN' ? 'is-active' : ''}`}
        aria-pressed={locale === 'zh-CN'}
        onClick={() => handleSelect('zh-CN')}
      >
        {t('languageZh')}
      </button>
      <button
        type="button"
        className={`lang-btn ${locale === 'en' ? 'is-active' : ''}`}
        aria-pressed={locale === 'en'}
        onClick={() => handleSelect('en')}
      >
        {t('languageEn')}
      </button>
    </div>
  );
};
