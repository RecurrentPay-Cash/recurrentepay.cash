---
name: RecurrentPay.Cash
description: Recurring payments on Bitcoin Cash, enforced by a covenant.
colors:
  # Brand green scale (anchor green-500 = #0AC18E)
  green-50: "#E7FAF3"
  green-100: "#C3F2E2"
  green-200: "#93E8CB"
  green-300: "#5FDCB0"
  green-400: "#2ED096"
  green-500: "#0AC18E"
  green-600: "#08A87B"
  green-700: "#068968"
  green-800: "#046A52"
  green-900: "#034B3B"
  # Brand cyan scale (cyan-400 = #00E5E6, cyan-300 = #32FFFF)
  cyan-50: "#E6FFFF"
  cyan-100: "#BFFFFF"
  cyan-200: "#8AFFFF"
  cyan-300: "#32FFFF"
  cyan-400: "#00E5E6"
  cyan-500: "#00C8C9"
  cyan-600: "#00A6A7"
  cyan-700: "#007F80"
  cyan-800: "#00595A"
  cyan-900: "#003A3B"
  # Neutrals (light theme)
  canvas: "#F6F8F8"
  paper: "#FFFFFF"
  paper-muted: "#F6F8F8"
  ink: "#0B0F0E"
  ink-muted: "#4B5563"
  ink-subtle: "#6B7280"
  border: "#E5E9E8"
  # Semantic (supporting, not brand)
  success: "#0AC18E"
  warning: "#F5A524"
  warning-bg: "#FEF6E7"
  danger: "#E5484D"
  danger-bg: "#FDECEC"
  info: "#00A6A7"
  focus: "#32FFFF"
  on-accent: "#0B0F0E"
  link: "#007F80"
typography:
  display:
    fontFamily: "var(--font-poppins), Poppins, Montserrat, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 1.6rem + 2.4vw, 3.5rem)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "var(--font-poppins), Poppins, Montserrat, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  title:
    fontFamily: "var(--font-inter), Inter, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "var(--font-inter), Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "var(--font-inter), Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "var(--font-inter), Inter, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.04em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  pill: "999px"
spacing:
  "0": "0px"
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  "10": "40px"
  "12": "48px"
  "16": "64px"
  "20": "80px"
  "24": "96px"
components:
  button-primary:
    backgroundColor: "{colors.cyan-500}"
    textColor: "{colors.on-accent}"
    typography: "body"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.cyan-600}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.cyan-700}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-destructive:
    backgroundColor: "{colors.danger}"
    textColor: "#FFFFFF"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  chip:
    backgroundColor: "{colors.paper-muted}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  tab-selected:
    backgroundColor: "{colors.cyan-500}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.pill}"
    padding: "6px 12px"
---

# Design System: RecurrentPay.Cash

## Overview

**Creative North Star: "The Recurring Current"**

RecurrentPay.Cash is a payments app where money moves in a steady, repeating current and never pools
in someone else's account. The visual system reads like a well-run utility: calm, legible, and precise
about money, with one bright current of color running through it. It is a **techy fintech** brand —
closer to a modern wallet than a bank — trustworthy without being cold, energetic without being flashy.

The mark carries the whole idea in one glyph: a coin/loop ring, a Bitcoin-style **B**, a calendar chip,
and an arrow breaking forward. The palette is that glyph's two-stop gradient (green → cyan) used
sparingly. Most of the screen is paper or near-white with black ink; the gradient is the current that
draws the eye to the one thing that matters on each screen — the amount due, the action to take, or the
state of the subscription.

This is an **Operate** surface first (dashboards, wizards, actions) with a **Persuade** marketing site
in front of it and a **Read** docs surface beside it. Ambition shows as precision and restraint in the
app, and as confident brand-forward composition on the marketing site.

**Key Characteristics:**
- One bright current of color (the green→cyan gradient) on a quiet paper/ink base.
- Money is always legible: exact amounts, clear states, no ambiguity between active, paused (with its
  arrears count), and canceled.
- Role-aware: every screen answers "who am I here — supporter, supportee, or both?"
- Flat, precise surfaces; depth only as a response to state.
- Honest about the machinery: no 0-conf chip, no recover button, no network badge in production — but
  real disclosures where obligations exist.
- Dark mode is a first-class theme, implemented by overriding neutral tokens only.

## Colors

