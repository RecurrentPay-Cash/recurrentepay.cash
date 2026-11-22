import type { UnitKey } from "@/lib/units";
import type { PeriodUnit } from "@/lib/period";

export interface ChannelMessage {
  id: string;
  title: string;
  body: string;
}

export interface ChannelPlan {
  id: string;
  title: string;
  description: string;
  benefits: string[];
  amountMinor: string;
  unit: UnitKey;
  periodValue: number;
  periodUnit: PeriodUnit;
  mode: "A" | "B";
  visible: boolean;
  settlementNote?: string;
  /** Token category of the plan's asset (token subs only). */
  fundsCategory?: string;
  /** The txserver plan id (for the plan → sub link). */
  txPlanId?: number;
}

export interface Channel {
  id: string;
  title: string;
  description: string;
  cover?: string;
  plans: ChannelPlan[];
  /** Members-only messages, keyed by plan id. */
  messages: Record<string, ChannelMessage[]>;
  /** The channel's payout pkh (derived from `payoutAddress`). */
  supporteePkh?: string;
  /** The platform service pkh (from web config). */
  servicePkh?: string;
}

const ORACLE_NOTE = "Settled in BCH via oracle";

/** Demo channels. Channel 1 is the public RecurrentPay.Cash channel; channel 2 is the supportee demo. */
export const CHANNELS: Record<string, Channel> = {
  "1": {
    id: "1",
    title: "RecurrentPay.Cash",
    description:
      "Recurring payments on Bitcoin Cash. Subscribe for behind-the-scenes posts, private community access, and weekly live coding — funded directly, settled on-chain.",
    cover: "/covers/recurrentpay-cash.svg",
    plans: [
      {
        id: "starter-pusd",
        title: "Starter · PUSD",
        description: "Monthly newsletter and the private Telegram group.",
        benefits: ["Monthly newsletter", "Private Telegram group"],
        amountMinor: "100",
        unit: "PUSD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
      },
      {
        id: "starter-usd",
        title: "Starter · USD",
        description: "Monthly newsletter and the private Telegram group.",
        benefits: ["Monthly newsletter", "Private Telegram group"],
        amountMinor: "100",
        unit: "USD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
        settlementNote: ORACLE_NOTE,
      },
      {
        id: "member-pusd",
        title: "Member · PUSD",
        description:
          "Everything in Starter, plus Discord and a monthly group call.",
        benefits: [
          "Everything in Starter",
          "Private Discord server",
          "Monthly group call",
        ],
        amountMinor: "500",
        unit: "PUSD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
      },
      {
        id: "member-usd",
        title: "Member · USD",
        description:
          "Everything in Starter, plus Discord and a monthly group call.",
        benefits: [
          "Everything in Starter",
          "Private Discord server",
          "Monthly group call",
        ],
        amountMinor: "500",
        unit: "USD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
        settlementNote: ORACLE_NOTE,
      },
      {
        id: "patron-pusd",
        title: "Patron · PUSD",
        description:
          "Everything in Member, plus weekly group live coding and Q&A.",
        benefits: [
          "Everything in Member",
          "Weekly 2h group live coding",
          "Weekly Q&A",
        ],
        amountMinor: "1500",
        unit: "PUSD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
      },
      {
        id: "patron-usd",
        title: "Patron · USD",
        description:
          "Everything in Member, plus weekly group live coding and Q&A.",
        benefits: [
          "Everything in Member",
          "Weekly 2h group live coding",
          "Weekly Q&A",
        ],
        amountMinor: "1500",
        unit: "USD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
        settlementNote: ORACLE_NOTE,
      },
    ],
    messages: {
      "starter-pusd": [
        {
          id: "rc-s1",
          title: "Starter · March newsletter",
          body: "This month's notes are live: https://example.com/newsletter\nThe private Telegram invite is below.",
        },
      ],
      "member-pusd": [
        {
          id: "rc-m1",
          title: "Member · March members post",
          body: "The making-of write-up is live: https://example.com/making-of",
        },
        {
          id: "rc-m2",
          title: "Member · Monthly call recap",
          body: "Highlights from the group call. Full notes: https://example.com/call-recap",
        },
      ],
      "patron-pusd": [
        {
          id: "rc-p1",
          title: "Patron · Saturday session",
          body: "This week's 2h live coding + Q&A: https://example.com/saturday-session",
        },
      ],
    },
  },
  "2": {
    id: "2",
    title: "Alice's Studio",
    description:
      "Behind-the-scenes posts, early drops, and a monthly Q&A — funded directly by subscriptions.",
    plans: [
      {
        id: "base",
        title: "Base plan",
        description: "Join the community and get the monthly post.",
        benefits: ["Monthly members post", "Community access"],
        amountMinor: "500",
        unit: "PUSD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
      },
      {
        id: "pro",
        title: "Pro plan",
        description: "Everything in Base, plus early drops and the Q&A.",
        benefits: ["Everything in Base", "Early drops", "Monthly Q&A"],
        amountMinor: "1000",
        unit: "USD",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: true,
        settlementNote: ORACLE_NOTE,
      },
      {
        id: "gold",
        title: "Gold plan",
        description: "Everything in Pro, plus a monthly 1:1 call.",
        benefits: ["Everything in Pro", "Monthly 1:1 call"],
        amountMinor: "5000",
        unit: "XAU",
        periodValue: 30,
        periodUnit: "days",
        mode: "A",
        visible: false,
        settlementNote: ORACLE_NOTE,
      },
    ],
    messages: {
      pro: [
        {
          id: "pm1",
          title: "Pro plan · March members post",
          body: "The making-of write-up is live: https://example.com/making-of\nEarly-access notes are below.",
        },
        {
          id: "pm2",
          title: "Pro plan · Q&A recap",
          body: "Highlights from the monthly Q&A. Full notes: https://example.com/qa-recap",
        },
      ],
    },
  },
};

export function getChannel(id: string): Channel | undefined {
  return CHANNELS[id];
}

export const DEFAULT_CHANNEL_ID = "1";
export const DEMO_CHANNEL_ID = "2";