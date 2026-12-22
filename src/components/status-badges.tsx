import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  ACCOUNT_STATUS_LABELS,
  CAMPAIGN_STATUS_LABELS,
  DRAFT_STATUS_LABELS,
  PRIORITY_LABELS,
  PROSPECT_STATUS_LABELS,
  PROVIDER_LABELS,
  RECIPIENT_STATUS_LABELS,
  REPLY_SENTIMENT_LABELS,
  RESEARCH_STATUS_LABELS,
  SUPPRESSION_REASON_LABELS,
  type AccountStatusValue,
  type CampaignStatusValue,
  type DraftStatusValue,
  type PriorityValue,
  type ProspectStatusValue,
  type ProviderValue,
  type RecipientStatusValue,
  type ReplySentimentValue,
  type ResearchStatusValue,
  type SuppressionReasonValue,
} from "@/lib/constants";

type Variant = NonNullable<BadgeProps["variant"]>;

function statusVariant(value: string): Variant {
  switch (value) {
    case "READY":
    case "APPROVED":
    case "COMPLETED":
    case "CONNECTED":
    case "DELIVERED":
    case "REPLIED":
    case "ACTIVE":
    case "POSITIVE":
      return "success";
    case "NEEDS_REVIEW":
    case "RESEARCH_PENDING":
    case "PENDING":
    case "SENDING":
    case "PAUSED":
    case "SCHEDULED":
    case "DRAFT":
    case "NEEDS_REATTENTION":
    case "IN_PROGRESS":
    case "MEDIUM":
    case "NEUTRAL":
      return "warning";
    case "FAILED":
    case "BOUNCED":
    case "REJECTED":
    case "STOPPED":
    case "DISCONNECTED":
    case "NEGATIVE":
    case "HIGH":
    case "COMPLAINT":
      return "danger";
    case "UNSUBSCRIBED":
    case "ARCHIVED":
    case "CANCELLED":
    case "SKIPPED":
    case "LOW":
      return "neutral";
    case "CONTACTED":
    case "RESEARCHED":
      return "info";
    default:
      return "outline";
  }
}

export function ProspectStatusBadge({ status }: { status: ProspectStatusValue | string }) {
  return (
    <Badge variant={statusVariant(status)}>
      {PROSPECT_STATUS_LABELS[status as ProspectStatusValue] ?? status}
    </Badge>
  );
}

export function ResearchStatusBadge({ status }: { status: ResearchStatusValue | string | null | undefined }) {
  if (!status) return <Badge variant="neutral">Not researched</Badge>;
  return (
    <Badge variant={statusVariant(status)}>
      {RESEARCH_STATUS_LABELS[status as ResearchStatusValue] ?? status}
    </Badge>
  );
}

export function DraftStatusBadge({ status }: { status: DraftStatusValue | string }) {
  return (
    <Badge variant={statusVariant(status)}>{DRAFT_STATUS_LABELS[status as DraftStatusValue] ?? status}</Badge>
  );
}

export function CampaignStatusBadge({ status }: { status: CampaignStatusValue | string }) {
  return (
    <Badge variant={statusVariant(status)}>
      {CAMPAIGN_STATUS_LABELS[status as CampaignStatusValue] ?? status}
    </Badge>
  );
}

export function RecipientStatusBadge({ status }: { status: RecipientStatusValue | string }) {
  return (
    <Badge variant={statusVariant(status)}>
      {RECIPIENT_STATUS_LABELS[status as RecipientStatusValue] ?? status}
    </Badge>
  );
}

export function ReplySentimentBadge({ sentiment }: { sentiment: ReplySentimentValue | string }) {
  return (
    <Badge variant={statusVariant(sentiment)}>
      {REPLY_SENTIMENT_LABELS[sentiment as ReplySentimentValue] ?? sentiment}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityValue | string }) {
  return <Badge variant={statusVariant(priority)}>{PRIORITY_LABELS[priority as PriorityValue] ?? priority}</Badge>;
}

export function AccountStatusBadge({ status }: { status: AccountStatusValue | string }) {
  return (
    <Badge variant={statusVariant(status)}>
      {ACCOUNT_STATUS_LABELS[status as AccountStatusValue] ?? status}
    </Badge>
  );
}

export function ProviderBadge({ provider }: { provider: ProviderValue | string }) {
  return <Badge variant="outline">{PROVIDER_LABELS[provider as ProviderValue] ?? provider}</Badge>;
}

export function SuppressionReasonBadge({ reason }: { reason: SuppressionReasonValue | string }) {
  return (
    <Badge variant={statusVariant(reason)}>
      {SUPPRESSION_REASON_LABELS[reason as SuppressionReasonValue] ?? reason}
    </Badge>
  );
}
