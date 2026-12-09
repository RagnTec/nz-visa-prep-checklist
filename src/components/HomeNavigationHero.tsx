import React from 'react';
import { useI18n } from '../i18n/LocaleContext';

export interface HomeNavigationHeroProps {
  readonly onOpenGuideHub: () => void;
  readonly onOpenDiscoveryScaffold: () => void;
  readonly onScrollToPreparation?: () => void;
  readonly onOpenApplicationHub?: () => void;
}

export const HomeNavigationHero: React.FC<HomeNavigationHeroProps> = ({
  onOpenGuideHub,
  onOpenDiscoveryScaffold,
  onScrollToPreparation,
  onOpenApplicationHub
}) => {
  const { locale, t } = useI18n();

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
      {onOpenApplicationHub ? (
        <div className="home-secondary-strip" aria-label={locale === 'en' ? 'Continue existing application' : '继续已有申请'}>
          <div className="secondary-strip-text">
            <div className="home-entry-tag secondary-tag">
              {locale === 'en' ? 'Existing Workspace' : '已有准备档案'}
            </div>
            <h2 className="secondary-strip-title">
              {locale === 'en' ? 'Continue an existing application' : '继续已有申请'}
            </h2>
            <p className="secondary-strip-desc">
              {locale === 'en'
                ? 'Resume your saved questionnaire, checklist progress, or switch applicants.'
                : '从申请中心继续未完成的问卷或材料清单，或切换申请人。'}
            </p>
          </div>
          <button
            type="button"
            className="secondary btn-secondary-prep"
            onClick={onOpenApplicationHub}
          >
            {locale === 'en' ? 'Continue Application' : '继续已有申请'}
          </button>
        </div>
      ) : null}
    </section>
  );
};
