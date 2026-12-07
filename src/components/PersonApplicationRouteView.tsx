import React, { useMemo } from 'react';
import {
  groupRouteOptionsByJurisdiction,
  SUPPORTED_ROUTE_OPTIONS,
  type RouteOption
} from '../content/registry';
import { RouteSelectionGroups } from './RouteSelectionGroups';
import type { Person } from '../domain/workspace';
import { useI18n } from '../i18n/LocaleContext';

export interface PersonApplicationRouteViewProps {
  readonly person: Person;
  readonly onSelectRoute: (routeId: string) => void;
  readonly onBack: () => void;
  readonly isCreating?: boolean;
  readonly errorMessage?: string | null;
  readonly routeOptions?: readonly RouteOption[];
}

export function PersonApplicationRouteView({
  person,
  onSelectRoute,
  onBack,
  isCreating = false,
  errorMessage,
  routeOptions = SUPPORTED_ROUTE_OPTIONS
}: PersonApplicationRouteViewProps) {
  const { locale, t } = useI18n();
  const groupedRoutes = useMemo(
    () => groupRouteOptionsByJurisdiction(routeOptions, locale),
    [routeOptions, locale]
  );

  return (
    <section className="route-choice-card">
      <div className="route-choice-sticky-header">
        <div>
          <h2 style={{ margin: 0, marginBottom: '.35rem' }}>{t('personRouteTitle')}</h2>
          <p style={{ margin: 0, color: '#4b6269', fontSize: '0.95rem' }}>
            {locale === 'en' ? (
              <>Create a new visa application for <strong>{person.displayName}</strong></>
            ) : (
              <>为申请人 <strong>{person.displayName}</strong> 创建新的签证申请</>
            )}
          </p>
        </div>
        <button type="button" className="secondary" onClick={onBack} disabled={isCreating}>
          {t('personRouteBackHub')}
        </button>
      </div>

      {errorMessage ? (
        <div role="alert" className="hub-error-alert">
          <p>{errorMessage}</p>
        </div>
      ) : null}

      <RouteSelectionGroups
        groups={groupedRoutes}
        onSelectRoute={onSelectRoute}
        disabled={isCreating}
      />
    </section>
  );
}
