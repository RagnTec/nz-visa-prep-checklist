import React, { useMemo } from 'react';
import { getRouteOverview } from '../domain/routeOverview';
import type { RouteNature } from '../domain/guideTypes';
import { useI18n } from '../i18n/LocaleContext';
import { formatJurisdictionLabel, formatRouteCategoryLabel } from '../i18n';

export interface RouteSnapshotViewProps {
  readonly routeId: string;
  readonly onBackToHub: () => void;
  readonly onStartPreparation?: (routeId: string) => void;
}

function formatRouteNature(nature: RouteNature, locale: 'zh-CN' | 'en'): string {
  switch (nature) {
    case 'nonimmigrant':
      return locale === 'en' ? 'Temporary / Nonimmigrant' : '临时非移民';
    case 'immigrant':
      return locale === 'en' ? 'Permanent / Immigrant' : '永久居留 / 移民';
    case 'dual_intent_or_special':
      return locale === 'en' ? 'Dual Intent / Special' : '双重意图 / 特殊类别';
    default:
      return nature;
  }
}

function formatEvidenceLevel(level: string, locale: 'zh-CN' | 'en'): string {
  switch (level) {
    case 'official_rule':
      return locale === 'en' ? 'Official Rule / Guidance' : '官方法规/指引';
    case 'official_process':
      return locale === 'en' ? 'Official Process Standard' : '官方程序标准';
    case 'verified_practice':
      return locale === 'en' ? 'Verified Practice' : '经核实验证惯例';
    default:
      return level;
  }
}

