import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { LocaleProvider } from '../src/i18n/LocaleContext';
import { SUPPORTED_ROUTE_OPTIONS } from '../src/content/registry';
import { getRouteOverview, listRouteOverviews } from '../src/domain/routeOverview';
import { GuideHubView } from '../src/components/GuideHubView';
import { RouteSnapshotView } from '../src/components/RouteSnapshotView';

describe('Route Overview Projection & Public Route Browsing', () => {
  it('projects every route in SUPPORTED_ROUTE_OPTIONS with independent capability dimensions', () => {
    const overviews = listRouteOverviews('zh-CN');
    const overviewIds = new Set(overviews.map((o) => o.routeId));

    for (const option of SUPPORTED_ROUTE_OPTIONS) {
      expect(overviewIds.has(option.routeId)).toBe(true);
    }

    const nzStudent = getRouteOverview('nz-student-fee-paying', 'zh-CN');
    expect(nzStudent?.capabilities).toEqual({
      basicOverviewStatus: 'available',
      guideStatus: 'draft',
      discoveryStatus: 'supported',
      preparationStatus: 'available',
      officialFormStatus: 'available',
      generationAssistanceStatus: 'available'
    });

    const caStudy = getRouteOverview('ca-study-permit', 'zh-CN');
    expect(caStudy?.capabilities.basicOverviewStatus).toBe('available');
    expect(caStudy?.capabilities.guideStatus).toBe('planned');
    expect(caStudy?.capabilities.discoveryStatus).toBe('supported');
    expect(caStudy?.capabilities.preparationStatus).toBe('available');
    expect(caStudy?.sources.length).toBeGreaterThan(0);
  });

  it('displays all supported routes and all four jurisdictions in Browse All Routes', () => {
    render(
      <LocaleProvider initialLocale="zh-CN">
        <GuideHubView initialMode="all" onSelectRoute={vi.fn()} onBackHome={vi.fn()} onStartPreparation={vi.fn()} />
      </LocaleProvider>
    );

    expect(screen.getByRole('button', { name: '新西兰' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '加拿大' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '澳大利亚' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '美国' })).toBeInTheDocument();

    for (const option of SUPPORTED_ROUTE_OPTIONS) {
      expect(document.getElementById(`route-title-${option.routeId}`)).toBeInTheDocument();
    }
  });

  it('filters by country and purpose accurately and renders resettable empty state', () => {
    render(
      <LocaleProvider initialLocale="en">
        <GuideHubView initialMode="all" onSelectRoute={vi.fn()} onBackHome={vi.fn()} onStartPreparation={vi.fn()} />
      </LocaleProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Australia' }));
    expect(document.getElementById('route-title-au-visitor')).toBeInTheDocument();
    expect(document.getElementById('route-title-nz-student-fee-paying')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Work' }));
    expect(screen.getByText(/No visa routes match the selected filters/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }));
    expect(document.getElementById('route-title-nz-student-fee-paying')).toBeInTheDocument();
    expect(document.getElementById('route-title-au-visitor')).toBeInTheDocument();
  });

  it('distinguishes basic overview from full guide and exposes preparation entry without auto-creating an application', () => {
    const onSelectRoute = vi.fn();
    const onStartPreparation = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <GuideHubView
          initialMode="all"
          onSelectRoute={onSelectRoute}
          onBackHome={vi.fn()}
          onStartPreparation={onStartPreparation}
        />
      </LocaleProvider>
    );

    expect(screen.getByRole('button', { name: /View Fee Paying Student Visa 30-second guide/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View Visitor Visa \(Subclass 600\) basic overview/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /View Visitor Visa \(Subclass 600\) basic overview/i }));
    expect(onSelectRoute).toHaveBeenCalledWith('au-visitor');
    expect(onStartPreparation).not.toHaveBeenCalled();
  });

  it('renders Basic Overview in RouteSnapshotView for routes without a full guide and preserves full guide for nz-student-fee-paying', () => {
    const onStartPrep = vi.fn();
    const { rerender } = render(
      <LocaleProvider initialLocale="en">
        <RouteSnapshotView routeId="ca-study-permit" onBackToHub={vi.fn()} onStartPreparation={onStartPrep} />
      </LocaleProvider>
    );

    expect(screen.getByRole('heading', { name: 'Study Permit' })).toBeInTheDocument();
    expect(screen.getByText(/Basic Overview · Full Guide Planned/i)).toBeInTheDocument();
    expect(screen.getByText(/Official Source References/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Start preparation/i })[0]);
    expect(onStartPrep).toHaveBeenCalledWith('ca-study-permit');

    rerender(
      <LocaleProvider initialLocale="zh-CN">
        <RouteSnapshotView routeId="nz-student-fee-paying" onBackToHub={vi.fn()} onStartPreparation={onStartPrep} />
      </LocaleProvider>
    );
    expect(screen.getByText('这是什么')).toBeInTheDocument();
    expect(screen.getByText('官方第一手政策来源与核实记录')).toBeInTheDocument();
  });

  it('discloses Discovery coverage boundaries without implying ineligibility for uncovered routes', () => {
    render(
      <LocaleProvider initialLocale="en">
        <GuideHubView
          initialMode="related"
          discoveryAnswers={{
            goals: ['study_degree'],
            existingAssets: ['school_offer'],
            practicalPreferences: [],
            planningContext: 'finish_stage_then_decide'
          }}
          onSelectRoute={vi.fn()}
          onBackHome={vi.fn()}
        />
      </LocaleProvider>
    );

    expect(screen.getByRole('note', { name: 'Discovery coverage disclosure' })).toHaveTextContent(
      /for relevance only; this does not represent visa eligibility, approval probability, or legal advice/i
    );
  });
});
