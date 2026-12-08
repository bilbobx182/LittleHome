# Little House design system

## Product and interface

Little House is a two-person household task board used throughout the week, often on a phone. Keep the interface calm, quick to scan, and focused on the next useful action. Use a compact app shell, clear weekly navigation, a strong today list, a short progress summary, a chronological activity feed, and a Monday-to-Sunday board.

The UI Pro Max product and style searches pointed to a productivity task board with flat design and Swiss-style minimalism. The marketing and demo page patterns from the general generator do not fit this in-app dashboard, so the layout is tailored to the actual household workflow.

## Tokens

| Purpose | Value |
|---|---|
| Page background | `#F7F7F4` |
| Card background | `#FFFFFF` |
| Main text | `#222C29` |
| Secondary text | `#5F6B63` |
| Borders | `#E8EBE7` |
| Household green | `#47765D` |
| Dark green | `#35664D` |
| Green wash | `#EDF4EF` |
| Warm assignment accent | `#875D43` |
| Body and heading | Native system sans-serif stack |

Use the system font stack so the interface stays fast and works without external font services. Prefer borders and whitespace over shadows, gradients, or decorative effects. Use green for completion and active states, and a muted warm accent to identify chores that still need an owner.

## Interaction and accessibility

- Keep keyboard focus visible, label icon-only controls, and expose progress through text as well as color.
- Use touch-sized controls on mobile and preserve native button and select behavior.
- Respect reduced-motion preferences.
- Maintain readable contrast for secondary text and status labels.
- Completed tasks remain visible with their timestamps and original owner; historical weeks are read-only.
- Avoid onboarding, decorative charts, animations, and extra workflow states.