The palette is two brand scales (green and cyan) plus neutrals and a small semantic set. All values
live in the frontmatter; this section assigns roles. The identity assets establish the anchor hues:
**BCH Green** (`green-500`) and **Current Cyan** (`cyan-400`), with **Bright Cyan** (`cyan-300`).
Tokens ship as Tailwind v4 `@theme` variables in `apps/web/app/globals.css`.

### Primary
- **BCH Green** (`green-500`, scale `green-50…900`): the **money/state** hue. Use for the `.Cash`
  wordmark, success/active/confirmed states, and the gradient start. It is **not** the primary action
  color.
- **Current Cyan** (`cyan-400` / `cyan-500`): the **action/interactive** hue and the main differentiator
  from other BCH products. Primary buttons use `cyan-500` with `on-accent` text; links use `cyan-700`
  (light) / `cyan-300` (dark); tabs and selection use cyan. Also the gradient end.
- **Bright Cyan** (`cyan-300`): the `RecurrentPay` wordmark, the focus ring, and the luminous highlight.
  Small accents only (focus glow, live indicator), not large fills.

### Neutral
- **Canvas** (`canvas`): the page background — off-white in light, near-black in dark.
- **Paper** (`paper`): raised surfaces — cards, panels, sheets, the signing sheet.
- **Paper Muted** (`paper-muted`): subtle fills — badges, chips, inset rows, skeleton pulses.
- **Ink** (`ink`): body text and headings.
- **Ink Muted** (`ink-muted`): secondary text, captions, metadata.
- **Ink Subtle** (`ink-subtle`): disabled text, placeholders.
- **Border** (`border`): hairlines, input strokes, dividers.

The surface relationship flips by theme: in light, **paper (white) sits above canvas (off-white)**; in
dark, **paper (#141A18) sits above canvas (#0B0F0E)**. Cards are lighter than the page in both themes —
never "paper = page background," or elevation inverts in dark mode.

### Supporting (semantic, not brand)
- **Success** (`success` = green-500): confirmed / funded / active.
- **Warning** (`warning` on `warning-bg`): paused / dunning / "needs attention".
- **Danger** (`danger` on `danger-bg`): destructive actions (cancel), errors, denied access.
- **Info** (`info`): neutral notices.
- **Focus** (`focus` = bright cyan): the focus ring, drawn as a 2px ring with a canvas ring-offset.

### Dark mode

Dark mode is a `.dark` class on the root; it overrides the **neutral tokens only**. The brand green/cyan
scales are unchanged, so the signature gradient still reads on dark.

| Token | Light | Dark |
|---|---|---|
| `canvas` | `#F6F8F8` | `#0B0F0E` |
| `paper` | `#FFFFFF` | `#141A18` |
| `paper-muted` | `#F6F8F8` | `#1B2422` |
| `ink` | `#0B0F0E` | `#F6F8F8` |
| `ink-muted` | `#4B5563` | `#A7B0AE` |
| `ink-subtle` | `#6B7280` | `#8A9491` |
| `border` | `#E5E9E8` | `#26302D` |
| `warning-bg` | `#FEF6E7` | `#2A2110` |
| `danger-bg` | `#FDECEC` | `#2A1315` |
| `link` | `#007F80` | `#32FFFF` |

The page background uses `canvas`, not `paper`; cards/panels use `paper`. That keeps cards lifted above
the page in both themes instead of collapsing into the background in dark mode. A Light/Dark toggle
(`ThemeToggle`) sits in the navbar and both navbars of the demo shell.

### Named Rules

**The Gradient-Is-the-Mark Rule.** The green→cyan linear gradient (`green-500` → `cyan-400`) is the
brand's signature move. Use it on the logo and on exactly one accent element per screen (a primary CTA,
an active-state bar). Never tint a whole background with it.

**The One-Current Rule.** Color is the point, so use it on ≤10% of any given screen. On a dashboard, the
gradient marks the amount due or the primary action — everything else is ink on paper.

**The Cyan-Action Rule.** Cyan drives interactivity: primary buttons, tabs, links, focus. Green is never
the "click me" color — that keeps us distinct from the sea of green BCH products.

**The Green-Is-State Rule.** Green is reserved for money/state: success, active, funded, paid. A green
element always means "good / flowing", never "press this".

**The State-Is-Color Rule.** Active, paused (with its arrears count), and canceled must be
distinguishable by color *and* label, never by color alone. Green reads as flowing/active; a paused or
lapsed sub is never green.

