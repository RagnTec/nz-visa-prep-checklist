export type BasicOverviewMaturityStatus = 'available' | 'planned';
export type GuideMaturityStatus = 'planned' | 'draft' | 'available';
export type DiscoveryCoverageStatus = 'supported' | 'not_covered';

export type PreparationMaturityStatus = 'planned' | 'available';
export type RouteContentReviewStatus = 'unreviewed' | 'reviewed';
export type RoutePublicationStatus = 'internal_preview' | 'approved';

export interface RouteMaturity {
  readonly basicOverviewStatus?: BasicOverviewMaturityStatus;
  readonly guideStatus: GuideMaturityStatus;
  readonly preparationStatus: PreparationMaturityStatus;
  readonly contentReviewStatus?: RouteContentReviewStatus;
  readonly publicationStatus?: RoutePublicationStatus;
}

export interface RouteCapabilities {
  readonly basicOverviewStatus: BasicOverviewMaturityStatus;
  readonly guideStatus: GuideMaturityStatus;
  readonly discoveryStatus: DiscoveryCoverageStatus;
  readonly preparationStatus: PreparationMaturityStatus;
  readonly officialFormStatus: PreparationMaturityStatus;
  readonly generationAssistanceStatus: PreparationMaturityStatus;
}
