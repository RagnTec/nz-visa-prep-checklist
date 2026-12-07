import React from 'react';
import { useI18n } from '../i18n/LocaleContext';
import { LanguageSwitcher } from './LanguageSwitcher';

export type ProductArea = 'home' | 'guide' | 'discovery' | 'prep' | 'hub';

export interface ProductShellHeaderProps {
  readonly activeArea: ProductArea;
  readonly onOpenHome: () => void;
  readonly onOpenGuide: () => void;
  readonly onOpenDiscovery: () => void;
  readonly onOpenPrep: () => void;
}

export const ProductShellHeader: React.FC<ProductShellHeaderProps> = ({
  activeArea,
  onOpenHome,
  onOpenGuide,
  onOpenDiscovery,
  onOpenPrep
}) => {
  const { t } = useI18n();

  return (
    <header className="product-shell-header no-print">
      <div className="product-shell-header-inner">
        <button
          type="button"
          className="product-shell-brand"
          onClick={onOpenHome}
        >
          {t('brandTitle')}
        </button>

        <nav className="product-shell-nav" aria-label={t('navAriaLabel')}>
          <button
            type="button"
            className={`shell-nav-btn ${activeArea === 'guide' ? 'is-active' : ''}`}
            aria-current={activeArea === 'guide' ? 'page' : undefined}
            onClick={onOpenGuide}
          >
            {t('navGuide')}
          </button>
          <button
            type="button"
            className={`shell-nav-btn ${activeArea === 'discovery' ? 'is-active' : ''}`}
            aria-current={activeArea === 'discovery' ? 'page' : undefined}
            onClick={onOpenDiscovery}
          >
            {t('navDiscovery')}
          </button>
          <button
            type="button"
            className={`shell-nav-btn ${activeArea === 'prep' || activeArea === 'hub' ? 'is-active' : ''}`}
            aria-current={activeArea === 'prep' || activeArea === 'hub' ? 'page' : undefined}
            onClick={onOpenPrep}
          >
            {t('navPrep')}
          </button>
        </nav>

        <LanguageSwitcher />
      </div>
    </header>
  );
};