**The Canceled-Is-Neutral Rule.** Canceled is an expected, terminal outcome, not an error — keep it
neutral (`ink-muted` on `paper`). Red (`danger`) is reserved for destructive actions and actual errors,
so it never means "this subscription was canceled."

**The Dark-Override Rule.** Dark mode swaps the neutral tokens only. Never recolor the brand current or
invert the full palette; the green→cyan gradient is the same current in both themes.

## Typography

**Display Font:** Poppins (self-hosted via `next/font`, fallbacks: Montserrat, system-ui, sans-serif) —
bold geometric/rounded, matching the wordmark character.
**Body Font:** Inter (self-hosted via `next/font`, fallback: system-ui, sans-serif) — neutral, highly
legible UI sans.
**Mono:** the system `ui-monospace`/`SFMono-Regular`/`Menlo` stack, used only for code and technical
identifiers (addresses, `escrow ≥ payable`) inside `.docs-prose` and inline `<code>`.

**Character:** the display voice is geometric and friendly for headlines, the lockup, and the dapp home
title; body text is for clarity in dense money-and-status content. Both families are wired through
CSS variables (`--font-poppins`, `--font-inter`) set on `<html>`, so the token layer and the rendered
type never drift.

### Hierarchy
- **Display** (700, `display`, clamp ~2.25–3.5rem, line-height 1.05, tracking -0.02em): marketing
  headlines, dapp home title, page `<h1>`s.
- **Headline** (600, `headline`, 1.75rem, line-height 1.15, tracking -0.01em): section headers, dialog
  titles.
- **Title** (600, `title`, 1.25rem, line-height 1.3): card titles, plan names, empty-state headlines.
- **Body** (400, `body`, 1rem / `body-sm` 0.875rem, line-height 1.5): descriptions, help copy,
  disclosures. Docs prose caps at 65ch.
- **Label** (600, `label`, 0.75rem, letter-spacing 0.04em): status chips, table labels, captions,
  uppercase section kickers.
- **Numeric:** amounts and balances use tabular figures (`tabular-nums`); the `Amount` component always
  sets them.

### Named Rules

**The Tabular-Money Rule.** Anywhere amounts are compared or stacked (dashboards, receipts, diffs), set
them in tabular figures. Money that shifts width while updating is a trust failure.

## Layout

Dashboard-oriented and card-based, because the primary job is scanning many subscriptions by role.

- **Spacing rhythm:** 4px base, on the `spacing` scale (`1`=4, `2`=8, `3`=12, `4`=16, `6`=24, `8`=32,
  `12`=48, `16`=64). Cards use a `4`–`5` internal rhythm; sections use `6`–`8` between blocks and `8`
  page padding.
- **Containers:** max-width per surface, centered with `px-6`. Dashboard = `max-w-5xl` (1024px);
  channel = `max-w-4xl` (896px); docs/notifications = `max-w-3xl` (768px); marketing uses wider
  full-bleed hero bands with inner containers.
- **Breakpoints:** Tailwind defaults — `sm` 640, `md` 768, `lg` 1024, `xl` 1280. Navigation collapses
  to a hamburger below `md`; card grids go single-column under `sm`, `sm:grid-cols-2`, and
  `xl:grid-cols-3` on dashboards.
- **Shell:** sticky top navbar (wordmark + logo, links, notification bell, theme toggle, wallet/account
  controls). The demo shell adds a "Demo" badge and a network selector. A global BLAZE banner sits above
  everything.
- **Role-aware layout:** the dashboard groups subscriptions by the viewer's role via `Tabs`
  (Supporters / Supportees / Both). A dual-role user can switch without losing context.
- **Wizards:** **Plan creation** (supportee) is off-chain metadata — no wallet, no signing: Terms →
  Preview → Create plan. **Subscribe** (supporter) starts from a plan (asset/mode/terms come from the
  plan), shows the wallet step only if not connected, then Preview → Subscribe → dashboard. Both are
  linear with a visible progress indicator.
- **Cards:** one subscription per card; primary line is amount + period; then the **balance**
  (value + settlement unit, seed hidden). **Future-period coverage** is shown only on **active** subs;
  paused subs show the arrears count instead. Then the state (active / paused / canceled) and the next
  payment time.

## Elevation & Depth

