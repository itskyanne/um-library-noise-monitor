# Developer Documentation Visual Design System

Extracted structural and visual tokens from `https://developers.figma.com/` (inspected across the landing page `/` and documentation layout `/docs/plugins/` at `1440×900`). All proprietary copy, logos, and copyrighted artwork have been excluded.

---

## 1. Color Palette

### Theme Mode Behavior
- **Live Site Default:** Strictly **Light Mode** (`data-theme="light"`), with no user-facing dark/light switch and no `prefers-color-scheme: dark` media query active on the public site.
- **Bundled Dark Mode Tokens:** The underlying stylesheet defines dormant dark-mode palettes for both the documentation framework (`[data-theme="dark"]`) and UI surface tokens (`[data-preferred-theme="dark"]`), documented below so you can support both modes cleanly.

### Light Mode (Active)
| Role | Token / Usage | Hex | RGB / RGBA |
| :--- | :--- | :--- | :--- |
| **Page Background** | Main document canvas | `#FFFFFF` | `rgb(255, 255, 255)` |
| **Elevated / Card Surface** | Cards, popovers, white editorial blocks | `#FFFFFF` | `rgb(255, 255, 255)` |
| **Hero / Highlight Band** | Full-bleed accent hero & quote band | `#24CB71` | `rgb(36, 203, 113)` |
| **Prefooter Accent Band** | Feedback / CTA strip above footer | `#C7B9FF` | `rgb(199, 185, 255)` |
| **Mobile Community Surface** | Mobile (`<=800px`) link grid background | `#CFE2FF` | `rgb(207, 226, 255)` |
| **Footer Surface** | Site footer canvas | `#F5F6F7` | `rgb(245, 246, 247)` |
| **Code Block Surface** | Fenced code blocks (`pre`) | `#F6F8FA` | `rgb(246, 248, 250)` |
| **Inline Code Surface** | Inline `code` chips | `#F6F7F8` | `rgb(246, 247, 248)` |
| **Top Navbar Surface** | Fixed dark top navigation bar | `#242526` | `rgb(36, 37, 38)` |
| **Navbar Dropdown Surface** | Open dropdown menu panel | `#282828` | `rgb(40, 40, 40)` |
| **Navbar Hover / Active Pill** | Active nav item highlight | `#6A6A6A59` | `rgba(106, 106, 106, 0.35)` |
| **Search Trigger Surface** | Pill search input (focus: `#FFFFFF`) | `#EBEDF0` | `rgb(235, 237, 240)` |
| **Primary Text (Landing)** | High-contrast landing headings & body | `#000000` | `rgb(0, 0, 0)` |
| **Primary Text (Docs)** | Documentation body & headings | `#1C1E21` | `rgb(28, 30, 33)` |
| **Secondary / TOC Text** | Table of contents & secondary labels | `#525860` | `rgb(82, 88, 96)` |
| **Muted Text** | Subtle links & table key columns | `#545454` | `rgb(84, 84, 84)` |
| **Sidebar Menu Text** | Default / active sidebar links | `#606770` / `#000000` | `rgb(96, 103, 112)` / `rgb(0, 0, 0)` |
| **Navbar Text** | Inverse text on `#242526` header | `#FFFFFF` | `rgb(255, 255, 255)` |
| **Code Block Text** | Default syntax text / return type | `#393A34` / `#BBB0F5` | `rgb(57, 58, 52)` / `rgb(187, 176, 245)` |
| **Structural Border** | Sidebar right border, TOC, tables | `#DADDE1` | `rgb(218, 221, 225)` |
| **Subtle Divider / Badge** | Property separators & neutral badges | `#EBEBEB` | `rgb(235, 235, 235)` |
| **Inline Code Border** | Hairline outline on inline `code` | `#0000001A` | `rgba(0, 0, 0, 0.10)` |
| **Active Breadcrumb Tint** | Active breadcrumb pill background | `#0000000D` | `rgba(0, 0, 0, 0.05)` |
| **Primary Brand Accent** | Text links, active breadcrumbs, focus | `#5551FF` | `rgb(85, 81, 255)` |
| **Primary CTA Button** | Solid button background / label | `#000000` / `#FFFFFF` | `rgb(0, 0, 0)` / `rgb(255, 255, 255)` |

