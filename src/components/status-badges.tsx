import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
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

function dotTone(variant: Variant): string {
  switch (variant) {
    case "success":
      return "bg-emerald-500";
    case "warning":
      return "bg-amber-500";
    case "danger":
      return "bg-rose-500";
    case "info":
      return "bg-sky-500";
    case "neutral":
      return "bg-sage-400";
    case "default":
      return "bg-emerald-500";
    default:
      return "bg-sage-400";
  }
}

function StatusBadge({ status, label }: { status: string; label: string }) {
  const variant = statusVariant(status);
  return (
    <Badge variant={variant}>
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotTone(variant))} aria-hidden />
      {label}
    </Badge>
  );
}

export function ProspectStatusBadge({ status }: { status: ProspectStatusValue | string }) {
  return <StatusBadge status={status} label={PROSPECT_STATUS_LABELS[status as ProspectStatusValue] ?? status} />;
}

export function ResearchStatusBadge({ status }: { status: ResearchStatusValue | string | null | undefined }) {
  if (!status) return <Badge variant="neutral">Not researched</Badge>;
  return <StatusBadge status={status} label={RESEARCH_STATUS_LABELS[status as ResearchStatusValue] ?? status} />;
}

export function DraftStatusBadge({ status }: { status: DraftStatusValue | string }) {
  return <StatusBadge status={status} label={DRAFT_STATUS_LABELS[status as DraftStatusValue] ?? status} />;
}

export function CampaignStatusBadge({ status }: { status: CampaignStatusValue | string }) {
  return <StatusBadge status={status} label={CAMPAIGN_STATUS_LABELS[status as CampaignStatusValue] ?? status} />;
}

export function RecipientStatusBadge({ status }: { status: RecipientStatusValue | string }) {
  return <StatusBadge status={status} label={RECIPIENT_STATUS_LABELS[status as RecipientStatusValue] ?? status} />;
}

export function ReplySentimentBadge({ sentiment }: { sentiment: ReplySentimentValue | string }) {
  return (
    <StatusBadge status={sentiment} label={REPLY_SENTIMENT_LABELS[sentiment as ReplySentimentValue] ?? sentiment} />
  );
}

export function PriorityBadge({ priority }: { priority: PriorityValue | string }) {
  return <StatusBadge status={priority} label={PRIORITY_LABELS[priority as PriorityValue] ?? priority} />;
}

export function AccountStatusBadge({ status }: { status: AccountStatusValue | string }) {
  return <StatusBadge status={status} label={ACCOUNT_STATUS_LABELS[status as AccountStatusValue] ?? status} />;
}

const PROVIDER_DOT: Record<string, string> = {
  GMAIL: "bg-rose-400",
  RESEND: "bg-emerald-500",
  SMTP: "bg-sky-500",
};

export function ProviderBadge({ provider }: { provider: ProviderValue | string }) {
  return (
    <Badge variant="outline">
      <span
        className={cn("h-1.5 w-1.5 shrink-0 rounded-full", PROVIDER_DOT[provider] ?? "bg-sage-400")}
        aria-hidden
      />
      {PROVIDER_LABELS[provider as ProviderValue] ?? provider}
    </Badge>
  );
}

export function SuppressionReasonBadge({ reason }: { reason: SuppressionReasonValue | string }) {
  return (
    <StatusBadge
      status={reason}
      label={SUPPRESSION_REASON_LABELS[reason as SuppressionReasonValue] ?? reason}
    />
  );
}
