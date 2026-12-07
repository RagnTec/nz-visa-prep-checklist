import React from 'react';
import { useI18n } from '../i18n/LocaleContext';

export interface HomeNavigationHeroProps {
  readonly onOpenGuideHub: () => void;
  readonly onOpenDiscoveryScaffold: () => void;
  readonly onScrollToPreparation?: () => void;
}

export const HomeNavigationHero: React.FC<HomeNavigationHeroProps> = ({
  onOpenGuideHub,
  onOpenDiscoveryScaffold,
  onScrollToPreparation
}) => {
  const { t } = useI18n();

  return (
    <section className="home-hero-container" aria-label={t('homeTitle')}>
      {/* Compact Hero */}
      <div className="home-hero-compact">
        <p className="eyebrow">{t('homeEyebrow')}</p>
        <h1>{t('homeTitle')}</h1>
        <p className="hero-subtext">{t('homeSubtext')}</p>
      </div>

      {/* Two Visually Equal Primary Action Cards on Desktop */}
      <div className="home-primary-grid">
        <article className="home-primary-card" aria-labelledby="entry-guide-hub-title">
          <div className="home-entry-tag">{t('homeGuideTag')}</div>
          <h2 id="entry-guide-hub-title" className="home-entry-title">{t('homeGuideTitle')}</h2>
          <p className="home-entry-desc">{t('homeGuideDesc')}</p>
          <div className="home-entry-action">
            <button
              type="button"
              className="primary btn-card-action"
              onClick={onOpenGuideHub}
            >
              {t('homeGuideAction')}
            </button>
          </div>
        </article>

        <article className="home-primary-card" aria-labelledby="entry-discovery-title">
          <div className="home-entry-tag">{t('homeDiscoveryTag')}</div>
          <h2 id="entry-discovery-title" className="home-entry-title">{t('homeDiscoveryTitle')}</h2>
          <p className="home-entry-desc">{t('homeDiscoveryDesc')}</p>
          <div className="home-entry-action">
            <button
              type="button"
              className="secondary btn-card-action"
              onClick={onOpenDiscoveryScaffold}
            >
              {t('homeDiscoveryAction')}
            </button>
          </div>
        </article>
      </div>

      {/* Clearly Secondary Preparation Strip */}
      <div className="home-secondary-strip" aria-labelledby="entry-prep-title">
        <div className="secondary-strip-text">
          <div className="home-entry-tag secondary-tag">{t('homePrepTag')}</div>
          <h2 id="entry-prep-title" className="secondary-strip-title">{t('homePrepTitle')}</h2>
          <p className="secondary-strip-desc">{t('homePrepDesc')}</p>
        </div>
        {onScrollToPreparation ? (
          <button
            type="button"
            className="secondary btn-secondary-prep"
            onClick={onScrollToPreparation}
          >
            {t('homePrepAction')}
          </button>
        ) : null}
      </div>
    </section>
  );
};
