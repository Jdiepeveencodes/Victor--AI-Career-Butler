export type Pathway = "aml" | "fraud" | "bridge" | "other";

export type PublishedEvidence = "first_published" | "datePosted" | "feed" | "first-seen" | "updated-at-ignored";

export type Opening = {
  id: string;
  employer: string;
  title: string;
  requisitionId: string;
  pathway: Pathway;
  discoveryUrl: string;
  applicationUrl: string;
  verificationUrl: string;
  description: string;
  location: string;
  commitment: string;
  salaryText: string;
  publishedAt: string;
  publishedEvidence: PublishedEvidence;
  updatedAt: string;
  crawledAt: string;
  firstSeenAt: string;
  checkedAt: string;
  source: string;
  directEmployerLink: boolean;
  active: boolean | null;
  activeEvidence: string;
  rejectionReason: string;
};

export type ProviderLog = {
  provider: string;
  status: "ran" | "skipped" | "unavailable" | "zero";
  count: number;
  reason: string;
};
