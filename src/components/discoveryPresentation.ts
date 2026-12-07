import type { DiscoveryEvidence } from '../domain/discoveryMatcherTypes';

export interface RouteEvidencePresentation {
  readonly whyShown: readonly string[];
  readonly confirmedFacts: readonly string[];
  readonly prerequisitesToClarify: readonly string[];
  readonly practicalNotes: readonly string[];
}

export function formatRouteEvidence(
  evidences: readonly DiscoveryEvidence[],
  routeId: string
): RouteEvidencePresentation {
  const whyShown: string[] = [];
  const confirmedFacts: string[] = [];
  const prerequisitesToClarify: string[] = [];
  const practicalNotes: string[] = [];

  for (const ev of evidences) {
    switch (ev.kind) {
      case 'direct_goal': {
        if (ev.code === 'goal:study_degree') {
          whyShown.push('你的主要目标是学习或提升学历');
        } else if (ev.code === 'goal:exchange_training') {
          whyShown.push('你的主要目标是交流、实习或培训');
        } else if (ev.code === 'goal:work_career') {
          whyShown.push('你的主要目标是在海外工作或发展职业');
        } else if (ev.code === 'goal:family_accompany') {
          whyShown.push('你的主要目标是陪伴家人或家庭安排');
        } else if (ev.code === 'goal:experience_living') {
          whyShown.push('你的主要目标是体验海外生活一段时间');
        } else if (ev.code === 'goal:long_term_residence') {
          whyShown.push('你的主要目标是为长期居留做规划');
        }
        break;
      }
      case 'secondary_goal': {
        if (routeId === 'us-j1-exchange-visitor' && ev.code === 'goal:study_degree') {
          whyShown.push('部分交流访问类别（如交换生或联合培养）与学业经历相关');
        } else {
          whyShown.push('与你当前的探索目标可能存在一定交叉或衍生关联');
        }
        break;
      }
      case 'confirmed_asset': {
        if (ev.code === 'prereq:school_offer') {
          confirmedFacts.push('你已表示目前已有学校录取或明确学校机会');
        } else if (ev.code === 'prereq:sponsor_invitation') {
          confirmedFacts.push('你已表示目前已有交流、培训或赞助机构邀请');
        } else if (ev.code === 'prereq:job_offer') {
          confirmedFacts.push('你已表示目前已有海外工作机会或雇主沟通基础');
        } else if (ev.code === 'asset:experience_foundation') {
          confirmedFacts.push('你已具备明确的学习或工作经历基础');
        } else if (ev.code === 'asset:family_support') {
          confirmedFacts.push('你具备海外家庭关系或家庭安排支持');
        }
        break;
      }
      case 'unconfirmed_prerequisite': {
        if (ev.code === 'unconfirmed_prereq:school_offer') {
          prerequisitesToClarify.push('学校录取或明确就读机会尚未在当前回答中体现');
        } else if (ev.code === 'unconfirmed_prereq:sponsor_invitation') {
          prerequisitesToClarify.push('官方或指定赞助机构的邀请凭证（如 DS-2019）尚未在当前回答中体现');
        } else if (ev.code === 'unconfirmed_prereq:job_offer') {
          prerequisitesToClarify.push('合规雇主的全职工作聘约尚未在当前回答中体现');
        }
        break;
      }
      case 'explicit_no_opportunity': {
        if (ev.code.includes('school_offer')) {
          prerequisitesToClarify.push('你目前表示尚未有具体的学校录取或确定机会');
        } else if (ev.code.includes('sponsor_invitation')) {
          prerequisitesToClarify.push('你目前表示尚未有具体的交流或赞助机构邀请');
        } else if (ev.code.includes('job_offer')) {
          prerequisitesToClarify.push('你目前表示尚未有具体的海外雇主工作聘约');
        } else {
          prerequisitesToClarify.push('你目前表示尚未有具体的机会或赞助基础');
        }
        break;
      }
      case 'compatible_planning': {
        if (ev.code === 'planning:long_term_residence') {
          if (routeId === 'us-eb3-other-workers') {
            whyShown.push('与你考虑长期海外生活或居留的规划相契合');
          } else {
            confirmedFacts.push('长远规划考虑与该路线的阶段性学习/交流不冲突');
          }
        }
        break;
      }
      case 'relevant_preference': {
        if (ev.code === 'preference:needs_work_rights') {
          practicalNotes.push('你关注合法工作权利，需要结合这条路线的具体规则进一步确认。');
        } else if (ev.code === 'preference:family_accompanied') {
          practicalNotes.push('你计划携带配偶或子女同行，需要进一步查看这条路线的家庭成员安排规则。');
        }
        break;
      }
      case 'constraint_note': {
        if (ev.code === 'constraint_preference:avoid_long_wait') {
          practicalNotes.push('你希望避免较长或不确定的等待，这与该路线需要关注的等待因素存在张力。');
        } else if (ev.code === 'constraint_preference:low_sponsor_dependency') {
          practicalNotes.push('你希望尽量减少对特定机构或雇主的依赖，而该路线全流程高度依赖合规担保主体');
        }
        break;
      }
    }
  }

  return {
    whyShown,
    confirmedFacts,
    prerequisitesToClarify,
    practicalNotes
  };
}
