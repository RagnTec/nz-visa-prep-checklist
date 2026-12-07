import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  groupRouteOptionsByJurisdiction,
  SUPPORTED_ROUTE_OPTIONS,
  type RouteOption
} from '../src/content/registry';
import {
  formatJurisdictionLabel,
  formatRouteCategoryLabel,
  formatRouteCategorySectionLabel,
  formatRouteDisplayName
} from '../src/i18n';
import { PersonApplicationRouteView } from '../src/components/PersonApplicationRouteView';
import { RouteSelectionGroups } from '../src/components/RouteSelectionGroups';
import type { Person } from '../src/domain/workspace';

describe('UX-03 — Progressive Route Disclosure and Grouping Presentation', () => {
  const samplePerson: Person = {
    personId: 'person-test-tester',
    displayName: 'Test Applicant'
  };

  it('1 & 7: preserves all currently registered routes without losing any route through grouping', () => {
    const groups = groupRouteOptionsByJurisdiction(SUPPORTED_ROUTE_OPTIONS);
    const totalGroupedRoutes = groups.reduce((acc, g) => acc + g.options.length, 0);
    const totalCategoryRoutes = groups.reduce(
      (acc, g) => acc + g.categories.reduce((cAcc, c) => cAcc + c.options.length, 0),
      0
    );

    expect(SUPPORTED_ROUTE_OPTIONS).toHaveLength(21);
    expect(totalGroupedRoutes).toBe(21);
    expect(totalCategoryRoutes).toBe(21);

    const allGroupedRouteIds = groups.flatMap((g) => g.options.map((o) => o.routeId));
    const allCategoryRouteIds = groups.flatMap((g) => g.categories.flatMap((c) => c.options.map((o) => o.routeId)));
    for (const option of SUPPORTED_ROUTE_OPTIONS) {
      expect(allGroupedRouteIds).toContain(option.routeId);
      expect(allCategoryRouteIds).toContain(option.routeId);
    }
  });

  it('2: groups routes under correct jurisdiction and category hierarchy, omitting empty categories', () => {
    const groups = groupRouteOptionsByJurisdiction(SUPPORTED_ROUTE_OPTIONS);

    expect(groups.map((g) => g.jurisdiction)).toEqual(['nz', 'ca', 'au', 'us', 'uk', 'jp', 'fr', 'ie']);
    expect(groups.map((g) => g.jurisdictionLabel)).toEqual([
      '新西兰',
      '加拿大',
      '澳大利亚',
      '美国',
      '英国',
      '日本',
      '法国',
      '爱尔兰'
    ]);

    const nzGroup = groups.find((g) => g.jurisdiction === 'nz')!;
    const caGroup = groups.find((g) => g.jurisdiction === 'ca')!;
    const auGroup = groups.find((g) => g.jurisdiction === 'au')!;
    const usGroup = groups.find((g) => g.jurisdiction === 'us')!;
    const ukGroup = groups.find((g) => g.jurisdiction === 'uk')!;
    const jpGroup = groups.find((g) => g.jurisdiction === 'jp')!;
    const frGroup = groups.find((g) => g.jurisdiction === 'fr')!;
    const ieGroup = groups.find((g) => g.jurisdiction === 'ie')!;

    // Category grouping under NZ
    expect(nzGroup.categories.map((c) => c.routeCategory)).toEqual(['study', 'visit', 'work']);
    expect(nzGroup.categories.map((c) => c.categoryLabel)).toEqual(['学习', '旅游 / 访问', '工作']);
    expect(nzGroup.categories.find((c) => c.routeCategory === 'study')!.options.map((o) => o.routeId)).toEqual([
      'nz-student-fee-paying',
      'nz-dependent-child-student'
    ]);
    expect(nzGroup.categories.find((c) => c.routeCategory === 'visit')!.options.map((o) => o.routeId)).toEqual([
      'nz-visitor'
    ]);
    expect(nzGroup.categories.find((c) => c.routeCategory === 'work')!.options.map((o) => o.routeId)).toEqual([
      'nz-aewv',
      'nz-china-working-holiday',
      'nz-post-study-work',
      'nz-partner-of-student-work'
    ]);

    // Category grouping under CA
    expect(caGroup.categories.map((c) => c.routeCategory)).toEqual(['study', 'visit', 'work']);
    expect(caGroup.categories.map((c) => c.categoryLabel)).toEqual(['学习', '旅游 / 访问', '工作']);
    expect(caGroup.categories.find((c) => c.routeCategory === 'study')!.options.map((o) => o.routeId)).toEqual([
      'ca-study-permit'
    ]);
    expect(caGroup.categories.find((c) => c.routeCategory === 'visit')!.options.map((o) => o.routeId)).toEqual([
      'ca-visitor'
    ]);
    expect(caGroup.categories.find((c) => c.routeCategory === 'work')!.options.map((o) => o.routeId)).toEqual([
      'ca-employer-specific-work-permit',
      'ca-post-graduation-work-permit'
    ]);

    // AU has study and visit categories; empty work category is omitted
    expect(auGroup.categories.map((c) => c.routeCategory)).toEqual(['study', 'visit']);
    expect(auGroup.categories.map((c) => c.categoryLabel)).toEqual(['学习', '旅游 / 访问']);
    expect(auGroup.categories.find((c) => c.routeCategory === 'study')!.options.map((o) => o.routeId)).toEqual([
      'au-student-500'
    ]);
    expect(auGroup.categories.find((c) => c.routeCategory === 'visit')!.options.map((o) => o.routeId)).toEqual([
      'au-visitor'
    ]);

    // US has study and visit categories; empty work category is omitted
    expect(usGroup.categories.map((c) => c.routeCategory)).toEqual(['study', 'visit']);
    expect(usGroup.categories.map((c) => c.categoryLabel)).toEqual(['学习', '旅游 / 访问']);
    expect(usGroup.categories.find((c) => c.routeCategory === 'study')!.options.map((o) => o.routeId)).toEqual([
      'us-f1-student'
    ]);
    expect(usGroup.categories.find((c) => c.routeCategory === 'visit')!.options.map((o) => o.routeId)).toEqual([
      'us-b-visitor'
    ]);

    // UK has study and visit categories; empty work category is omitted
    expect(ukGroup.categories.map((c) => c.routeCategory)).toEqual(['study', 'visit']);
    expect(ukGroup.categories.find((c) => c.routeCategory === 'study')!.options.map((o) => o.routeId)).toEqual([
      'uk-student'
    ]);
    expect(ukGroup.categories.find((c) => c.routeCategory === 'visit')!.options.map((o) => o.routeId)).toEqual([
      'uk-standard-visitor'
    ]);

    // JP and FR only have visit category; empty study and work categories are omitted
    expect(jpGroup.categories.map((c) => c.routeCategory)).toEqual(['visit']);
    expect(jpGroup.categories[0].options.map((o) => o.routeId)).toEqual(['jp-short-term-tourism']);
    expect(frGroup.categories.map((c) => c.routeCategory)).toEqual(['visit']);
    expect(frGroup.categories[0].options.map((o) => o.routeId)).toEqual(['fr-schengen-short-stay']);

    // IE has study and visit categories; empty work category is omitted
    expect(ieGroup.categories.map((c) => c.routeCategory)).toEqual(['study', 'visit']);
    expect(ieGroup.categories.find((c) => c.routeCategory === 'study')!.options.map((o) => o.routeId)).toEqual([
      'ie-long-stay-study'
    ]);
    expect(ieGroup.categories.find((c) => c.routeCategory === 'visit')!.options.map((o) => o.routeId)).toEqual([
      'ie-short-stay-tourist'
    ]);
  });

  it('3: default state keeps all jurisdictions collapsed, category controls hidden, and route cards hidden', () => {
    render(
      <PersonApplicationRouteView
        person={samplePerson}
        onSelectRoute={vi.fn()}
        onBack={vi.fn()}
      />
    );

    // Jurisdiction disclosure buttons are visible and collapsed
    const nzBtn = screen.getByRole('button', { name: /新西兰/ });
    const caBtn = screen.getByRole('button', { name: /加拿大/ });
    const auBtn = screen.getByRole('button', { name: /澳大利亚/ });
    const usBtn = screen.getByRole('button', { name: /美国/ });
    const ukBtn = screen.getByRole('button', { name: /英国/ });
    const jpBtn = screen.getByRole('button', { name: /日本/ });
    const frBtn = screen.getByRole('button', { name: /法国/ });
    const ieBtn = screen.getByRole('button', { name: /爱尔兰/ });

    expect(nzBtn).toHaveAttribute('aria-expanded', 'false');
    expect(caBtn).toHaveAttribute('aria-expanded', 'false');
    expect(auBtn).toHaveAttribute('aria-expanded', 'false');
    expect(usBtn).toHaveAttribute('aria-expanded', 'false');
    expect(ukBtn).toHaveAttribute('aria-expanded', 'false');
    expect(jpBtn).toHaveAttribute('aria-expanded', 'false');
    expect(frBtn).toHaveAttribute('aria-expanded', 'false');
    expect(ieBtn).toHaveAttribute('aria-expanded', 'false');

    // Route counts are NOT displayed on disclosure triggers
    expect(screen.queryByText(/条路线/)).not.toBeInTheDocument();

    // Route categories are NOT rendered
    expect(screen.queryByRole('button', { name: /工作/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /学习/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /旅游 \/ 访问/ })).not.toBeInTheDocument();

    // Route cards are NOT rendered
    expect(screen.queryByText('自费学生签证')).not.toBeInTheDocument();
    expect(screen.queryByText('认可雇主工作签证')).not.toBeInTheDocument();
    expect(screen.queryByText('Fee Paying Student Visa')).not.toBeInTheDocument();
  });

  it('4: opening New Zealand displays NZ categories only, leaving Canada and Australia collapsed and route cards hidden', () => {
    render(
      <PersonApplicationRouteView
        person={samplePerson}
        onSelectRoute={vi.fn()}
        onBack={vi.fn()}
      />
    );

    const nzBtn = screen.getByRole('button', { name: /新西兰/ });
    fireEvent.click(nzBtn);

    expect(nzBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /加拿大/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /澳大利亚/ })).toHaveAttribute('aria-expanded', 'false');

    // NZ categories are now visible in collapsed state without route counts
    const studyCatBtn = screen.getByRole('button', { name: /学习/ });
    const visitCatBtn = screen.getByRole('button', { name: /旅游 \/ 访问/ });
    const workCatBtn = screen.getByRole('button', { name: /工作/ });

    expect(studyCatBtn).toBeInTheDocument();
    expect(visitCatBtn).toBeInTheDocument();
    expect(workCatBtn).toBeInTheDocument();

    expect(studyCatBtn).toHaveAttribute('aria-expanded', 'false');
    expect(visitCatBtn).toHaveAttribute('aria-expanded', 'false');
    expect(workCatBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/条路线/)).not.toBeInTheDocument();

    // Route cards are still NOT visible until a category is expanded
    expect(screen.queryByText('自费学生签证')).not.toBeInTheDocument();
    expect(screen.queryByText('认可雇主工作签证')).not.toBeInTheDocument();
  });

  it('5: category expansion displays routes, category exclusivity collapses sibling category, and category collapses on second click', () => {
    render(
      <PersonApplicationRouteView
        person={samplePerson}
        onSelectRoute={vi.fn()}
        onBack={vi.fn()}
      />
    );

    // Open NZ
    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));

    // Open NZ Work category
    const workCatBtn = screen.getByRole('button', { name: /工作/ });
    fireEvent.click(workCatBtn);
    expect(workCatBtn).toHaveAttribute('aria-expanded', 'true');

    // NZ Work routes are now visible
    expect(screen.getByText('认可雇主工作签证')).toBeInTheDocument();
    expect(screen.getByText('中国打工度假签证')).toBeInTheDocument();
    expect(screen.getByText('毕业后工作签证')).toBeInTheDocument();
    expect(screen.getByText('Accredited Employer Work Visa')).toBeInTheDocument();
    expect(screen.getByText('China Working Holiday Visa')).toBeInTheDocument();
    expect(screen.getByText('Post-Study Work Visa')).toBeInTheDocument();

    // Category exclusivity: open Study category collapses Work
    const studyCatBtn = screen.getByRole('button', { name: /学习/ });
    fireEvent.click(studyCatBtn);

    expect(studyCatBtn).toHaveAttribute('aria-expanded', 'true');
    expect(workCatBtn).toHaveAttribute('aria-expanded', 'false');

    // Work routes disappear, Study route appears
    expect(screen.queryByText('认可雇主工作签证')).not.toBeInTheDocument();
    expect(screen.queryByText('中国打工度假签证')).not.toBeInTheDocument();
    expect(screen.queryByText('毕业后工作签证')).not.toBeInTheDocument();
    expect(screen.getByText('自费学生签证')).toBeInTheDocument();
    expect(screen.getByText('Fee Paying Student Visa')).toBeInTheDocument();

    // Category collapse: click Study category again hides its routes
    fireEvent.click(studyCatBtn);
    expect(studyCatBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('自费学生签证')).not.toBeInTheDocument();
  });

  it('6: jurisdiction exclusivity collapses previously open country and resets category state; collapsing jurisdiction hides all children', () => {
    render(
      <PersonApplicationRouteView
        person={samplePerson}
        onSelectRoute={vi.fn()}
        onBack={vi.fn()}
      />
    );

    // Open NZ -> Open Work
    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /工作/ }));
    expect(screen.getByText('认可雇主工作签证')).toBeInTheDocument();

    // Jurisdiction exclusivity: click Canada collapses NZ and its open category
    const caBtn = screen.getByRole('button', { name: /加拿大/ });
    fireEvent.click(caBtn);

    expect(caBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /新西兰/ })).toHaveAttribute('aria-expanded', 'false');

    // NZ routes and categories are gone
    expect(screen.queryByText('认可雇主工作签证')).not.toBeInTheDocument();
    expect(screen.queryByText('Accredited Employer Work Visa')).not.toBeInTheDocument();

    // Canada categories are shown in collapsed state (reset)
    const caCategories = screen.getAllByRole('button', { name: /学习|旅游 \/ 访问|工作/ });
    expect(caCategories).toHaveLength(3);
    caCategories.forEach((catBtn) => {
      expect(catBtn).toHaveAttribute('aria-expanded', 'false');
    });
    expect(screen.queryByText('学习许可')).not.toBeInTheDocument();

    // Collapsing Canada hides categories as well
    fireEvent.click(caBtn);
    expect(caBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /学习/ })).not.toBeInTheDocument();
  });

  it('7: single-route category still requires explicit expansion and empty categories remain absent', () => {
    const singleCategoryFixture = SUPPORTED_ROUTE_OPTIONS.filter((o) => o.routeId === 'au-visitor');
    render(
      <PersonApplicationRouteView
        person={samplePerson}
        onSelectRoute={vi.fn()}
        onBack={vi.fn()}
        routeOptions={singleCategoryFixture}
      />
    );

    // Open Australia (controlled single-category fixture)
    const auBtn = screen.getByRole('button', { name: /澳大利亚/ });
    fireEvent.click(auBtn);

    // Empty categories (study, work) are absent; only visit category exists
    expect(screen.queryByRole('button', { name: /学习/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /工作/ })).not.toBeInTheDocument();

    const auVisitBtn = screen.getByRole('button', { name: /旅游 \/ 访问/ });
    expect(auVisitBtn).toBeInTheDocument();
    expect(auVisitBtn).toHaveAttribute('aria-expanded', 'false');

    // Route card is NOT auto-selected or visible before explicit expansion
    expect(screen.queryByText('访客签证（600类）')).not.toBeInTheDocument();

    // Explicitly expand Australia visit category
    fireEvent.click(auVisitBtn);
    expect(auVisitBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('访客签证（600类）')).toBeInTheDocument();
    expect(screen.getByText('Visitor visa (subclass 600)')).toBeInTheDocument();
  });

  it('8: route selection dispatches routeId callback with correct hierarchical accessible names', () => {
    const onSelect = vi.fn();
    render(
      <PersonApplicationRouteView
        person={samplePerson}
        onSelectRoute={onSelect}
        onBack={vi.fn()}
      />
    );

    // Open Canada -> Open Work -> Select Employer-Specific Work Permit
    fireEvent.click(screen.getByRole('button', { name: /加拿大/ }));
    fireEvent.click(screen.getByRole('button', { name: /工作/ }));

    const caWorkBtn = screen.getByRole('button', {
      name: '加拿大 · 工作 · 雇主特定工作许可 · Employer-specific work permit'
    });
    fireEvent.click(caWorkBtn);
    expect(onSelect).toHaveBeenCalledWith('ca-employer-specific-work-permit');

    // Open NZ -> Open Work -> Select AEWV
    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /工作/ }));

    const nzAewvBtn = screen.getByRole('button', {
      name: '新西兰 · 工作 · 认可雇主工作签证 · Accredited Employer Work Visa'
    });
    fireEvent.click(nzAewvBtn);
    expect(onSelect).toHaveBeenCalledWith('nz-aewv');

    // Select China Working Holiday
    const nzCwhBtn = screen.getByRole('button', {
      name: '新西兰 · 工作 · 中国打工度假签证 · China Working Holiday Visa'
    });
    fireEvent.click(nzCwhBtn);
    expect(onSelect).toHaveBeenCalledWith('nz-china-working-holiday');

    // Select Post-Study Work
    const nzPswBtn = screen.getByRole('button', {
      name: '新西兰 · 工作 · 毕业后工作签证 · Post-Study Work Visa'
    });
    fireEvent.click(nzPswBtn);
    expect(onSelect).toHaveBeenCalledWith('nz-post-study-work');
  });

  it('9: safely supports same category appearing multiple times within a jurisdiction with progressive disclosure', () => {
    const syntheticOptions: RouteOption[] = [
      {
        routeId: 'nz-aewv',
        label: '新西兰 · 工作签证',
        displayName: '认可雇主工作签证',
        eyebrow: 'Accredited Employer Work Visa',
        description: 'AEWV 工作签证',
        jurisdiction: 'nz',
        routeCategory: 'work'
      },
      {
        routeId: 'nz-whv',
        label: '新西兰 · 工作签证',
        displayName: '打工度假签证',
        eyebrow: 'Working Holiday Visa',
        description: '打工度假签证',
        jurisdiction: 'nz',
        routeCategory: 'work'
      },
      {
        routeId: 'nz-pswv',
        label: '新西兰 · 工作签证',
        displayName: '毕业生工作签证',
        eyebrow: 'Post Study Work Visa',
        description: '毕业生工作签证',
        jurisdiction: 'nz',
        routeCategory: 'work'
      }
    ];

    const groups = groupRouteOptionsByJurisdiction(syntheticOptions);
    expect(groups).toHaveLength(1);
    expect(groups[0].jurisdiction).toBe('nz');
    expect(groups[0].options).toHaveLength(3);
    expect(groups[0].categories).toHaveLength(1);
    expect(groups[0].categories[0].routeCategory).toBe('work');
    expect(groups[0].categories[0].categoryLabel).toBe('工作');
    expect(groups[0].categories[0].options).toHaveLength(3);

    const onSelect = vi.fn();
    render(
      <PersonApplicationRouteView
        person={samplePerson}
        onSelectRoute={onSelect}
        onBack={vi.fn()}
        routeOptions={syntheticOptions}
      />
    );

    // Initial collapsed state
    expect(screen.queryByText('Accredited Employer Work Visa')).not.toBeInTheDocument();

    // Expand NZ -> Expand Work
    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /工作/ }));

    expect(screen.getByText('Accredited Employer Work Visa')).toBeInTheDocument();
    expect(screen.getByText('Working Holiday Visa')).toBeInTheDocument();
    expect(screen.getByText('Post Study Work Visa')).toBeInTheDocument();

    const whvBtn = screen.getByRole('button', { name: /Working Holiday Visa/ });
    fireEvent.click(whvBtn);
    expect(onSelect).toHaveBeenCalledWith('nz-whv');
  });

  it('10: standalone RouteSelectionGroups component renders progressive disclosure cleanly', () => {
    const onSelect = vi.fn();
    const groupedRouteOptions = groupRouteOptionsByJurisdiction(SUPPORTED_ROUTE_OPTIONS);
    render(
      <RouteSelectionGroups
        groups={groupedRouteOptions}
        onSelectRoute={onSelect}
      />
    );

    // All jurisdictions collapsed
    const triggers = screen.getAllByRole('button');
    expect(triggers).toHaveLength(8);
    triggers.forEach((trigger) => {
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    // Expand NZ -> Expand Study -> Select Fee Paying Student
    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /学习/ }));

    const studentBtn = screen.getByRole('button', {
      name: '新西兰 · 学习 · 自费学生签证 · Fee Paying Student Visa'
    });
    fireEvent.click(studentBtn);
    expect(onSelect).toHaveBeenCalledWith('nz-student-fee-paying');
  });

  it('11: maintains deterministic category ordering and preserves input order within category', () => {
    const groups = groupRouteOptionsByJurisdiction(SUPPORTED_ROUTE_OPTIONS);
    const nzGroup = groups.find((g) => g.jurisdiction === 'nz')!;

    expect(nzGroup.categories.map((c) => c.routeCategory)).toEqual([
      'study',
      'visit',
      'work'
    ]);
    expect(nzGroup.options.map((o) => o.routeCategory)).toEqual([
      'study',
      'study',
      'visit',
      'work',
      'work',
      'work',
      'work'
    ]);
    expect(nzGroup.options.map((o) => o.routeId)).toEqual([
      'nz-student-fee-paying',
      'nz-dependent-child-student',
      'nz-visitor',
      'nz-aewv',
      'nz-china-working-holiday',
      'nz-post-study-work',
      'nz-partner-of-student-work'
    ]);

    // Also verify sorting when category order in input is scrambled while preserving within-category input order
    const scrambledInput: RouteOption[] = [
      SUPPORTED_ROUTE_OPTIONS.find((o) => o.routeId === 'nz-post-study-work')!,
      SUPPORTED_ROUTE_OPTIONS.find((o) => o.routeId === 'nz-aewv')!,
      SUPPORTED_ROUTE_OPTIONS.find((o) => o.routeId === 'nz-china-working-holiday')!,
      SUPPORTED_ROUTE_OPTIONS.find((o) => o.routeId === 'nz-visitor')!,
      SUPPORTED_ROUTE_OPTIONS.find((o) => o.routeId === 'nz-student-fee-paying')!
    ];
    const scrambledGroups = groupRouteOptionsByJurisdiction(scrambledInput);
    expect(scrambledGroups[0].categories.map((c) => c.routeCategory)).toEqual([
      'study',
      'visit',
      'work'
    ]);
    expect(scrambledGroups[0].options.map((o) => o.routeId)).toEqual([
      'nz-student-fee-paying',
      'nz-visitor',
      'nz-post-study-work',
      'nz-aewv',
      'nz-china-working-holiday'
    ]);
    expect(scrambledGroups[0].categories.find((c) => c.routeCategory === 'work')!.options.map((o) => o.routeId)).toEqual([
      'nz-post-study-work',
      'nz-aewv',
      'nz-china-working-holiday'
    ]);
  });

  it('i18n helpers format route category, section, display name, and jurisdiction labels correctly', () => {
    expect(formatRouteCategoryLabel('study')).toBe('学生签证');
    expect(formatRouteCategoryLabel('visit')).toBe('旅游/访问签证');
    expect(formatRouteCategoryLabel('work')).toBe('工作签证');

    expect(formatRouteCategorySectionLabel('study')).toBe('学习');
    expect(formatRouteCategorySectionLabel('visit')).toBe('旅游 / 访问');
    expect(formatRouteCategorySectionLabel('work')).toBe('工作');

    expect(formatRouteDisplayName('nz-student-fee-paying')).toBe('自费学生签证');
    expect(formatRouteDisplayName('nz-aewv')).toBe('认可雇主工作签证');
    expect(formatRouteDisplayName('nz-china-working-holiday')).toBe('中国打工度假签证');
    expect(formatRouteDisplayName('nz-post-study-work')).toBe('毕业后工作签证');
    expect(formatRouteDisplayName('ca-employer-specific-work-permit')).toBe('雇主特定工作许可');
    expect(formatRouteDisplayName('us-f1-student')).toBe('F-1 学生签证');

    expect(formatJurisdictionLabel('nz')).toBe('新西兰');
    expect(formatJurisdictionLabel('ca')).toBe('加拿大');
    expect(formatJurisdictionLabel('au')).toBe('澳大利亚');
    expect(formatJurisdictionLabel('us')).toBe('美国');
  });
});
