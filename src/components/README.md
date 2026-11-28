# Components

The UI is built on the repository's existing **Velzon template** (a Next.js 15 + Tailwind v4 re-implementation of
Themesbrand's Velzon admin theme). We kept its building blocks and replaced its branding, palette and demo content.

| Folder | Contents | Velzon origin |
|---|---|---|
| [layout/](layout/) | `DashboardLayout`, `Sidebar`, `Header`, `Footer`, `PageHeader` | Velzon vertical layout, sidebar, topbar, page-title/breadcrumb — restyled and re-navigated |
| [auth/](auth/) | `AuthShell`, `AuthBrand` | Velzon auth pages — now a two-column branded shell hosting Clerk |
| [ui/](ui/index.tsx) | `Badge`, `StatusBadge`, `Money`, `StatCard`, `ProgressBar`, `EmptyState`, `InsightList`, `Alert` | Velzon `.card` primitives and stat widgets |
| [equb/](equb/) | create form, join form, invite card, payout-order editor, ETB organizer actions, transaction table, chart | new (chart uses the template's `recharts`) |
| [wallet/](wallet/) | `SolanaProvider`, `WalletVerification`, `useEqubProgram`, `SolanaEqubActions` | new |
| [payments/](payments/) | Chapa checkout + status buttons | new |
| [ai/](ai/) | `AssistantChat`, `AiSummaryCard` | new |
| [landing/](landing/) | FAQ accordion | Velzon FAQ accordion |
| [brand/](brand/EqubLogo.tsx) | Equb logo/mark | new (8 seats in a circle; gold seat = this round's recipient) |

Design tokens (`--eq-*`) live in [`src/app/globals.css`](../app/globals.css): deep emerald primary, navy chrome,
warm off-white canvas, restrained gold accent, and one tibeb-inspired (Ethiopian woven trim) border on hero sections.

Accessibility: labelled form controls, `aria-current` navigation, skip link, `role=progressbar` with values, live
regions for async states, visible focus rings, keyboard-operable accordion and reorder buttons.
