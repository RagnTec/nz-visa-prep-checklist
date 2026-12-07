import type { VisaGuide } from '../../../domain/guideTypes';
import { NZ_STUDENT_FEE_PAYING_ROUTE_ID } from './constants';

export const nzStudentFeePayingGuide: VisaGuide = {
  routeId: NZ_STUDENT_FEE_PAYING_ROUTE_ID,
  title: '新西兰自费学生签证（Fee Paying Student Visa）指南',
  shortTitle: '自费学生签证',
  countryOrRegion: 'nz',
  purposeTags: ['自费留学', '高等教育', '中小学留学', '语言学习'],
  routeNature: 'nonimmigrant',
  maturity: {
    guideStatus: 'draft',
    preparationStatus: 'available'
  },
  quickOverview: {
    whatItIs: '适用于全额自费前往新西兰经批准的教育机构进行全日制学习的国际学生。',
    typicalSituations: [
      '就读新西兰大学、理工学院或私立院校的学位或文凭课程',
      '就读小学、中学或短期语言培训课程'
    ],
    keyPrerequisites: [
      '持有新西兰教育机构出具的录取通知书（Offer of Place）',
      '具备支付学费的收据或资金证明，以及充足可追溯的生活费保证金',
      '满足新西兰移民局关于身体健康与品行记录的基本要求'
    ],
    importantConstraints: [
      '必须维持全日制就读状态并按时出勤，不可无故退学或长期旷课',
      '法定兼职打工通常每周不超过 20 小时（仅限符合条件的高等或特定课程）',
      '申请材料需客观说明学习意图与课程合理性，防范学业不连贯或跨专业疑虑'
    ]
  },
  sections: [
    {
      id: 'nz-student-core-process',
      title: '申请核心流程与要求',
      summary: '从获得院校录取通知书、准备资金与体检，到递交在线申请的标准流程。',
      blocks: [
        {
          type: 'paragraph',
          text: '申请人须先取得新西兰教育机构签发的合法 Offer of Place，并准备充足的生活费保证金以及已缴纳学费的凭证。体检通常需在指定移民体检医院完成并直接电子上传。',
          sourceRefs: ['inz-student-visa-criteria']
        },
        {
          type: 'callout',
          calloutType: 'note',
          title: '真实意图（Genuine Intentions）说明',
          text: '若申请人已有工作经验、申请就读与既往经历无明显关联或出现学历倒读情况，需客观说明本次学习的合理目标与必要性。',
          sourceRefs: ['inz-genuine-intentions']
        }
      ],
      sourceRefs: ['inz-student-visa-criteria']
    }
  ],
  chinaContext: [
    {
      id: 'china-funds-and-study-gap',
      title: '中国大陆常见资金证明与空档期说明',
      summary: '中国申请人常需说明存款来源可信度以及毕业后的工作或学习空档期。',
      applicability: '从中国大陆递交且存款主要来源于个人或直系亲属银行储蓄的申请人',
      blocks: [
        {
          type: 'paragraph',
          text: '中国大陆申请人通常提供父母或本人的银行定期存单、存折及相应时段的银行资金证明。若大额资金为近期存入，应合理附带历史资金积累证明（如工资流水、投资赎回凭证）。毕业后有较长工作或待业空档的，建议按客观时间线清晰列明履历。',
          sourceRefs: ['inz-student-funds-evidence']
        }
      ],
      sourceRefs: ['inz-student-funds-evidence']
    }
  ],
  sources: [
    {
      id: 'inz-student-visa-criteria',
      title: 'Fee Paying Student Visa Details',
      authority: 'Immigration New Zealand',
      jurisdiction: 'nz',
      sourceType: 'official_portal',
      url: 'https://www.immigration.govt.nz/new-zealand-visas/visas/visa/fee-paying-student-visa',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    },
    {
      id: 'inz-genuine-intentions',
      title: 'Genuine intentions to study in New Zealand',
      authority: 'Immigration New Zealand',
      jurisdiction: 'nz',
      sourceType: 'official_guidance',
      url: 'https://www.immigration.govt.nz/new-zealand-visas/preparing-a-visa-application/character-and-identity/genuine-intentions',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_rule'
    },
    {
      id: 'inz-student-funds-evidence',
      title: 'Evidence of funds for student visa applications',
      authority: 'Immigration New Zealand',
      jurisdiction: 'nz',
      sourceType: 'official_guidance',
      url: 'https://www.immigration.govt.nz/new-zealand-visas/preparing-a-visa-application/financial-requirements/evidence-of-funds',
      lastVerified: '2026-09-29',
      evidenceLevel: 'official_process'
    }
  ],
  compareFacets: {
    purpose: '在新西兰全日制就读经认可的课程或学校并取得学术/专业资质',
    temporaryOrImmigrant: 'temporary',
    sponsorDependency: '依赖教育机构：必须持有合法有效的录取通知书（Offer of Place）',
    employerDependency: '学习期间无强制雇主绑定；兼职工作受法定学期内每周 20 小时上限约束',
    workRightsSummary: '符合条件的全日制高等学生在学期中每周可工作最多 20 小时，指定假期可全职工作',
    familySummary: '符合资格的高等课程学生配偶可申请配偶工作签证，未成年受抚养子女可作为家庭成员办理签证',
    quotaOrBulletinDependency: '无年度配额限制，全年可根据课程开课时间递交申请',
    statusTransitionSummary: '符合条件的学位或高等课程毕业生可依法衔接申请毕业生后工作签证（PSWV）',
    chinaRegionalSensitivity: '部分领区材料审查侧重资金累积合理性与大额转账真实来源核验'
  },
  snapshot: {
    oneLineExplanation: '允许全额自费学生在新西兰全日制就读经认可的课程或学校，并在符合条件时享有受限兼职工作权利。',
    commonRealWorldReasons: [
      '系统提升学历或专业技能，获取国际学术文凭',
      '希望通过正规全日制留学体验海外学术与生活环境',
      '为未来进一步学习深造或国际职业发展打下受认可的教育基础'
    ],
    primaryPurposes: [
      '全日制学术或语言学习',
      '获得文凭、学士、硕士或博士等受认可学历'
    ],
    typicalUserProfiles: [
      '拟赴新西兰攻读大学或研究生的高中及大学毕业生',
      '希望转换专业或深化职业技能的职场进修人士',
      '赴新西兰进行正规中小学就读的基础教育学生'
    ],
    typicalScenarios: [
      '已获取新西兰院校录取通知书，准备安排学费与签证材料',
      '正规划留学时间表，需要核对资金门槛与关键证明文件'
    ],
    corePrerequisites: [
      '获得新西兰正规教育机构的无条件或符合条件的录取通知书（Offer of Place）',
      '具备足额、来源清晰且可解释的学费与生活费资金凭据',
      '符合移民局健康体检与品行背景要求'
    ],
    keyDependencies: [
      '新西兰教育机构（院校录取资格与学籍维持）',
      '学费与生活费资金支持人（本人、父母或直系担保人）'
    ],
    routeNature: 'nonimmigrant',
    primaryCurrentUsage: '在课程有效期内合法在新西兰进行全日制学习，并按规定遵守兼职工作时长限制。',
    longerTermPlanningContext: '该签证本身属于临时学生身份，以完成所注册的全日制学业为即时目标。部分毕业生在学成后可能会进一步探索毕业后工作、继续深造或其他合法身份途径；这些属于后续阶段的独立考量与选择，并非学生签证本身所直接保证，但与当前真实合规的学习意图并不冲突。',
    familyConsiderations: '家庭成员的随行或工作签证选择取决于具体拟就读的课程、学历等级以及当时的官方政策要求，不同课程类型所适用的随行政策存在明显差异。',
    majorConstraintsSummary: '需承担国际生学费与生活成本；法定通常兼职每周不超过 20 小时；需向移民局证明真实学习动机与学业连贯性。',
    chinaMainlandContextSummary: '中国大陆学生多需提供存期充足或解释合理的银行存款与收入流水证明；倒读或大龄跨专业进修易受到学习意图的实质审查。',
    whenToExplore: [
      '已确定留学规划并有明确预算与意向学校',
      '希望在新西兰获得英联邦受认可的高等教育或语言文凭'
    ],
    whenMayBeLowerPriority: [
      '当前核心诉求是即时在境外寻求工作或移民身份而非真实学习',
      '家庭资金储备不足以支持学费及全日制生活开销'
    ],
    factsToClarify: [
      '拟就读课程资质是否满足预期的学业或长远发展规划',
      '资金提供方（个人/父母/配偶）资金来源的可解释性与证明完整度'
    ],
    earlyMajorConstraints: [
      '必须缴纳首年学费或出具相应凭据',
      '移民局要求说明真实学习意图与课程合理性，学业不连贯需合理陈述'
    ]
  },
  discovery: {
    relevantUserGoals: [
      '海外留学与深造',
      '学历提升与专业进修',
      '语言能力提升'
    ],
    typicalLifeStages: [
      '高中毕业升学阶段',
      '本科毕业深造阶段',
      '职场青年转型或深造阶段'
    ],
    usefulExistingAssets: [
      '新西兰教育机构录取通知书（Offer of Place）',
      '充足且来源清晰的银行存款证明与流水',
      '语言水平证明成绩单'
    ],
    hardPrerequisites: [
      '新西兰教育机构有效录取通知',
      '足额学费与生活费资金支持凭证'
    ],
    importantPreferences: [
      '希望在学习期间合法兼职补贴生活开销',
      '看重毕业后合法留在当地短期工作的过渡路径'
    ],
    longerTermGoals: [
      '学成后依法探索当地工作或实习机会，积累国际经验',
      '学成后提升个人专业能力，用于回国发展或继续国际深造'
    ],
    factsToClarify: [
      '录取通知书上是否带有语言或学术前置条件（Conditional Offer）',
      '所选课程类型与资质是否符合后续预期'
    ],
    mismatchSignals: [
      '无实际全日制求学意向，主要寻求低门槛打工身份',
      '无法提供任何合法的资金储备与经济来源凭据'
    ],
    decisionChangingConstraints: [
      '拟读课程是否包含兼职工作许可',
      '体检或过往签证记录是否存在需进一步核实的审查项'
    ]
  }
};