### Dark Mode (Bundled / Dormant Tokens)
| Role | Docs Framework (`[data-theme="dark"]`) | UI Surface Tokens (`[data-preferred-theme="dark"]`) |
| :--- | :--- | :--- |
| **Page Background** | `#1B1B1D` (`rgb(27, 27, 29)`) | `#2C2C2C` (`rgb(44, 44, 44)`) |
| **Elevated Surface** | `#242526` (`rgb(36, 37, 38)`) | `#1E1E1E` (`rgb(30, 30, 30)`) |
| **Secondary / Tertiary Surface** | `#15172A` (search modal) / `#090A11` (search box) | `#383838` / `#444444` |
| **Primary Text** | `#E3E3E3` (`rgb(227, 227, 227)`) | `#FFFFFF` (`rgb(255, 255, 255)`) |
| **Secondary Text** | `#FFFFFF` / `#7F8497` (muted) | `rgba(255, 255, 255, 0.70)` (`#FFFFFFB2`) |
| **Border / Divider** | `rgba(255, 255, 255, 0.05)` (hover overlay) | `#444444` (`rgb(68, 68, 68)`) |
| **Code Surface / Highlight** | `rgba(255, 255, 255, 0.10)` / `rgba(0, 0, 0, 0.30)` | — |
| **Primary Accent** | `#25C2A0` (`rgb(37, 194, 160)`) | `#0C8CE9` (bg) / `#7CC4F8` (text) |

---

## 2. Typography

### Font Stacks
- **Primary Sans (UI & Editorial):** Geometric Neo-Grotesque sans-serif (`system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif` fallback; loaded weights: `400`, `500`, `700`).
- **Monospace (Code & API Signatures):** `SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace` (or `"Roboto Mono"`).
- **Document Base:** `16px` (`100%`), base line-height `1.65`.

### Type Scale
| Role | Context | Weight | Font Size (Desktop → Mobile) | Line Height | Letter Spacing |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **H1** | Landing Hero | `700` | `64px` (`54px` tablet, `42px` mobile) | `1.00` (`64px`) | `-0.02em` |
| **H1** | Docs Page Title | `700` | `36px` / `2.25rem` (`2rem` `<=996px`) | `1.10` (`39.6px`) | `normal` |
| **H2** | Landing Section | `700` | `36px` (`32px` tablet) | `1.10` (`39.6px`) | `0.01em` |
| **H2** | Docs Section | `700` | `22px` / `1.375rem` (`1.5rem` `<=576px`) | `1.30` (`28.6px`) | `normal` |
| **H3** | Landing Card / Feature | `700` | `22px` | `1.30` (`28.6px`) | `0.01em` |
| **H3** | Docs Subsection | `400` | `20px` / `1.25rem` | `1.30` (`1.50` `<=996px`) | `normal` |
| **H3** | API Property Signature (Mono) | `400` | `20px` / `1.25rem` | `1.25` | `normal` |
| **H4** | Docs Minor Heading | `500` | `16px` / `1rem` | `1.25` (`20px`) | `normal` |
| **Body** | Landing Copy | `400` | `18px` (`16px` mobile) | `1.40` (`25.2px`) | `normal` |
| **Body** | Docs Paragraph | `400` | `16px` / `1rem` | `1.40` (`22.4px`) | `normal` |
| **Footer / Small** | Footer links & small UI | `400` | `14px` / `0.875rem` | `2.00` (footer) | `normal` |
| **Caption / Meta** | Breadcrumbs & TOC links | `400` | `12.8px` / `0.8rem` | `1.65` | `normal` |
| **Micro Label** | TOC Header (`ON THIS PAGE`), Badges | `500` / `400` | `12px` / `0.75rem` | `1.65` | `normal` (uppercase) |
| **Inline Code** | `code` inside prose | `400` | `15.2px` (`95%`) | inherited | `normal` |
| **Code Block** | `pre` / syntax block | `400` | `15.2px` (`95%`) | `1.45` (`22.04px`) | `normal` |

---

## 3. Layout & Grid

### Container Max-Widths
- **Standard Content Container:** `1140px` (`1320px` at `>=1440px`).
- **Docs Enhanced Shell:** `1440px` (`1140px` content + `300px` sidebar).
  - At `1440×900`: main container `~1125px`, inner 12-column grid split `75%` article (`col--9`, `~656px` readable measure) + `25%` right TOC (`col--3`, `~281px`).
- **Landing Section Max-Widths:** Hero header `1290px`, standard alternating sections `1200px`, 3-column feature row `1140px`, centered testimonial band `1000px`, community link list `750px`.

