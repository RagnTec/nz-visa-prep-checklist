import type { VisaGuide } from '../../../domain/guideTypes';

export const US_EB3_OTHER_WORKERS_ROUTE_ID = 'us-eb3-other-workers';

export const usEb3OtherWorkersGuide: VisaGuide = {
  routeId: US_EB3_OTHER_WORKERS_ROUTE_ID,
  title: '美国 EB-3 Other Workers (EW3) 指南',
  shortTitle: 'EB-3 Other Workers (EW3)',
  countryOrRegion: 'us',
  purposeTags: ['职业移民', '劳工许可', '永久居留', '非技术劳工'],
  routeNature: 'immigrant',
  maturity: {
    guideStatus: 'draft',
    preparationStatus: 'planned'
  },
  quickOverview: {
    whatItIs: '美国职业移民第三优先非技术劳工类别（Other Workers / EW3），适用于从事要求少于两年培训或经验的非技术、全职、非临时性工作的申请人。',
    typicalSituations: [
      '已获得经美国劳工部（DOL）劳工证批准且愿意长期全职担保的美国合格雇主工作聘约',
      '拟通过劳工证（PERM）、I-140 移民申请并结合排期最终申请永久居留（绿卡）的个人'
    ],
    keyPrerequisites: [
      '具备合格美国雇主发出的真实、全职、永久性非技术工作聘书',
      '雇主完成当地劳工市场测试并获得美国劳工部（DOL）批准的 ETA 9089 永久劳工证（PERM）',
      '雇主向美国移民局（USCIS）递交 Form I-140 并获批，证明其具备支付薪酬的能力（Ability to Pay）',
      '申请人符合该职位的基本身体、品行及安全背景要求'
    ],
    importantConstraints: [
      '中国大陆出生（China-mainland born）申请人受制于美国国务院签证排期公告（Visa Bulletin）的年度配额与长期排期',
      '整个流程高度依赖担保雇主的持续存续与担保意愿，雇主破产或撤销担保可能导致申请受阻',
      '境内调整身份（I-485）需在排期到达且维持合法在美身份前提下进行，境外领事处理则需在排期到达后经 NVC 进入面签程序'
    ]
  },
  sections: [
    {
      id: 'statutory-three-stage-process',
      title: '职业移民法定三阶段流程',
      summary: '从劳工部劳工证、移民局资格申请到最终移民签证或身份调整的标准阶段。',
      blocks: [
        {
          type: 'paragraph',
          text: 'EB-3 Other Workers 依法包括三个主要法定程序：第一阶段由雇主向美国劳工部（DOL）申请确定现行工资标准并完成招募测试，递交 PERM 劳工证；第二阶段获批后由雇主向 USCIS 递交 I-140 移民申请；第三阶段在排期有名额时递交 I-485 或在境外通过美国驻外领事馆申请移民签证。',
          sourceRefs: ['uscis-eb3-permanent-workers', 'dol-perm-statutory']
        },
        {
          type: 'callout',
          calloutType: 'constraint',
          title: '雇主担保实质性约束',
          text: '申请人在前两阶段不能以个人名义自行递交，全流程核心依赖雇主的主体资格与真实用工需求。',
          sourceRefs: ['uscis-eb3-permanent-workers']
        }
      ],
      sourceRefs: ['uscis-eb3-permanent-workers']
    },
    {
      id: 'priority-date-and-visa-bulletin',
      title: '优先日（Priority Date）与签证排期',
      summary: '中国大陆出生人员在 Other Workers 类别下的配额限制与排期推进机制。',
      blocks: [
        {
          type: 'paragraph',
          text: '优先日通常以 DOL 正式接收 PERM 申请的日期为准。美国国务院每月发布《签证排期公告》（Visa Bulletin）。中国大陆出生申请人因年度国别配额上限，EW3 类别通常需要经历数年的排期等待期。',
          sourceRefs: ['us-dos-visa-bulletin']
        }
      ],
      sourceRefs: ['us-dos-visa-bulletin']
    }
  ],
  chinaContext: [
    {
      id: 'china-birthplace-bulletin-chargeability',
      title: '中国大陆出生国别配额归属（Chargeability）',
      summary: '依据出生地（而不是国籍或护照）划分排期队列的美国移民法客观规则。',
      applicability: '中国大陆出生的申请人（除符合跨国配偶交叉归属 cross-chargeability 情形外）',
      blocks: [
        {
          type: 'paragraph',
          text: '美国移民法采用出生国别配额制度。即便申请人持有第三国国籍或居留权，排期仍按中国大陆出生地归属。跨国婚姻配偶之间如一方出生在无排期或排期较短地区，可依据 INA 202(b) 适用交叉配额归属规则。',
          sourceRefs: ['us-dos-visa-bulletin']
        }
      ],
      sourceRefs: ['us-dos-visa-bulletin']
    }
  ],
  regionalOverlays: [
    {
      id: 'china-civil-notarial-documents',
      title: '中国大陆公证处涉外民事公证书要求',
      basis: 'document_origin',
      region: 'China Mainland',
      conditionSummary: '出生、婚姻及无犯罪记录等基础民事证明出具地为中国大陆',
      effectSummary: 'NVC 及广州总领事馆移民签证面签要求提供由中国大陆具有涉外资格公证处出具的标准白皮涉外公证书（含英文译本）。',
      sourceRefs: ['us-dos-reciprocity-china']
    }
  ],
  sources: [
    {
      id: 'uscis-eb3-permanent-workers',
      title: 'Employment-Based Immigration: Third Preference EB-3',
      authority: 'U.S. Citizenship and Immigration Services',
      jurisdiction: 'us',
      sourceType: 'official_statute_and_policy',
      url: 'https://www.uscis.gov/working-in-the-united-states/permanent-workers/employment-based-immigration-third-preference-eb-3',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    },
    {
      id: 'dol-perm-statutory',
      title: 'Permanent Labor Certification (PERM)',
      authority: 'U.S. Department of Labor - Employment and Training Administration',
      jurisdiction: 'us',
      sourceType: 'official_regulation',
      url: 'https://www.dol.gov/agencies/eta/foreign-labor/programs/permanent',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    },
    {
      id: 'us-dos-visa-bulletin',
      title: 'The Visa Bulletin',
      authority: 'U.S. Department of State - Bureau of Consular Affairs',
      jurisdiction: 'us',
      sourceType: 'official_bulletin',
      url: 'https://travel.state.gov/content/travel/en/legal/visa-law0/visa-bulletin.html',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_process'
    },
    {
      id: 'us-dos-reciprocity-china',
      title: 'U.S. Visa: Reciprocity and Civil Documents by Country - China',
      authority: 'U.S. Department of State',
      jurisdiction: 'us',
      sourceType: 'official_reciprocity_schedule',
      url: 'https://travel.state.gov/content/travel/en/us-visas/Visa-Reciprocity-and-Civil-Documents-by-Country/China.html',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    }
  ],
  compareFacets: {
    purpose: '通过雇主担保全职非技术工作聘约获得美国永久居民身份（绿卡）',
    temporaryOrImmigrant: 'immigrant',
    sponsorDependency: '完全依赖：必须由合格美国雇主发起并担保 PERM 及 I-140 全程',
    employerDependency: '强绑定：获得绿卡后需如约履行承诺前往担保雇主处从事指定非技术工作',
    workRightsSummary: '在移民签证获批入境前或在美调整身份获发 EAD 工卡前，该申请本身不赋予在美即时工作许可',
    familySummary: '配偶及 21 岁以下未婚子女作为衍生受益人（Derivatives）可一同获得同类别移民签证或绿卡',
    quotaOrBulletinDependency: '强依赖排期：中国大陆出生人员受 Other Workers 年度配额限制，需按优先日等待签证公告排期',
    statusTransitionSummary: '最终目标为无条件永久居留身份（Lawful Permanent Resident / 绿卡）',
    chinaRegionalSensitivity: '中国大陆出生人员面临长期排期；民事材料需符合中国涉外公证处与美国互惠表标准'
  },
  snapshot: {
    oneLineExplanation: '由美国合格雇主为从事要求两年以下培训或经验的长期全职工作提供担保，从而依法申请职业移民永久居留身份。',
    commonRealWorldReasons: [
      '拟赴美从事符合资格的长期全职工作，并由雇主担保获得合法永久居留身份',
      '所从事或拟从事的岗位要求少于两年的培训或经验，属于非技术类别的法定职业移民范畴',
      '家庭具备长远规划意愿，能够理性适应较长的排期等待周期'
    ],
    primaryPurposes: [
      '获得美国合法永久居留权（绿卡）',
      '赴美从事雇主担保的符合类别要求的全职工作'
    ],
    typicalUserProfiles: [
      '获得符合资质的美国雇主长期全职工作聘约、拟通过雇主担保进行职业移民的申请人',
      '已有意向雇主并计划进入雇主担保移民申请流程的个人或家庭'
    ],
    typicalScenarios: [
      '美国雇主正在启动或已获批劳工许可，拟进一步向移民局递交移民请愿',
      '规划通过职业移民途径获得在美永久居留权，正在评估雇主担保可行性与排期预期'
    ],
    corePrerequisites: [
      '具备合格美国雇主发出的真实、全职、非临时性工作聘约',
      '雇主依法获得美国劳工部批准的劳工许可（Labor Certification）',
      '雇主向美国移民局递交的雇主移民请愿获得批准，且雇主持续具备支付承诺薪资的财务能力'
    ],
    keyDependencies: [
      '美国担保雇主（全流程主体资格、财务稳健度与长期履约意愿）',
      '签证排期公告（配额与排期推进动态）'
    ],
    routeNature: 'immigrant',
    primaryCurrentUsage: '属于法定职业移民申请，最终直接通往美国合法永久居民身份并履行为雇主工作的承诺。',
    longerTermPlanningContext: '该路线本身即为移民途径，获批即获永久居留权；但由于中国大陆出生申请人面临较长的排期周期，从立案至最终面签往往需要数年，在此等待期间申请人需保持合法工作与生活状态；排期与雇主经营变动是长远规划的核心变数，需理性看待周期，切忌将其作为短期赴美或即时打工的手段。',
    familyConsiderations: '配偶及符合移民法条件的未婚未成年子女可随同申请并一同获得永久居留身份；因等待周期较长，需注意子女随年龄增长可能面临的超龄脱保考量。',
    majorConstraintsSummary: '全流程高度依赖担保雇主的存续与担保意愿；排期推进具有不确定性且周期较长；获发移民签证后须真实履行赴雇主处工作的合同义务。',
    chinaMainlandContextSummary: '受限于出生地国别配额规则，中国大陆出生人员排期显著长于无排期地区；全家需备齐标准涉外民事公证书。',
    whenToExplore: [
      '已确认具备合规且愿意全程担保的美国长期全职雇主',
      '所申请职位经评估符合要求少于两年培训或经验的法定类别',
      '对长周期排期与流程进展具有充分了解与合理预期'
    ],
    whenMayBeLowerPriority: [
      '当前诉求为近期（如数月至一年内）快速赴美工作或定居（该移民类别排期无法满足即时赴美需求）',
      '尚无明确意向雇主，或意向雇主无法满足招募测试及财务能力要求'
    ],
    factsToClarify: [
      '雇主的运营资质与持续支付承诺薪资的财务能力',
      '职位的具体职责定义是否依法落在该类别范畴'
    ],
    earlyMajorConstraints: [
      '个人无法自行发起申请，申请流程的前期法定主体均为美国雇主',
      '递交该移民申请本身并不赋予在美即时停留或即时工作的非移民合法身份'
    ]
  },
  discovery: {
    relevantUserGoals: [
      '通过合规雇主担保赴美长期全职工作',
      '获得美国永久居留身份（绿卡）'
    ],
    typicalLifeStages: [
      '职业发展规划期',
      '家庭长远定居规划期'
    ],
    usefulExistingAssets: [
      '经劳工部批准的有效劳工许可证明',
      '合规且具备担保能力的美国雇主工作聘约'
    ],
    hardPrerequisites: [
      '合格美国雇主出具的真实全职工作聘约并愿意承担请愿人职责'
    ],
    importantPreferences: [
      '看重以直接移民身份赴美开展工作',
      '能够接受并适应按排期推进的长等待周期'
    ],
    longerTermGoals: [
      '在完成雇主聘约义务后在美长期定居与发展',
      '随行家属享有相应的在美生活与就读权利'
    ],
    factsToClarify: [
      '雇主财务记录对薪资支付能力的证明支持度',
      '官方排期公告中该类别的最新排期推进动态'
    ],
    mismatchSignals: [
      '期望在短期内立即赴美工作，无法承受排期等待',
      '雇主无真实用工需求或无法履行合规招募流程'
    ],
    decisionChangingConstraints: [
      '雇主经营出现重大波动或终止担保请愿',
      '长排期可能导致家庭规划与随行子女年龄界限产生变动'
    ]
  }
};
