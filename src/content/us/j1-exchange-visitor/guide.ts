import type { VisaGuide } from '../../../domain/guideTypes';

export const US_J1_EXCHANGE_VISITOR_ROUTE_ID = 'us-j1-exchange-visitor';

export const usJ1ExchangeVisitorGuide: VisaGuide = {
  routeId: US_J1_EXCHANGE_VISITOR_ROUTE_ID,
  title: '美国 J-1 Exchange Visitor 签证指南',
  shortTitle: 'J-1 交流访问签证',
  countryOrRegion: 'us',
  purposeTags: ['交流访问', '学术研究', '短期交流', '培训'],
  routeNature: 'nonimmigrant',
  maturity: {
    guideStatus: 'draft',
    preparationStatus: 'planned'
  },
  quickOverview: {
    whatItIs: '美国 J-1 交流访问学者签证属于非移民签证，适用于经美国国务院批准的交流访问项目参与者。',
    typicalSituations: [
      '受指定交流赞助机构（Designated Sponsor）资助或邀请的访问学者、博士后研究人员',
      '参加公派或校际交流项目的学生或学者',
      '参加特定交流、实习或培训项目的专业人员'
    ],
    keyPrerequisites: [
      '获得指定交流机构签发的有效 DS-2019 表格（Certificate of Eligibility for Exchange Visitor Status）',
      '缴纳 SEVIS I-901 费用并取得确认凭证',
      '符合该具体 J-1 项目类别的语言、资质及资金支持要求'
    ],
    importantConstraints: [
      '严格受限于 DS-2019 表明目及指定的项目赞助机构，不得任意从事项目外的雇佣工作',
      '部分项目受 INA 212(e) 两年回国居住要求（Two-Year Home-Country Physical Presence Requirement）约束',
      '未来需根据具体项目类别（如 Research Scholar, Short-Term Scholar, Student 等）细化对应要求，本路线保持单一路线入口并保留类别分支能力'
    ]
  },
  sections: [
    {
      id: 'program-categories-architecture',
      title: '交流项目类别分支（Category Branching）',
      summary: 'J-1 涵盖多种交流类别，不同类别的停留期限、重复参与限制及回国居住要求存在差异。',
      blocks: [
        {
          type: 'paragraph',
          text: 'J-1 交流访问项目包含学者（Professor/Research Scholar/Short-Term Scholar）、学生（College and University Student）、实习培训（Intern/Trainee）等十余种官方细分项目。当前系统维持单一 J-1 路线入口，保留后续按细分类别分支展开差异化指南的能力。',
          sourceRefs: ['us-dos-j1-basics']
        },
        {
          type: 'callout',
          calloutType: 'note',
          title: '类别分支说明',
          text: '各类别均由 Designated Sponsor 审核签发 DS-2019，申请签证前应以具体赞助机构说明为准。',
          sourceRefs: ['us-dos-j1-basics']
        }
      ],
      sourceRefs: ['us-dos-j1-basics']
    },
    {
      id: 'two-year-foreign-residence-requirement',
      title: '两年回国居住约束（INA 212(e)）',
      summary: '部分 J-1 交流人员在结束项目后需在母国累计居住两年，方可转换为特定工作或移民身份。',
      blocks: [
        {
          type: 'paragraph',
          text: '根据美国移民和国籍法第 212(e) 条，若项目涉及政府资金资助、所学专业属于母国技能清单（Skills List），或属于医学研究生教育与培训，交流人员通常受两年母国居住要求限制，除非获得豁免。',
          sourceRefs: ['us-dos-ina-212e']
        }
      ],
      sourceRefs: ['us-dos-ina-212e']
    }
  ],
  chinaContext: [
    {
      id: 'china-csc-and-skills-list',
      title: '中国国家公派与技能清单背景',
      summary: '中国公派资助以及 Exchange Visitor Skills List 对回国服务义务的客观适用。',
      applicability: '受国家留学基金委（CSC）等政府资金资助人员，或专业列入交流技能清单人员',
      blocks: [
        {
          type: 'paragraph',
          text: '中国大陆申请人如接受政府资金（如国家公派奖学金）资助，在 DS-2019 上通常标注受 212(e) 约束。此外，中国大陆专业技能清单覆盖广泛学科，需核对领事官员在签证上的初步标注与实际适用事实。',
          sourceRefs: ['us-dos-skills-list']
        }
      ],
      sourceRefs: ['us-dos-skills-list']
    }
  ],
  regionalOverlays: [
    {
      id: 'china-embassy-jurisdiction-interview',
      title: '在华面签领区预约与常住地',
      basis: 'residence',
      region: 'China Mainland',
      conditionSummary: '在中国大陆常住并选择在北京、上海、广州、沈阳或武汉领事辖区预约面签',
      effectSummary: '根据常住地、学业/工作机构所在地选择面签领馆；各馆面签预约排期与安检要求相对独立。',
      sourceRefs: ['us-dos-consular-posts']
    }
  ],
  sources: [
    {
      id: 'us-dos-j1-basics',
      title: 'Exchange Visitor Visa',
      authority: 'U.S. Department of State - Bureau of Consular Affairs',
      jurisdiction: 'us',
      sourceType: 'official_portal',
      url: 'https://travel.state.gov/content/travel/en/us-visas/study/exchange.html',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    },
    {
      id: 'us-dos-ina-212e',
      title: 'Two-Year Foreign Residency Requirement - Section 212(e)',
      authority: 'U.S. Department of State - Bureau of Consular Affairs',
      jurisdiction: 'us',
      sourceType: 'official_guidance',
      url: 'https://travel.state.gov/content/travel/en/us-visas/study/exchange/waiver-of-the-exchange-visitor.html',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    },
    {
      id: 'us-dos-skills-list',
      title: 'Exchange Visitor Skills List - 2009',
      authority: 'U.S. Department of State',
      jurisdiction: 'us',
      sourceType: 'official_statute',
      url: 'https://travel.state.gov/content/travel/en/us-visas/study/exchange-visitor-skills-list.html',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    },
    {
      id: 'us-dos-consular-posts',
      title: 'U.S. Visas - News and Information for China',
      authority: 'U.S. Embassy & Consulates in China',
      jurisdiction: 'us',
      sourceType: 'official_consular_guidance',
      url: 'https://china.usembassy-china.org.cn/visas/',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_process'
    }
  ],
  compareFacets: {
    purpose: '参加经批准的教育、学术、文化或专业技能交流项目',
    temporaryOrImmigrant: 'temporary',
    sponsorDependency: '强依赖：必须由美国国务院指定的 Designated Sponsor 审核资格并签发 DS-2019',
    employerDependency: '视类别而定：部分类别由项目赞助方或东道机构安排指定实习/教研，不可自由兼职',
    workRightsSummary: '仅限 DS-2019 及赞助方许可的项目内活动，常规项目外商业雇佣受严格禁止',
    familySummary: '配偶及 21 岁以下未婚子女可申请 J-2 同行，J-2 入境后可向 USCIS 申请工卡（EAD）',
    quotaOrBulletinDependency: '无移民排期配额限制；签证签发受使领馆面签预约排期制约',
    statusTransitionSummary: '受 212(e) 约束者在未满两年回国居住或未获豁免前，不得在美国境内转为 H/L 类工签或直接申请绿卡',
    chinaRegionalSensitivity: '专业背景如涉敏感技术清单（TAL）可能面临行政审查；受中国政府资助通常触发 212(e)'
  },
  snapshot: {
    oneLineExplanation: '供受美国国务院指定赞助机构支持的学者、学生、培训生等参与经批准的教育与文化交流项目。',
    commonRealWorldReasons: [
      '赴美高校或科研院所进行为期数月至数年的访问学者或博士后学术交流',
      '参加由机构资助的公派或校际交流联合培养项目',
      '赴美参加特定专业领域或文化交流机构主办的短期进修或实习项目'
    ],
    primaryPurposes: [
      '学术科研与访问学者交流',
      '校际交换生与联合培养',
      '专业培训与文化交流'
    ],
    typicalUserProfiles: [
      '大学教师与科研院所研究员',
      '在读博士生与青年学者',
      '跨国专业实习或培训交流人员'
    ],
    typicalScenarios: [
      '已与美方导师或实验室商定访问计划，正在办理 DS-2019 表格',
      '获得中方公派（如 CSC）或美方项目资助赴美交流'
    ],
    corePrerequisites: [
      '获得经美国国务院批准的合法赞助机构（Designated Sponsor）出具的有效 DS-2019 表格',
      '缴纳 SEVIS I-901 费用并取得系统记录凭据',
      '具备项目要求的英语沟通水平及足够覆盖在美期间开销的资助资金'
    ],
    keyDependencies: [
      '指定赞助机构（Designated Sponsor 资格审核与表格签发）',
      '美方接收院校/实验室及中方派出单位'
    ],
    routeNature: 'nonimmigrant',
    primaryCurrentUsage: '在 DS-2019 表格核准的期限与项目范畴内，合法赴美从事特定的学术科研、教学或文化交流活动。',
    longerTermPlanningContext: '该签证属于专属性的非移民交流类别，以完成既定交流项目为即时目标。在长远规划方面，部分参与者可能适用 212(e) 两年母国居住条款，这可能会影响后续部分在美身份选择；是否适用需结合具体资助与专业个案确认，但并不与当前的合规交流初衷相冲突。',
    familyConsiderations: '配偶及 21 岁以下未婚子女可申请 J-2 签证随行或后赴；入境后 J-2 持有人可向美国移民局申请就业许可（EAD），但所得薪资不得用于贴补 J-1 主申请人的生活开销。',
    majorConstraintsSummary: '严格受限于指定项目赞助机构（Designated Sponsor）与交流计划，不可任意从事项目外的商业雇佣；部分参与者可能适用 212(e) 两年母国居住要求。',
    chinaMainlandContextSummary: '中国大陆高校学者及理工科专业常面临技术警示清单（TAL）行政审查；受国家公派资助或所学专业列入技能清单者通常受 212(e) 约束。',
    whenToExplore: [
      '已有明确美方合作导师、院校或赞助机构愿意为你签发 DS-2019',
      '计划赴美从事特定期限的访问研究、进修或学术交流'
    ],
    whenMayBeLowerPriority: [
      '核心诉求是直接在美国商业机构从事常规长期全职工作（可优先了解 H-1B 等工作签证）',
      '无法获得任何具有指定资质的 Sponsor 机构支持'
    ],
    factsToClarify: [
      '所参加交流细分类别（如 Research Scholar, Short-Term Scholar, Student 等）的具体逗留期限与再申请间隔规则',
      '资金来源与专业属性是否导致该具体项目适用 212(e) 两年母国居住条件'
    ],
    earlyMajorConstraints: [
      '必须持有指定赞助机构（Designated Sponsor）签发的有效 DS-2019 表格才能启动签证申请',
      '部分参与者可能适用 212(e) 两年母国居住条款，可能对后续部分在美身份转换带来限制'
    ]
  },
  discovery: {
    relevantUserGoals: [
      '赴美学术交流',
      '短期访问研究',
      '联合培养与博士后交流',
      '专业实习与文化体验'
    ],
    typicalLifeStages: [
      '青年学者学术奠基期',
      '在读研究生国际联培期',
      '资深教授学术休假与国际合作期'
    ],
    usefulExistingAssets: [
      '美方院校/导师邀请信',
      'DS-2019 资格证书',
      'CSC国家留学基金委资助证明或单位派出批件'
    ],
    hardPrerequisites: [
      '美国国务院指定的 Designated Sponsor 签发的有效 DS-2019 表格',
      'SEVIS I-901 缴费收据'
    ],
    importantPreferences: [
      '看重随行家属（J-2）可依法申请工作许可（EAD）',
      '期望在短期内快速入境展开合作研究'
    ],
    longerTermGoals: [
      '积累高水平学术合作成果与国际网络',
      '交流期满回国履行教学科研职务或未来继续国际流动'
    ],
    factsToClarify: [
      '美方主办机构具体的 SEVIS 签发进度与资助金额覆盖标准',
      '个案是否适用 212(e) 两年母国居住条款'
    ],
    mismatchSignals: [
      '没有美方学术或官方赞助机构背书，试图自行申请打工',
      '旨在即刻获得无条件永久移民身份'
    ],
    decisionChangingConstraints: [
      '个案是否适用 212(e) 条款且对未来后续身份规划存在实质影响',
      '具体交流项目类别允许的最长在美停留期限'
    ]
  }
};