### Header, Sidebar & Sticky Navigation
- **Fixed Top Header:** Height `75px`, horizontal padding `60px`, vertical padding `16px`, `position: fixed; top: 0`.
- **Left Documentation Sidebar:**
  - Desktop width: `300px` (`30px` when collapsed), `border-right: 1px solid #DADDE1`.
  - Sticky viewport wrapper (`position: sticky; top: 0; max-height: 100vh`) with `padding-top: 75px` to clear the fixed navbar and independent vertical scrolling (`overflow-y: auto`, `7px` thin scrollbar).
- **Right Table of Contents (TOC):**
  - Sticky below navbar (`position: sticky; top: 91px` / `calc(75px + 1rem)`), `max-height: calc(100vh - 107px)`, `overflow-y: auto`.

### Section Padding & Column Grids
- **Landing Sections:** Base `72px 32px`; generous feature & quote bands use `120px` vertical padding; community link section uses `80px 0 120px`.
- **Prefooter & Footer:** `32px` (`2rem`) vertical and horizontal padding.
- **Flex / Grid Gaps:**
  - 2-column & 3-column landing rows: `32px` standard gap (`56px` in 3-column feature row, `24px` internal column stack gap).
  - Column max-widths: `554px` (default half), `472px` (hero text), `456px` (medium), `360px` (compact).
  - Multi-column link list: `column-count: 2; column-gap: 64px` (collapses to `1` column at `<=800px`).

### Responsive Breakpoints
| Breakpoint | Behavior |
| :--- | :--- |
| `>= 1440px` | Extra-large container expands from `1140px` to `1320px`. |
| `<= 1150px` | Footer link groups stack into a vertical column. |
| `801px – 1080px` | Tablet landing typography scales (`H1: 54px`, `H2: 32px`), section vertical padding tightens to `72px`. |
| `<= 996px` (`>= 997px` desktop) | Primary docs breakpoint: collapses `300px` left sidebar into drawer, hides desktop navbar links & right TOC, reveals mobile menu button. |
| `<= 800px` | Landing sections stack vertically; reversed alternating rows use `column-reverse`; community links band switches to `#CFE2FF` surface. |
| `<= 768px` | Prefooter & footer stack vertically; search bar collapses shortcut keycaps and placeholder. |
| `<= 730px` | Compact card grids collapse to single column. |
| `<= 576px` | Small-screen docs heading adjustments (`H2: 1.5rem`). |

---

## 4. Component Patterns

### Top Navigation Bar
- Fixed dark bar (`#242526`, `75px` height, `padding: 16px 60px`), subtle bottom shadow (`0 1px 2px 0 rgba(0, 0, 0, 0.1)`).
- Brand title combines bold (`700`) primary word + regular (`400`) secondary word at `18px` in `#FFFFFF`.
- Dropdown triggers include a `16px×16px` chevron that rotates `180deg` on open; dropdown menus use `#282828`, square corners (`border-radius: 0`), full top offset (`top: 100%`), and elevated shadow (`0 5px 40px rgba(0, 0, 0, 0.2)`).
- Pill search trigger: `36px` tall, `border-radius: 40px`, `#EBEDF0` background, `padding: 0 8px`, `20px` icon + keyboard shortcut badges (`border-radius: 3px`).

### Hero & Editorial Feature Cards
- **Hero:** Full-bleed solid vibrant band (`#24CB71`), 2-column split (`472px` copy left + flexible visual right with `min-width: 375px`), bold `64px` H1 (`-0.02em` tracking), `18px` body, and high-contrast solid black CTA.
- **Feature Blocks:** Flat, borderless editorial cards on `#FFFFFF` separated by generous whitespace (`120px` vertical rhythm) rather than boxed card borders; top illustration (`margin-bottom: 32px`), `22px` H3, `18px` body, and either solid black CTA button or `#5551FF` text link.

### Buttons, Links & Interactive Pills
- **Primary CTA Button:** `background: #000000`, `color: #FFFFFF`, `padding: 16px 24px`, `border-radius: 8px`, `font-weight: 700`, `line-height: 1.0`, `border: none`.
- **Compact Utility Button (Prefooter):** `background: #000000`, `color: #FFFFFF`, `padding: 8px 12px`, `border-radius: 8px`, `font-size: 14px`, `font-weight: 700`; lifts `translateY(-2px)` on hover.
- **Breadcrumb Active Pill:** `background: rgba(0, 0, 0, 0.05)`, `color: #5551FF`, `border-radius: 24px` (`1.5rem`), `padding: 0.32rem 0.64rem`.
- **Docs Prev/Next Pagination:** Borderless (`border: none`), `padding: 1rem 0`, transitions to `#5551FF` with underline on hover.

