# Opscend V2 design contract

Approved visual references: Repairs overview and Repair Details. Use BuilderKit/Fuse actual components and blocks first; preserve Opscend data and behavior, not the V1 layout. Consult the existing shared components before creating new variants.

- Dark-first, professional: canvas #101113, surface #191A1E, controls #202126, border #303137, text #ECECEF, primary #FF9554 with dark foreground. Semantic success #86C9A6, attention #E7B66C, scheduling #A8B7DB. Reserve orange for primary actions and current milestones.
- Compact buttons and controls, generally 6px radii; use Lucide icons. Interactive links, rows and buttons have pointer cursors; disabled controls do not. Avoid oversized labels, gradients, nested cards and repeated explanatory text.
- Information first, edit on demand. Overview is a glanceable dashboard using real data, not a default edit form. Milestones must reflect actual recorded events. Tabs must justify their existence.
- Shared select panels, not native select popups on redesigned screens. Chevron 16px, centered, 12–16px inset, rotates in place; keyboard interaction and accessible names retained. Reuse shared search/typeahead, filter and pagination components.
- Full-page tables fill the available workspace. Sticky header, independent body scroll, fixed pagination, consistent row heights, no stretched rows. Embedded tables remain content sized.
- Drawers: standard 400px, fixed header/footer, compact body, scroll only when necessary. Put primary action in footer; collapse advanced operations and avoid duplicate close actions.
- Documents: file grid with previews when supported; upload in toolbar. Forms/checklists may open as a drawer from the tab strip. Activity: chronological timeline. Order: financial details integrated into page.
- Mask credentials by default; explicit reveal; spaced numeric PIN and visual 3x3 pattern. Preserve permission checks, status gates, payments, form bindings, API contracts and data.
- Workflow pages: one main forward action, clear step progress, concise live summary, preserve backward navigation and unsaved state. Keep supplier confidence, deposit requirements and validation visible when relevant.
- Review empty/loading/error/disabled states, keyboard navigation, overlay stacking, resizing, and actual workflows. Do not claim compilation or runtime verification unless performed.

### Aligned control rows

Use `ops-control-row` on compact horizontal toolbars and action groups. Inputs, selects and buttons share a 36px outer height, including borders. Icon-only buttons are square; text buttons use content-based widths. Center icons and text vertically. Preserve readable dark-mode select text and existing disabled states. Wrap on narrow screens rather than stretching controls vertically.

## Drawer motion

Right-side drawers slide in (220 ms) and out (180 ms). Backdrops may fade; the drawer does not scale or fade. Respect reduced motion. Use the shared `ops-drawer-enter` and `ops-drawer-leave` classes for conditional panels, or the scoped native-dialog / Material rules in `src/styles/ops-drawer-motion.css`. Do not apply drawer motion to menus, selects, or centered dialogs.