export const RouteSnapshotView: React.FC<RouteSnapshotViewProps> = ({
  routeId,
  onBackToHub,
  onStartPreparation
}) => {
  const { locale, t, isFallbackContent } = useI18n();
  const overview = useMemo(() => getRouteOverview(routeId, locale), [routeId, locale]);

  if (!overview) {
    return (
      <div className="snapshot-not-found" role="alert">
        <h2>{t('guideNotFoundTitle')}</h2>
        <p>{locale === 'en' ? `No visa route found for route ID "${routeId}".` : `未查询到 ID 为 ${routeId} 的签证路线数据。`}</p>
        <button type="button" className="secondary" onClick={onBackToHub}>
          {t('guideBackToHub')}
        </button>
      </div>
    );
  }

  const guide = overview.guide;
  const isPrepAvailable = overview.capabilities.preparationStatus === 'available';

  if (!guide) {
    return (
      <div className="route-snapshot-container" aria-label={locale === 'en' ? `${overview.title} Basic Overview` : `${overview.title} 基础概览`}>
        <header className="snapshot-header-nav">
          <button
            type="button"
            className="secondary btn-sm"
            onClick={onBackToHub}
            aria-label={t('guideBackToHub')}
          >
            {t('guideBackToHub')}
          </button>
        </header>

        <section className="snapshot-hero-clean">
          <div className="snapshot-meta-badges">
            <span className="badge-country">{formatJurisdictionLabel(overview.jurisdiction, locale)}</span>
            <span className="badge-nature">{formatRouteCategoryLabel(overview.routeCategory, locale)}</span>
            <span className="badge-maturity status-planned">
              {locale === 'en' ? 'Basic Overview · Full Guide Planned' : '基础概览 · 完整指南规划中'}
            </span>
            {isPrepAvailable ? (
              <span className="badge-maturity status-available">
                {t('guidePrepAvailable')}
              </span>
            ) : null}
          </div>

          <div className="snapshot-title-row">
            <div>
              <h1>{overview.title}</h1>
              {overview.officialName ? <p className="eyebrow" style={{ margin: '0.25rem 0 0' }}>{overview.officialName}</p> : null}
            </div>
            <div className="snapshot-prep-action">
              {isPrepAvailable ? (
                <button
                  type="button"
                  className="primary btn-start-prep"
                  onClick={() => onStartPreparation?.(overview.routeId)}
                >
                  {t('guideStartPrep')}
                </button>
              ) : (
                <span className="badge-planned-prep">{t('guidePrepPlanned')}</span>
              )}
            </div>
          </div>
        </section>

        <p className="locale-fallback-notice" role="note">
          {locale === 'en'
            ? 'This route currently provides a Basic Overview and full Preparation Checklist based on registered route metadata and official sources. A full editorial Visa Guide and Discovery matching profile are not yet published; eligibility thresholds, fees, and processing times are not inferred.'
            : '当前路线已提供基于已登记路线元数据与官方来源的「基础概览」及完整「材料准备清单」；完整签证指南与路线探索匹配规则尚在建设中，页面不推断或虚构资格门槛、费用或审理周期。'}
        </p>

        <div className="snapshot-sections-grid">
          <article className="snapshot-card">
            <h2>{locale === 'en' ? 'Route Overview & Scope' : '路线定位与适用范围'}</h2>
            <div className="snapshot-item">
              <span className="snapshot-label">{locale === 'en' ? 'Description:' : '路线说明：'}</span>
              <p>{overview.shortDescription}</p>
            </div>
            {overview.authorityName ? (
              <div className="snapshot-item">
                <span className="snapshot-label">{locale === 'en' ? 'Issuing Authority:' : '主管机构：'}</span>
                <p>{overview.authorityName}</p>
              </div>
            ) : null}
          </article>

          <article className="snapshot-card">
            <h2>{locale === 'en' ? 'Capability Availability' : '当前支持能力状态'}</h2>
            <ul className="snapshot-list">
              <li>
                {locale === 'en' ? 'Basic Route Overview: Available' : '基础路线概览：已支持'}
              </li>
              <li>
                {locale === 'en' ? 'Full Visa Guide: Planned' : '完整签证指南：规划中'}
              </li>
              <li>
                {overview.capabilities.discoveryStatus === 'supported'
                  ? (locale === 'en' ? 'Discovery Matching: Supported' : '路线探索匹配：已覆盖')
                  : (locale === 'en' ? 'Discovery Matching: Outside current coverage' : '路线探索匹配：暂未覆盖')}
              </li>
              <li>
                {isPrepAvailable
                  ? (locale === 'en' ? 'Preparation Questionnaire & Checklist: Available' : '材料准备问卷与清单：已支持')
                  : (locale === 'en' ? 'Preparation Questionnaire & Checklist: Planned' : '材料准备问卷与清单：规划中')}
              </li>
              <li>
                {overview.capabilities.officialFormStatus === 'available'
                  ? (locale === 'en' ? 'Official Form Preparation: Available' : '官方表格准备：已支持')
                  : (locale === 'en' ? 'Official Form Preparation: Not included in route pack' : '官方表格准备：当前路线未单独配置')}
              </li>
              <li>
                {overview.capabilities.generationAssistanceStatus === 'available'
                  ? (locale === 'en' ? 'Prompt / Local Model Assistance: Available' : '提示词 / 本地模型辅助：已支持')
                  : (locale === 'en' ? 'Prompt / Local Model Assistance: Not included in route pack' : '提示词 / 本地模型辅助：当前路线未单独配置')}
              </li>
            </ul>
          </article>
        </div>

        <section className="snapshot-sources-card" aria-label={locale === 'en' ? 'Official Sources' : '官方第一手信息来源'}>
          <details className="sources-disclosure" open>
            <summary className="sources-summary">
              <h2 className="sources-summary-title">{locale === 'en' ? 'Official Source References' : '官方政策来源参考'}</h2>
              <span className="sources-summary-hint">
                {locale === 'en' ? `(${overview.sources.length} official source(s))` : `（共 ${overview.sources.length} 条官方来源）`}
              </span>
            </summary>
            <div className="sources-disclosure-content">
              <div className="sources-table-wrapper">
                <table className="sources-table">
                  <thead>
                    <tr>
                      <th scope="col">{locale === 'en' ? 'Source' : '来源名称'}</th>
                      <th scope="col">{locale === 'en' ? 'Publisher' : '发布机构'}</th>
                      <th scope="col">{locale === 'en' ? 'Checked' : '核对日期'}</th>
                      <th scope="col">{locale === 'en' ? 'Link' : '链接'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.sources.map((src) => (
                      <tr key={src.id}>
                        <td className="source-title-cell">{src.title}</td>
                        <td>{src.publisher}</td>
                        <td>{src.checkedAt}</td>
                        <td>
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="source-link"
                          >
                            {locale === 'en' ? 'Official Link ↗' : '官方链接 ↗'}
                          </a>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </section>

        <div className="snapshot-bottom-bar">
          <button type="button" className="secondary" onClick={onBackToHub}>
            {t('guideBackToHub')}
          </button>
          {isPrepAvailable ? (
            <button
              type="button"
              className="primary"
              onClick={() => onStartPreparation?.(overview.routeId)}
            >
              {t('guideStartPrep')}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const snapshot = guide.snapshot;

  const whatItIs = snapshot?.oneLineExplanation ?? guide.quickOverview.whatItIs;
  const whyRelevant = snapshot?.commonRealWorldReasons?.[0] ?? snapshot?.primaryCurrentUsage ?? guide.quickOverview.typicalSituations[0];
  const keyPrerequisite = snapshot?.keyDependencies?.[0] ?? snapshot?.corePrerequisites?.[0] ?? '核实法定资质要求';
  const majorConstraint = snapshot?.earlyMajorConstraints?.[0] ?? snapshot?.majorConstraintsSummary ?? '核实主要时间或资格限制';

  return (
    <div className="route-snapshot-container" aria-label={`${guide.title} 30 秒速评`}>
      <header className="snapshot-header-nav">
        <button
          type="button"
          className="secondary btn-sm"
          onClick={onBackToHub}
          aria-label={t('guideBackToHub')}
        >
          {t('guideBackToHub')}
        </button>
      </header>

      {isFallbackContent ? (
        <p className="locale-fallback-notice" role="note">{t('guideFallbackNotice')}</p>
      ) : null}

      {/* Snapshot Hero */}
      <section className="snapshot-hero-clean">
        <div className="snapshot-meta-badges">
          <span className="badge-country">{formatJurisdictionLabel(guide.countryOrRegion, locale)}</span>
          <span className={`badge-nature nature-${guide.routeNature}`}>
            {formatRouteNature(guide.routeNature, locale)}
          </span>
          <span className={`badge-maturity status-${guide.maturity.guideStatus}`}>
            {t('guideStatusDraft')}
          </span>
        </div>

        <div className="snapshot-title-row">
          <h1>{guide.title}</h1>
          <div className="snapshot-prep-action">
            {isPrepAvailable ? (
              <button
                type="button"
                className="primary btn-start-prep"
                onClick={() => onStartPreparation?.(guide.routeId)}
              >
                {t('guideStartPrep')}
              </button>
            ) : (
              <span className="badge-planned-prep">{t('guidePrepPlanned')}</span>
            )}
          </div>
        </div>
      </section>

      {/* First-Screen Core Takeaways answering the 4 Key Questions */}
      <section className="snapshot-first-screen-takeaways" aria-label="30秒核心速评">
        <div className="takeaway-card takeaway-what">
          <span className="takeaway-badge">这是什么</span>
          <p className="takeaway-content">{whatItIs}</p>
        </div>

        <div className="takeaway-card takeaway-why">
          <span className="takeaway-badge">为什么可能和我有关</span>
          <p className="takeaway-content">{whyRelevant}</p>
        </div>

        <div className="takeaway-card takeaway-prereq">
          <span className="takeaway-badge">最关键前提</span>
          <p className="takeaway-content">{keyPrerequisite}</p>
        </div>

        <div className="takeaway-card takeaway-constraint">
          <span className="takeaway-badge">最大现实约束</span>
          <p className="takeaway-content">{majorConstraint}</p>
        </div>
      </section>

      {/* Progressive Disclosure Sections for Deeper Context */}
      {snapshot ? (
        <div className="snapshot-sections-grid">
          {/* Section 1: 核心定位与用途 */}
          <article className="snapshot-card">
            <h2>一、核心定位与用途</h2>
            <div className="snapshot-item">
              <span className="snapshot-label">当期主要用途：</span>
              <p>{snapshot.primaryCurrentUsage}</p>
            </div>
            {snapshot.longerTermPlanningContext ? (
              <div className="snapshot-item">
                <span className="snapshot-label">长期规划考量：</span>
                <p>{snapshot.longerTermPlanningContext}</p>
              </div>
            ) : null}
            <div className="snapshot-item">
              <span className="snapshot-label">常见考虑动因：</span>
              <ul className="snapshot-list">
                {snapshot.commonRealWorldReasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
          </article>

          {/* Section 2: 核心依赖与硬性门槛 */}
          <article className="snapshot-card">
            <h2>二、核心前置条件与关键依赖</h2>
            <div className="snapshot-item">
              <span className="snapshot-label">关键依赖（外部实体/机构）：</span>
              <ul className="snapshot-list">
                {snapshot.keyDependencies.map((dep, idx) => (
                  <li key={idx}><strong>{dep}</strong></li>
                ))}
              </ul>
            </div>
            <div className="snapshot-item">
              <span className="snapshot-label">核心前置条件：</span>
              <ul className="snapshot-list">
                {snapshot.corePrerequisites.map((pre, idx) => (
                  <li key={idx}>{pre}</li>
                ))}
              </ul>
            </div>
          </article>

          {/* Section 3: 适用人群与典型场景 */}
          <article className="snapshot-card">
            <h2>三、适用人群与典型场景</h2>
            <div className="snapshot-item">
              <span className="snapshot-label">典型探索人群：</span>
              <ul className="snapshot-list">
                {snapshot.typicalUserProfiles.map((prof, idx) => (
                  <li key={idx}>{prof}</li>
                ))}
              </ul>
            </div>
            <div className="snapshot-item">
              <span className="snapshot-label">典型申请或规划场景：</span>
              <ul className="snapshot-list">
                {snapshot.typicalScenarios.map((scen, idx) => (
                  <li key={idx}>{scen}</li>
                ))}
              </ul>
            </div>
          </article>

          {/* Section 4: 约束、家庭与背景考量 */}
          <article className="snapshot-card">
            <h2>四、现实约束、家庭与背景考量</h2>
            <div className="snapshot-item">
              <span className="snapshot-label">家庭与随行考量：</span>
              <p>{snapshot.familyConsiderations}</p>
            </div>
            <div className="snapshot-item">
              <span className="snapshot-label">重大早期约束：</span>
              <ul className="snapshot-list">
                {snapshot.earlyMajorConstraints.map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
            <div className="snapshot-item">
              <span className="snapshot-label">中国大陆申请人背景考量：</span>
              <p>{snapshot.chinaMainlandContextSummary}</p>
            </div>
          </article>

          {/* Section 5: 适用性评估与前期核实 */}
          <article className="snapshot-card full-width-card">
            <h2>五、适用性评估与前期核实</h2>
            <div className="snapshot-two-cols">
              <div className="eval-col eval-fit">
                <span className="eval-title">值得深入了解的情况：</span>
                <ul>
                  {snapshot.whenToExplore.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="eval-col eval-lower">
                <span className="eval-title">建议优先探索其他路线的情况：</span>
                <ul>
                  {snapshot.whenMayBeLowerPriority.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="facts-clarify-box">
              <span className="snapshot-label">起步前需重点核实的客观事实：</span>
              <ul className="snapshot-list">
                {snapshot.factsToClarify.map((fact, idx) => (
                  <li key={idx}>{fact}</li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      ) : null}

      {/* Official Sources Section - Appears Late with Progressive Details */}
      <section className="snapshot-sources-card" aria-label="官方第一手信息来源">
        <details className="sources-disclosure" open>
          <summary className="sources-summary">
            <h2 className="sources-summary-title">官方第一手政策来源与核实记录</h2>
            <span className="sources-summary-hint">（已核验 {guide.sources.length} 条官方依据）</span>
          </summary>
          <div className="sources-disclosure-content">
            <p className="sources-lead">
              所有速评要点均直接基于以下官方第一手发布信息整理，并附有核对日期：
            </p>
            <div className="sources-table-wrapper">
              <table className="sources-table">
                <thead>
                  <tr>
                    <th scope="col">来源名称</th>
                    <th scope="col">发布机构</th>
                    <th scope="col">依据级别</th>
                    <th scope="col">核验日期</th>
                    <th scope="col">链接</th>
                  </tr>
                </thead>
                <tbody>
                  {guide.sources.map((src) => (
                    <tr key={src.id}>
                      <td className="source-title-cell">{src.title}</td>
                      <td>{src.authority}</td>
                      <td>
                        <span className="source-level-tag">{formatEvidenceLevel(src.evidenceLevel, locale)}</span>
                      </td>
                      <td>{src.lastVerified}</td>
                      <td>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="source-link"
                        >
                          官方链接 ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      </section>

      {/* Bottom Sticky / Call to Action */}
      <div className="snapshot-bottom-bar">
        <button type="button" className="secondary" onClick={onBackToHub}>
          ‹ 返回路线中心
        </button>
        {isPrepAvailable ? (
          <button
            type="button"
            className="primary"
            onClick={() => onStartPreparation?.(guide.routeId)}
          >
            开始准备申请 ›
          </button>
        ) : (
          <span className="bottom-planned-note">材料清单功能规划中，当前路线仅支持 30 秒速评</span>
        )}
      </div>
    </div>
  );
};