### Border-Radius Scale
| Token | Value | Usage |
| :--- | :--- | :--- |
| `none` | `0px` | Navbar dropdown menus |
| `xs` | `3px` | Keyboard shortcut keycaps |
| `sm` | `4px` (`0.25rem`) | Sidebar menu links, navbar hover pills, property badges |
| `md` | `6.4px` (`0.4rem`) | Code blocks, inline `code`, pagination containers |
| `lg` | `8px` | Primary & utility buttons, interactive chips |
| `xl` | `10px` | Custom thin scrollbars |
| `pill-sm` | `24px` (`1.5rem`) | Active breadcrumb pills |
| `pill` | `40px` | Navbar search trigger |

### Elevation & Box Shadows
- **Low (`shadow-lw`):** `0 1px 2px 0 rgba(0, 0, 0, 0.10)` — fixed navbar, code block containers.
- **Medium (`shadow-md`):** `0 5px 40px rgba(0, 0, 0, 0.20)` — navbar dropdown panels.
- **High (`shadow-tl`):** `0 12px 28px 0 rgba(0, 0, 0, 0.20), 0 2px 4px 0 rgba(0, 0, 0, 0.10)` — modals and floating overlays.

### Transitions & Motion
- **Timing Curve:** `cubic-bezier(0.08, 0.52, 0.52, 1)`
- **Durations:** Fast `200ms` (links, menu items, dropdowns, search trigger, chevron rotation), Slow `400ms` (drawer/layout transitions).
- **Button Micro-Interaction:** `transform: translateY(-2px)` over `200ms`.
- **Accessibility:** All transition durations reset to `0ms` under `@media (prefers-reduced-motion: reduce)`.

---

## 5. Starter CSS Custom Properties (Generic Tokens)

```css
:root {
  /* Surfaces */
  --ds-bg: #ffffff;
  --ds-surface-elevated: #ffffff;
  --ds-surface-subtle: #f5f6f7;
  --ds-surface-code: #f6f8fa;
  --ds-surface-nav: #242526;
  --ds-surface-dropdown: #282828;
  --ds-band-hero: #24cb71;
  --ds-band-prefooter: #c7b9ff;
  --ds-band-mobile-links: #cfe2ff;

  /* Text */
  --ds-text-strong: #000000;
  --ds-text-primary: #1c1e21;
  --ds-text-secondary: #525860;
  --ds-text-muted: #545454;
  --ds-text-inverse: #ffffff;

  /* Borders & Accents */
  --ds-border: #dadde1;
  --ds-border-subtle: #ebebeb;
  --ds-accent: #5551ff;
  --ds-cta-bg: #000000;
  --ds-cta-text: #ffffff;

  /* Typography */
  --ds-font-sans: system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif;
  --ds-font-mono: SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;

  /* Layout */
  --ds-nav-height: 75px;
  --ds-sidebar-width: 300px;
  --ds-container-max: 1140px;
  --ds-container-xl: 1320px;

  /* Radii & Shadows */
  --ds-radius-sm: 4px;
  --ds-radius-md: 6.4px;
  --ds-radius-lg: 8px;
  --ds-radius-pill: 40px;
  --ds-shadow-sm: 0 1px 2px 0 rgba(0, 0, 0, 0.1);
  --ds-shadow-md: 0 5px 40px rgba(0, 0, 0, 0.2);

  /* Motion */
  --ds-ease: cubic-bezier(0.08, 0.52, 0.52, 1);
  --ds-duration-fast: 200ms;
  --ds-duration-slow: 400ms;
}

[data-theme="dark"] {
  --ds-bg: #1b1b1d;
  --ds-surface-elevated: #242526;
  --ds-surface-subtle: #2c2c2c;
  --ds-surface-code: rgba(255, 255, 255, 0.1);
  --ds-text-strong: #ffffff;
  --ds-text-primary: #e3e3e3;
  --ds-text-secondary: rgba(255, 255, 255, 0.7);
  --ds-border: #444444;
  --ds-accent: #25c2a0;
}
```