**Flat by default.** Surfaces are flat at rest on the paper background. Depth appears only as a
response to state — a hover on an interactive control, a focus ring on an action, a soft shadow on a
modal or the signing sheet. Hierarchy comes from spacing, weight, and the color current, not stacked
shadows. Cards and inputs carry a 1px `border` hairline instead of a resting shadow.

### Shadow Vocabulary
- **sm** (`shadow-sm`, `0 1px 2px rgba(11,15,14,0.06)`): resting interactive cards, subtle lift.
- **md** (`shadow-md`, `0 4px 16px rgba(11,15,14,0.10)`): hover lift, dropdowns, popovers.
- **lg** (`shadow-lg`, `0 12px 32px rgba(11,15,14,0.16)`): modals, the signing sheet, the card dialog.
- **dialog backdrop:** `rgba(11,15,14,0.5)` behind the native `<dialog>`.

### Named Rules

**The Flat-At-Rest Rule.** Surfaces are flat until the user can act on them. Shadow is a response to
state, never decoration.

**The Hairline-Before-Shadow Rule.** Reach for a 1px `border` first. Shadows are for true overlays
(dialogs, dropdowns) and hover feedback, not for making cards "pop".

## Shapes

- **Rounded, friendly geometry.** The logo's calendar chip and wordmark establish a soft, rounded form
  language. Radius scale: `sm`=8, `md`=12, `lg`=16, `xl`=24, `pill`=999.
- **Cards** use `xl`; **buttons and inputs** use `md`; **chips, tabs, and status pills** use `pill`.
- **The ring is the signature silhouette.** Circular motifs (the coin/loop, live-status dots, avatar
  rings) are on-brand; avoid sharp, angular, "corporate" geometry.
- **Focus is a ring, not an outline.** Focus-visible uses a 2px `focus` ring with a 2px
  `ring-offset-canvas`, so it reads on both themes.

## Components

Implemented by hand-rolled primitives in `apps/web/components/ui/` — preview at `/design` and
`/design/tokens`. No UI framework; icons via `lucide-react` (ISC). Tokens for primitives live in the
frontmatter; the `.impeccable/design.json` sidecar carries full self-contained snippets.

### Buttons
- **Shape:** `md` radius (12px), medium weight, inline-flex with 8px gap for an icon.
- **Sizes:** `sm` 36px / `md` 40px / `lg` 48px tall; horizontal padding 12 / 16 / 24px.
- **Primary:** `cyan-500` fill, `on-accent` text; hover `cyan-600`; loading shows a `Spinner` and sets
  `aria-busy`.
- **Secondary:** `paper` fill, `ink` text, 1px `border`; hover `paper-muted`.
- **Ghost:** transparent, `cyan-700` text (light) / `cyan-300` (dark); hover a faint `cyan-50`
  (light) / `cyan-900/30` (dark).
- **Destructive:** `danger` fill, white text; hover `brightness-95`. Reserved for real destructive
  actions (cancel, remove).
- **Focus / disabled:** 2px `focus` ring with canvas offset; disabled = 50% opacity, no pointer events.
- **Transition:** `transition-colors` only — no transforms on buttons.

### Inputs / Fields
- **Style:** `paper` fill, 1px `border`, `md` radius, 40px tall (`textarea` min 96px), `body` text.
- **Focus:** border shifts to `green-500` with a 2px `focus/50` ring.
- **Error:** `aria-invalid` turns the border `danger` with a `danger/30` ring; the `Field` wrapper shows
  a `danger` helper line. Hint text is `ink-muted`, `body-sm`.
- **Disabled:** 50% opacity, `not-allowed` cursor.

### Cards / Containers
- **Corner Style:** `xl` radius (24px).
- **Background:** `paper` on `canvas`; never `paper-muted` for the card body.
- **Border:** 1px `border` hairline. **Shadow:** `sm` only when interactive (reference Elevation).
- **Internal Padding:** 16–20px (`p-4`/`p-5`).
- **Dashed variant:** `EmptyState` swaps the solid border for a dashed `border` on the same `paper` fill.

### Chips / Status
- **StatusChip:** pill radius, `label` size, pairs color with a text label — Active (`green-50` /
  `green-800`, dark `green-900/40`), Paused (`warning` text on `warning-bg`), Canceled (`border` +
  `ink-muted`). There is no separate "in arrears" state — it is a paused sub with an arrears count.
- **Tabs:** a `pill` container with 1px `border`; the selected tab is `cyan-500` / `on-accent`, others
  are `ink-muted` that darken on hover. Roving tabindex + arrow keys.

