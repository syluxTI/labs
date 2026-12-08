// Public barrel for the Match product hooks. Import from "@/hooks/match"
// to keep call sites tidy.

export {
  useMatchProfiles,
  useMyMatchProfile,
  useMatchProfileByCompany,
  useUpsertMyMatchProfile,
  useStaffUpsertMatchProfile,
  useCompaniesWithoutMatchProfile,
  type CompanyWithoutMatchProfile,
} from "./useMatchProfiles";

export {
  useMyInterests,
  useSendMatch,
  useUnreadReceivedMatchesCount,
  useMarkMatchesRead,
  useCancelMatch,
  useUpdateMatchDeal,
  type MatchInterestWithPartner,
  type MatchPartnerInfo,
  type UpdateMatchDealParams,
} from "./useMatchInterests";

export {
  useUpsertMatchProduct,
  useDeleteMatchProduct,
} from "./useMatchProducts";

export {
  useMatchTagsCatalog,
  useCreateMatchTag,
  useMatchIndustriesCatalog,
  useCreateMatchIndustry,
  useDeleteMatchIndustry,
} from "./useMatchCatalog";

export { useMatchAccess } from "./useMatchAccess";
export { useMatchClientCompany, type EffectiveMatchCompany } from "./useMatchClientCompany";
export { useMustCreateMatchProfile } from "./useMustCreateMatchProfile";
export {
  useMatchMembers,
  useToggleMatchAccess,
  useBulkMatchAccess,
  useUpdateMemberContact,
  useMemberContact,
  type BulkAction,
  type MemberContactSnapshot,
  type MatchMember,
} from "./useMatchMembers";
export { useMatchAdminStats, type MatchAdminStats } from "./useMatchAdminStats";
export {
  useMatchAdminDashboard,
  type DashboardRange,
  type DashboardData,
  type RankingRow,
  type TimeSeriesPoint,
  type PlatformComposition,
} from "./useMatchAdminDashboard";
export {
  useReferralsList,
  useAdminMatchesList,
  useUpdateMatchStatus,
  type ReferralRow,
  type MatchRow,
} from "./useMatchAdminLists";
export {
  useMatchDmThreads,
  useMatchDmMessages,
  useSendMatchDm,
  useMarkDmRead,
  useOpenOrCreateDmThread,
  useUnreadDmTotal,
  type MatchDmThreadView,
  type MatchDmMessage,
} from "./useMatchDm";
export { useMyReferralInfo, type MyReferralInfo } from "./useMyReferralInfo";
export {
  useMatchTeam,
  useMyMatchLevel,
  useAddMatchTeamMember,
  useUpdateMatchTeamLevel,
  useRemoveMatchTeamMember,
  useUsersPicker,
  MATCH_LEVEL_LABELS,
  MATCH_LEVEL_DESCRIPTIONS,
  type MatchTeamLevel,
  type MatchTeamMember,
} from "./useMatchTeam";
export {
  useMatchBranding,
  useUpdateMatchBranding,
  useResetMatchBranding,
  MATCH_BRANDING_DEFAULTS,
  type MatchBranding,
} from "./useMatchBranding";
export {
  useAddableMatchCandidates,
  useAddMatchMemberFromContact,
  useAddExternalMatchMember,
  validateExternalInput,
  type AddableCandidate,
  type ExternalMemberInput,
} from "./useAddMatchMember";
export {
  useMyProfileViews,
  useLogProfileView,
  useActiveBanners,
  useAllBanners,
  useUpsertBanner,
  useDeleteBanner,
  useActiveFeaturedCompanies,
  useAllFeaturedCompanies,
  useUpsertFeatured,
  useDeleteFeatured,
  useMyRecommendations,
  useCreateRecommendation,
  useRespondRecommendation,
  type ProfileViewStats,
  type MatchBanner,
  type FeaturedCompany,
  type FeaturedCompanyView,
  type CompanyRecommendation,
  type RecommendationView,
  type CreateRecommendationParams,
  type LogViewParams,
  bucketLast7Days,
} from "./useMatchHome";

export {
  useNotificationTemplates,
  useUpdateNotificationTemplate,
  renderTemplate,
  safeVarsForChannel,
  SAMPLE_VARS,
  TEMPLATE_KEY_LABELS,
  TEMPLATE_KEY_DESCRIPTIONS,
  MATCH_EMAIL_SENDER,
  type NotificationTemplate,
  type NotificationTemplateKey,
  type NotificationTemplateChannel,
  type UpdateTemplatePatch,
} from "./useNotificationTemplates";