### Dialog
- Native `<dialog>` (focus trap, Escape, top layer for free). `lg` = `min(42rem, 100vw-2rem)`, `md` =
  `min(28rem, 100vw-2rem)`; `xl` radius, `paper`, `shadow-lg`, `p-6`. Centered with `m-auto` (the
  Preflight margin reset requires it). Title = `headline`, description = `body-sm` `ink-muted`.

### EmptyState
- Dashed `border` card on `paper`, centered icon in `ink-subtle`, `title` headline, one-line
  `body-sm` description, and a single primary action. Used by every list that can be empty.
- Sub-lists (payment history, notification list) use a plain inline empty line inside their card.
- `FirstRunChecklist` (`components/first-run-checklist.tsx`) is the supportee onboarding card — steps
  with done/pending states and a progress bar, shown on an empty dashboard.

### Amount
- Tabular figures; the value is `font-medium` `ink`, the unit symbol is `ink-muted`. Format per unit:
  BCH 8, tokens/USD 2, XAU 4 decimals.

### Switch
- `ui/switch.tsx`, controlled: pill track (`cyan-500` on, `border` off) with a sliding white knob,
  `role="switch"` + `aria-checked`, 2px `focus` ring. Used by settings and the auto-cancel card.
- Settings (`/settings`): wallet **reconnect / disconnect** (WizardConnect is an HD wallet, so no
  single address is shown), notification alert toggles, and Light / Dark / System appearance. Local-only
  in the demo.

### Toast
- `ui/toast.tsx` (`ToastProvider` in the root layout + `useToast()`): fixed bottom-right
  (bottom-center on mobile), `aria-live="polite"`, auto-dismiss 4s, dismiss button, and kinds
  success / info / warning / error. Wired to copy/share, wallet connect, theme changes, and settings.

### Skeleton
- `paper-muted` blocks with `animate-pulse`, mirroring the final layout (card and plan-card variants).
  Route-level `loading.tsx` uses them.

## Do's and Don'ts

### Do
- **Do** keep the green→cyan gradient as the single current: one accent element per screen.
- **Do** use cyan for primary actions, tabs, and links; reserve green for money/state (active, funded,
  paid). This is the main visual differentiator from other BCH products.
- **Do** state subscription state with a label plus color, and never rely on color alone.
- **Do** use tabular figures for all amounts and align money columns.
- **Do** label every subscription by the viewer's role, and support dual-role switching.
- **Do** show exact amounts in every action preview (reactivate, withdraw, cancel, top-up).
- **Do** treat 0-conf as final — update balances and status immediately with no pending chip.
- **Do** disclose the platform service-key kill switch on the cancel card.
- **Do** keep the covenant as the authority for on-chain terms; channels/plans/benefits are off-chain
  metadata and presented as such.
- **Do** keep cards lifted above the page (`paper` on `canvas`) in both themes.

### Don't
- **Don't** show a network indicator in the **production** app (mainnet only). The **demo** subdomain is
  the single exception — it shows a demo badge and a mainnet/chipnet/testnet selector.
- **Don't** make green the default action color — that blurs the state/action split and matches the
  crowded BCH look we are trying to stand apart from.
- **Don't** add a manual "recover" button; recovery is automatic and the UI only explains it.
- **Don't** show a "0-conf" or "pending confirmation" state, or gate values on block confirmation.
- **Don't** let a plan edit silently change a live subscription's terms — route it through the
  mutual-consent `modify` diff flow.
- **Don't** imply the covenant enforces off-chain policy (benefits, plan visibility, content).
- **Don't** mix assets in copy: one subscription is BCH **or** a stablecoin, never both.
- **Don't** build any "Out of MVP Scope" feature into the design thread: discovery/browse/search,
  content upload/storage/CMS, levels/benefits hierarchy, messages, credits, multi-channel,
  NFT-account/username login, email/Telegram/WhatsApp notifications, platform stats/graphs/export,
  batch operations, XO templates, fiat on-ramp, i18n, trials/coupons/gifting, sub-to-unregistered-
  supportee, FundMe/campaign integration, or a standalone custom-donation flow.
- **Don't** reach for sharp, corporate-angular geometry; the brand is rounded and friendly.
- **Don't** give cards a resting drop shadow or use `paper-muted` as a card body — it collapses
  elevation and inverts in dark mode.