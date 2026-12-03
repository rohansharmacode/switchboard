# Style reference: Dub design system (Refero)
Source: https://styles.refero.design/style/b0d80806-b724-4ed1-a1d1-074edd3c9bc9

[![](https://styles.refero.design/refero-logo.svg?dpl=dpl_3vNw5xqs2uW2Lenku5Aif33T6BY8)](https://refero.design/?utm_source=refero_styles&utm_medium=owned&utm_campaign=styles_navigation&utm_content=header_logo)/ [Styles](https://styles.refero.design/)/Dub

![Screenshot of Dub](https://images.refero.design/styles/refero.design/image/50a07e77-0304-40d5-a0f6-8f6eab45fd36.jpg)

PreviewDESIGN.mdTailwind v4CSS VariablesDesign Tokens

![Screenshot of Dub](https://images.refero.design/styles/refero.design/image/50a07e77-0304-40d5-a0f6-8f6eab45fd36.jpg)

# Dub

![](https://images.refero.design/styles/refero.design/image/b29fde94-4985-4b84-9bf0-eb07096925eb.png)

frosted link dashboard on rice paper

Dub's visual system is a quiet, almost editorial SaaS aesthetic — a near-white canvas held together by hairline borders rather than elevation, with dense monochrome typography doing the structural work and one electric blue (#2563eb) doing the talking. Surfaces stay flat and borderless-looking at a glance, but every container carries a 1px #e5e5e5 edge that creates a printed-document feel. The personality comes from a small vocabulary of colored 'feature pill' accents (orange, green, violet) that float above the otherwise neutral palette, and from Satoshi-weight-500 display headlines that read as confident and contemporary without being loud. Components are compact and dense: 8px gaps, 12px card radius, pill-shaped tags at 9999px, and ghost controls instead of heavy filled buttons.

[https://dub.co](https://dub.co/)

## Color Palette

Brand

Copy

Electric Blue

#2563ebPrimary brand color — logo, links, key metric highlights, active states, icon accents. Saturated blue against white gives the system its one moment of visual voltage

Copy

Deep Sapphire

#1e40afPrimary action button background, high-emphasis CTA fill — the single committed action color, used sparingly so it earns attention

Accent

Copy

Soft Mint

#dcfce7Gray outline accent for tags, dividers, and focused UI edges. Use as a supporting accent, not as a status color

Copy

Vivid Green

#16a34aGreen text accent for links, tags, and emphasized short phrases. Use as a supporting accent, not as a status color

Copy

Tangerine

#ea580cOrange text accent for links, tags, and emphasized short phrases.

Copy

Lavender

#7c3aedViolet text accent for links, tags, and emphasized short phrases.

Copy

Conic Spectrum

GradientDecorative gradient — used as full-spectrum conic gradient on brand visuals and logo, never on UI elements

Neutrals

Copy

Primary Action Fill

#000000High-contrast neutral action fill for primary buttons on light surfaces. Use as the primary filled action background

Copy

Midnight Ink

#0a0a0aPrimary button text, high-emphasis buttons, nav text — near-black for maximum contrast

Copy

Charcoal

#171717Body text, button text, default heading color — slightly softer than pure black

Copy

Graphite

#262626Secondary text, icon strokes, subtle UI elements

Copy

Slate

#404040Tertiary text, nav hover states, subdued iconography

Copy

Steel

#525252Muted body text, helper text, less-prominent labels

Copy

Fog

#737373Placeholder text, disabled states, link text in rest state

Copy

Silver

#a3a3a3Disabled iconography, decorative strokes, very light dividers

Copy

Pebble

#c8c8c8Medium-contrast borders, control outlines, and structural separators. Do not promote it to the primary CTA color

Copy

Smoke

#d4d4d4Stronger borders for emphasis containers and secondary button outlines

Copy

Ash

#e5e5e5Hairline borders on cards, inputs, and dividers — the structural line that holds the system together

Copy

Paper Mist

#f5f5f5Subtle alt-surface for nested cards, secondary panels, and hover fills

Copy

Canvas White

#ffffffPage background, card surfaces, popover panels — the absolute base of every screen

## Typography

Type Scale

Major Second (1.125) from 14px base

display48px · 500 · 1

The quick brown fox jumps

heading-lg36px · 500 · 1.11

The quick brown fox jumps

heading30px · 400 · 1.38

The quick brown fox jumps

24px24px · 400 · 1.33

The quick brown fox jumps

24px24px · 500 · 1.33

The quick brown fox jumps

subheading20px · 500 · 1.4

The quick brown fox jumps

body-xl18px · 400 · 1.56

The quick brown fox jumps

16px16px · 400 · 1.5

The quick brown fox jumps

Show all 22 steps

Fonts

DisplaySatoshi

Weight500

Sizes36px, 40px, 48px

Line height1.0–1.11

Letter spacingnormal

FallbackInter (weight 500, letter-spacing -0.02em) or General Sans

Display headings — used only at 36–48px for hero and section titles. Weight 500 (medium, not bold) is the signature: headings feel confident and modern but never shout. Satoshi's geometric proportions give the type a slightly editorial, contemporary feel that Inter body text can't replicate.

DisplayInter

Weight400, 500, 600

Sizes8–30px · 11 values

Line height1.33–1.56

FallbackInter (native)

Body, UI labels, navigation, subheadings, small headings. Inter is the workhorse — handles everything from 11px micro-labels to 30px secondary headlines. Weight 400 is default body, 500 for emphasis and button labels, 600 reserved for important UI labels. The 16px size at lineHeight 1.5 is the most frequent single step (1220 occurrences), confirming 16px as the canonical body size.

CodeGeist Mono

Weight400, 500

Sizes12px, 14px, 24px

Line height1.0–1.43

FallbackJetBrains Mono or IBM Plex Mono

Code snippets, technical metadata, inline monospace tokens. Used at 12–14px in code blocks and 24px for large code display elements. Provides the developer-tool credibility that matches Dub's product positioning.

## Spacing & Shape

Spacing

| Purpose | Value | Preview |
| --- | --- | --- |
| Density | compact |  |
| Base unit | 4px |  |
| Max width | 1200px |  |
| Section gap | 64px |  |
| Card padding | 16px |  |
| Element gap | 8px |  |

Border Radius

| Element | Value | Preview |
| --- | --- | --- |
| inputs | 6px |  |
| buttons | 8px |  |
| cards | 12px |  |
| largeCards | 16px |  |

Elevation

Primary buttons

Elevated cards

Feature showcase cards

Product mockup frames

## Guidelines

Do

- Use #e5e5e5 for all container borders — 1px solid is the default structural line, not shadows
- Reserve #1e40af (Deep Sapphire) for exactly one primary action per surface — never use it decoratively
- Use Satoshi weight 500 at 36–48px for display headlines; switch to Inter for everything 30px and below
- Use 9999px radius for all tags, badges, and pill-shaped indicators; 8px for buttons; 12px for cards; 16px for large feature cards
- Use 16px as the canonical body text size with lineHeight 1.5; drop to 14px for dense data and 11–12px for micro-labels
- Apply the soft tint palette (#dcfce7 mint, #dbeaff blue, light yellow) to small badge backgrounds and feature highlights — not to large surfaces
- Keep imagery as product UI mockups and desaturated logos; avoid stock photography and decorative illustrations

Don't

- Don't use heavy drop shadows for card elevation — the system relies on 1px borders, not depth, to define containers
- Don't use pure black (#000000) for body text — use #171717 or #0a0a0a for slightly softer contrast
- Don't apply the Electric Blue (#2563eb) to large background fills — it's a highlight color, not a surface color
- Don't use multiple chromatic colors on a single component — each pill or feature tag gets exactly one accent
- Don't use Satoshi at body sizes — Satoshi is display-only (36px+); Inter handles everything below 30px
- Don't use radii outside the defined vocabulary (9999px, 16px, 12px, 8px, 6px) — ad-hoc rounding breaks the system's rhythm
- Don't use color for decorative gradients on UI elements — the conic spectrum gradient is reserved for the logo and brand visuals only

## Give your AI  design taste

Better layouts, clearer flows, more thoughtful details. Give your AI real products to learn from.

[Connect toyour AI (opens in a new tab)](https://refero.design/mcp?utm_source=refero_styles&utm_medium=owned&utm_campaign=mcp&utm_content=style_detail_banner&utm_style_id=b0d80806-b724-4ed1-a1d1-074edd3c9bc9)

Claude, ChatGPT, Cursor, Codex & more

## More like this

[![Dub Links](https://images.refero.design/styles/refero.design/image/90a214b1-3ebb-41b4-8e9c-f1f1757b6448.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://dub.sh&size=128)\\
\\
**Dub Links** \\
\\
warm sunrise over monochrome…](https://styles.refero.design/style/7bbbf1bc-e375-4200-8d71-e373a3c78654)[![Dock](https://images.refero.design/styles/refero.design/image/6ec2be74-0cb4-4263-ba81-4d54a8fd27ac.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://dock.us&size=128)\\
\\
**Dock** \\
\\
Sunlit cream paper, cobalt pulse](https://styles.refero.design/style/d7fb1721-1878-4cbb-a24b-051800557c75)[![Depot](https://images.refero.design/styles/refero.design/image/15f1ed9f-ca83-4d40-8f64-ed515904ffa1.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://depot.dev&size=128)\\
\\
**Depot** \\
\\
Dark server-rack terminal. A…](https://styles.refero.design/style/f4636c5b-1342-48b2-b9b1-a82e2182440e)[![Ventriloc](https://images.refero.design/styles/refero.design/image/b67fcb00-4cc2-4e53-85c1-7e91cbd26a46.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/6038e015-c231-4e82-8534-897560584d1f.png)\\
\\
**Ventriloc** \\
\\
Editorial data observatory on warm…](https://styles.refero.design/style/f99aca3e-5289-4595-a7cc-77a72052f4b8)[![ClickUp™](https://images.refero.design/styles/refero.design/image/23ae234d-8b00-4be8-baf6-ff5cab8f9f83.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/8e173827-04d4-49aa-bfcb-4c435511d6ee.png)\\
\\
**ClickUp™** \\
\\
Hardworking dashboard on white…](https://styles.refero.design/style/efcb73cb-b84a-4ae7-9a2b-e1116f79f130)[![Clearbit](https://images.refero.design/styles/refero.design/image/eadc3226-ebf2-4d58-938c-19a4b3cd52a0.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/0cddfa29-aa82-41ac-a691-20bda6c05aee.png)\\
\\
**Clearbit** \\
\\
data observatory on cloud paper —…](https://styles.refero.design/style/6221ba67-26e7-4657-91b7-efd77cbb1f12)[![Visitors](https://images.refero.design/styles/refero.design/image/7a2ba0f1-3637-4c5a-95c7-42fb7c3f033b.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://visitors.now&size=128)\\
\\
**Visitors** \\
\\
white engineering blueprint](https://styles.refero.design/style/e7876363-181a-44a9-9e5c-2255cf98aea5)[![Lightdash](https://images.refero.design/styles/refero.design/image/879c706e-7080-4b64-9c0d-9536a0a685f7.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://lightdash.com&size=128)\\
\\
**Lightdash** \\
\\
violet pixel-grid on drafting paper](https://styles.refero.design/style/d0f65d12-a8e6-4631-99f7-bb7cdcd5b6c5)[![Relate](https://images.refero.design/styles/refero.design/image/6e93d19c-cc90-4335-bc88-afa1a2541ffc.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://relate.so&size=128)\\
\\
**Relate** \\
\\
cool dawn over product canvas](https://styles.refero.design/style/337ade6a-4bae-49ba-b4aa-8994ac805a81)[![Sauce Labs](https://images.refero.design/styles/refero.design/image/53108e2b-3867-4fcb-9d35-3cf7b05b7cc5.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/eea5cbbd-2fb9-4578-8ca0-6d69e4ab830a.png)\\
\\
**Sauce Labs** \\
\\
Neon-lit command center on…](https://styles.refero.design/style/d271a6c4-942f-4abf-a3de-66795f15f031)[![Moving Parts](https://images.refero.design/styles/refero.design/image/710d92d9-8f15-4235-b2e5-7cfc6da3905c.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://movingparts.io&size=128)\\
\\
**Moving Parts** \\
\\
Electric blueprint on matte paper…](https://styles.refero.design/style/fb459c9d-c089-4d0b-b5b0-d147b1c4ebd7)[![7shifts](https://images.refero.design/styles/refero.design/image/88868d25-5617-4d17-a66b-0a2c2e1e557f.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://7shifts.com&size=128)\\
\\
**7shifts** \\
\\
warm diner counter with neon chalk…](https://styles.refero.design/style/736830b5-90b1-47b0-99dd-d79454a0d22a)[![Raycast](https://images.refero.design/styles/refero.design/image/d6ce6b8e-33c9-4025-9f78-e2f1ca55bee8.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://raycast.com&size=128)\\
\\
**Raycast** \\
\\
Midnight command center, coral neon](https://styles.refero.design/style/3b6a17f0-3bdf-418c-a95e-0b89e5a8b2f8)[![Ameba](https://images.refero.design/styles/refero.design/image/d40fc325-64f6-4898-be3c-ac77ae247296.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/346a383f-0a72-4aa4-89c5-150e52a0b91a.png)\\
\\
**Ameba** \\
\\
Midnight control room — electric…](https://styles.refero.design/style/371df039-a090-402b-b2e4-21ab38e07625)[![Reworkd](https://images.refero.design/styles/refero.design/image/e8fcb892-8663-4a18-86c9-10868c406252.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/f0c74157-3788-4d02-a80f-d2e342699932.png)\\
\\
**Reworkd** \\
\\
Soft daylight over a product…](https://styles.refero.design/style/95913740-3ff7-45ec-a05b-4acf040850a0)[![Default](https://images.refero.design/styles/refero.design/image/38addea5-afe5-4cdd-804e-384cbf72c359.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/3853782f-bc2f-4c19-846a-fa5ef09290fa.png)\\
\\
**Default** \\
\\
Mission control behind frosted…](https://styles.refero.design/style/eeeb6ac9-fc07-4965-935a-e1989ed831f1)[![Podscan.fm](https://images.refero.design/styles/refero.design/image/ff6ea9f0-4f23-4584-b403-1f5fb1cde095.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://podscan.fm&size=128)\\
\\
**Podscan.fm** \\
\\
Green-lit podcast radar on white…](https://styles.refero.design/style/542d4d5c-fd8f-4a8b-a4f7-4694728f7e12)[![Buddy](https://images.refero.design/styles/refero.design/image/e434dd9e-a78a-4a59-aabb-90e65ffbeab5.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://buddy.works&size=128)\\
\\
**Buddy** \\
\\
Engineering blueprint on graph…](https://styles.refero.design/style/1329b661-39d8-4f0b-a12a-11ed13671ccb)[![Panxo](https://images.refero.design/styles/refero.design/image/51bbf32c-9f6b-415e-9143-381bb8c7fd47.jpg)\\
\\
![](https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://panxo.com&size=128)\\
\\
**Panxo** \\
\\
Data terminal in warm ink — every…](https://styles.refero.design/style/8b5cfe6d-a2bd-4edb-854e-9185cec46c09)[![Lottielab](https://images.refero.design/styles/refero.design/image/7a85725c-16e0-4999-8690-e29dbc9168eb.jpg)\\
\\
![](https://images.refero.design/styles/refero.design/image/d16ce3a9-b1c1-4df7-9bb6-878368886e7a.png)\\
\\
**Lottielab** \\
\\
Animation studio on bright paper](https://styles.refero.design/style/1f782141-d407-4c27-8cee-2246720a9f42)

DESIGN.mdTailwind v4CSS VariablesDesign Tokens

CompactExtended

Copy.md

[Connect toyour AI](https://refero.design/mcp?utm_source=refero_styles&utm_medium=owned&utm_campaign=mcp&utm_content=style_detail_export_desktop_action&utm_style_id=b0d80806-b724-4ed1-a1d1-074edd3c9bc9&utm_format=design-md)

````
# Dub — Style Reference
> frosted link dashboard on rice paper

**Theme:** light

Source measurements are normalized; roles and recommendations are interpreted. Font summary lists are independent, not paired by position. HTML examples are reconstructions, not source components.

Dub's visual system is a quiet, almost editorial SaaS aesthetic — a near-white canvas held together by hairline borders rather than elevation, with dense monochrome typography doing the structural work and one electric blue (#2563eb) doing the talking. Surfaces stay flat and borderless-looking at a glance, but every container carries a 1px #e5e5e5 edge that creates a printed-document feel. The personality comes from a small vocabulary of colored 'feature pill' accents (orange, green, violet) that float above the otherwise neutral palette, and from Satoshi-weight-500 display headlines that read as confident and contemporary without being loud. Components are compact and dense: 8px gaps, 12px card radius, pill-shaped tags at 9999px, and ghost controls instead of heavy filled buttons.

## Tokens — Colors

| Name | Value | Token | Role |
|------|-------|-------|------|
| Canvas White | `#ffffff` | `--color-canvas-white` | Page background, card surfaces, popover panels — the absolute base of every screen |
| Paper Mist | `#f5f5f5` | `--color-paper-mist` | Subtle alt-surface for nested cards, secondary panels, and hover fills |
| Ash | `#e5e5e5` | `--color-ash` | Hairline borders on cards, inputs, and dividers — the structural line that holds the system together |
| Smoke | `#d4d4d4` | `--color-smoke` | Stronger borders for emphasis containers and secondary button outlines |
| Pebble | `#c8c8c8` | `--color-pebble` | Medium-contrast borders, control outlines, and structural separators. Do not promote it to the primary CTA color |
| Midnight Ink | `#0a0a0a` | `--color-midnight-ink` | Primary button text, high-emphasis buttons, nav text — near-black for maximum contrast |
| Charcoal | `#171717` | `--color-charcoal` | Body text, button text, default heading color — slightly softer than pure black |
| Graphite | `#262626` | `--color-graphite` | Secondary text, icon strokes, subtle UI elements |
| Slate | `#404040` | `--color-slate` | Tertiary text, nav hover states, subdued iconography |
| Steel | `#525252` | `--color-steel` | Muted body text, helper text, less-prominent labels |
| Fog | `#737373` | `--color-fog` | Placeholder text, disabled states, link text in rest state |
| Silver | `#a3a3a3` | `--color-silver` | Disabled iconography, decorative strokes, very light dividers |
| Electric Blue | `#2563eb` | `--color-electric-blue` | Primary brand color — logo, links, key metric highlights, active states, icon accents. Saturated blue against white gives the system its one moment of visual voltage |
| Deep Sapphire | `#1e40af` | `--color-deep-sapphire` | Primary action button background, high-emphasis CTA fill — the single committed action color, used sparingly so it earns attention |
| Soft Mint | `#dcfce7` | `--color-soft-mint` | Gray outline accent for tags, dividers, and focused UI edges. Use as a supporting accent, not as a status color |
| Vivid Green | `#16a34a` | `--color-vivid-green` | Green text accent for links, tags, and emphasized short phrases. Use as a supporting accent, not as a status color |
| Tangerine | `#ea580c` | `--color-tangerine` | Orange text accent for links, tags, and emphasized short phrases. |
| Lavender | `#7c3aed` | `--color-lavender` | Violet text accent for links, tags, and emphasized short phrases. |
| Conic Spectrum | `conic-gradient(from -81deg, #ff0000, #eab308 99deg, #5cff80 162deg, #00fff9 216deg, #3a8bfd 288deg, #855afc)` | `--color-conic-spectrum` | Decorative gradient — used as full-spectrum conic gradient on brand visuals and logo, never on UI elements |
| Primary Action Fill | `#000000` | `--color-primary-action-fill` | High-contrast neutral action fill for primary buttons on light surfaces. Use as the primary filled action background |

## Tokens — Typography

### Satoshi — Display headings — used only at 36–48px for hero and section titles. Weight 500 (medium, not bold) is the signature: headings feel confident and modern but never shout. Satoshi's geometric proportions give the type a slightly editorial, contemporary feel that Inter body text can't replicate. · `--font-satoshi`
- **Substitute:** Inter (weight 500, letter-spacing -0.02em) or General Sans
- **Weights:** 500
- **Sizes:** 36px, 40px, 48px
- **Line height:** 1.0–1.11
- **Letter spacing:** normal
- **Role:** Display headings — used only at 36–48px for hero and section titles. Weight 500 (medium, not bold) is the signature: headings feel confident and modern but never shout. Satoshi's geometric proportions give the type a slightly editorial, contemporary feel that Inter body text can't replicate.

### Inter — Body, UI labels, navigation, subheadings, small headings. Inter is the workhorse — handles everything from 11px micro-labels to 30px secondary headlines. Weight 400 is default body, 500 for emphasis and button labels, 600 reserved for important UI labels. The 16px size at lineHeight 1.5 is the most frequent single step (1220 occurrences), confirming 16px as the canonical body size. · `--font-inter`
- **Substitute:** Inter (native)
- **Weights:** 400, 500, 600
- **Sizes:** 8px, 10px, 11px, 12px, 13px, 14px, 16px, 18px, 20px, 24px, 30px
- **Line height:** 1.33–1.56
- **Role:** Body, UI labels, navigation, subheadings, small headings. Inter is the workhorse — handles everything from 11px micro-labels to 30px secondary headlines. Weight 400 is default body, 500 for emphasis and button labels, 600 reserved for important UI labels. The 16px size at lineHeight 1.5 is the most frequent single step (1220 occurrences), confirming 16px as the canonical body size.

### Geist Mono — Code snippets, technical metadata, inline monospace tokens. Used at 12–14px in code blocks and 24px for large code display elements. Provides the developer-tool credibility that matches Dub's product positioning. · `--font-geist-mono`
- **Substitute:** JetBrains Mono or IBM Plex Mono
- **Weights:** 400, 500
- **Sizes:** 12px, 14px, 24px
- **Line height:** 1.0–1.43
- **Role:** Code snippets, technical metadata, inline monospace tokens. Used at 12–14px in code blocks and 24px for large code display elements. Provides the developer-tool credibility that matches Dub's product positioning.

### Type Scale

| Role | Family | Weight | Size | Line Height | Letter Spacing | Token |
|------|--------|--------|------|-------------|----------------|-------|
| caption | — | — | 11px | 1.5 | — | `--text-caption` |
| body | — | — | 14px | 1.43 | — | `--text-body` |
| body-lg | — | — | 16px | 1.5 | — | `--text-body-lg` |
| body-xl | — | — | 18px | 1.56 | — | `--text-body-xl` |
| subheading | — | — | 20px | 1.4 | — | `--text-subheading` |
| heading-sm | — | — | 24px | 1.33 | — | `--text-heading-sm` |
| heading | — | — | 30px | 1.38 | — | `--text-heading` |
| heading-lg | — | — | 36px | 1.11 | — | `--text-heading-lg` |
| display | — | — | 48px | 1 | — | `--text-display` |

## Tokens — Spacing & Shapes

**Base unit:** 4px

**Density:** compact

### Spacing Scale

| Name | Value | Token |
|------|-------|-------|
| 4 | 4px | `--spacing-4` |
| 8 | 8px | `--spacing-8` |
| 12 | 12px | `--spacing-12` |
| 16 | 16px | `--spacing-16` |
| 20 | 20px | `--spacing-20` |
| 24 | 24px | `--spacing-24` |
| 28 | 28px | `--spacing-28` |
| 32 | 32px | `--spacing-32` |
| 36 | 36px | `--spacing-36` |
| 40 | 40px | `--spacing-40` |
| 48 | 48px | `--spacing-48` |
| 56 | 56px | `--spacing-56` |
| 64 | 64px | `--spacing-64` |
| 80 | 80px | `--spacing-80` |
| 96 | 96px | `--spacing-96` |
| 112 | 112px | `--spacing-112` |

### Border Radius

| Element | Value |
|---------|-------|
| tags | 9999px |
| cards | 12px |
| inputs | 6px |
| buttons | 8px |
| largeCards | 16px |

### Shadows

| Name | Value | Token |
|------|-------|-------|
| subtle | `rgba(0, 0, 0, 0.05) 0px 1px 2px 0px` | `--shadow-subtle` |
| sm | `rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.1) 0...` | `--shadow-sm` |
| sm-2 | `rgba(0, 0, 0, 0.2) 0px 2px 6px 0px inset` | `--shadow-sm-2` |
| subtle-2 | `rgba(0, 0, 0, 0.1) 0px 0px 0px 4px` | `--shadow-subtle-2` |
| md | `rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.1)...` | `--shadow-md` |
| lg | `rgba(0, 0, 0, 0.09) 0px 20px 20px 0px` | `--shadow-lg` |
| subtle-3 | `rgb(255, 255, 255) 0px 0px 0px 3px, rgb(0, 0, 0) 0px 0px ...` | `--shadow-subtle-3` |

### Layout

- **Page max-width:** 1200px
- **Section gap:** 64px
- **Card padding:** 16px
- **Element gap:** 8px

## Components

### Ghost Nav Button
**Role:** Navigation bar item

Transparent background, #171717 text, 9999px radius, no border, 16px horizontal padding. Used for top-level nav items like Product, Solutions, Resources, Enterprise. No visible border until hover.

### Outlined Nav Button
**Role:** Secondary nav action (Log in)

White background (#ffffff), #171717 text, 1px #e5e5e5 border, 8px radius, 16px horizontal padding. Compact and quiet — the 'I'm here but I don't need to be seen' variant.

### Filled Dark CTA
**Role:** Primary action button (Sign up)

Near-black background (#0a0a0a or #171717), white text, 8px radius, 16px horizontal padding. The committed action — used once per surface for the primary conversion goal.

### Outlined Action Button
**Role:** Secondary or utility action (Learn more, View invoices)

White background, #171717 text, 1px #e5e5e5 border, 8px radius, 12px vertical / 16px horizontal padding. The workhorse button — used for most non-primary actions throughout the UI.

### Pill Feature Tag
**Role:** Feature category indicator in hero and nav

Transparent or white background, small colored icon (orange/violet/green emoji-style glyph), #171717 label text, 9999px radius, 12px vertical / 16px horizontal padding. These floating pills (Affiliate Programs, Conversion Analytics, Short Links) are the system's signature decorative element.

### Pill Badge
**Role:** Status, count, or label indicator

Transparent or white background, #0a0a0a text, 9999px radius, minimal padding. Used for small notification dots, version labels, and category markers.

### Dashboard Card
**Role:** Primary product surface container

White background (#ffffff), 1px #e5e5e5 border, 12px radius, 8px internal padding. The most frequent component (57 variants) — flat, border-defined, no shadow. Rely on borders and spacing for visual structure, not elevation.

### Elevated Feature Card
**Role:** Showcase or feature card with depth

White background, 16px radius, 16px padding, subtle box-shadow: rgba(0,0,0,0.1) 0px 0px 0px 4px ring effect. Used sparingly to lift hero product mockups and featured content above surrounding flat cards.

### Muted Alt Card
**Role:** Secondary panel or grouped content surface

Light gray background (#fafafa), 16px radius, 16px padding, no border. Provides tonal contrast when nesting content inside a white card or on the white canvas.

### Dashboard Table Row
**Role:** Data table body row

Transparent or white background, 1px #e5e5e5 bottom border, 16px row height, 14–16px text. Minimal vertical density — rows breathe with generous padding for scannability.

### Status Badge (Pending/Completed)
**Role:** Row-level state indicator in tables

Tinted background (soft mint #dcfce7 for completed, light yellow/orange wash for pending), small colored dot icon, dark text, pill radius (9999px), 6px vertical / 10px horizontal padding. Compact inline state communication.

### Sidebar Nav Item
**Role:** Dashboard sidebar navigation

Transparent or light blue (#dbeaff) active background, 8px radius, #171717 text, 12px vertical / 8px horizontal padding. Active state uses a soft chromatic fill rather than a bold left-border indicator.

### Input Field
**Role:** Form input, search, URL field

White background, #111827 text, 1px #000000 border (distinctive — inputs use near-black border instead of #e5e5e5 for emphasis), 6px radius, 8px vertical / 12px horizontal padding. The black border is a signature: inputs feel important, not optional.

### Logo Cloud Item
**Role:** Customer/social proof logo display

Transparent background, grayscale (#262626 to #737373) wordmark, no border, centered in grid cell. Logos desaturated to harmonize with monochrome palette — color appears only in active or interactive states.

### Product Mockup Container
**Role:** Hero screenshot or dashboard preview frame

White background, 16px top-left/top-right radius (asymmetric — bottom is flush), subtle 4px outer ring shadow for depth. Container is a window into the product, not a framed picture — it sits on the canvas like a floating panel.

## Do's and Don'ts

### Do
- Use #e5e5e5 for all container borders — 1px solid is the default structural line, not shadows
- Reserve #1e40af (Deep Sapphire) for exactly one primary action per surface — never use it decoratively
- Use Satoshi weight 500 at 36–48px for display headlines; switch to Inter for everything 30px and below
- Use 9999px radius for all tags, badges, and pill-shaped indicators; 8px for buttons; 12px for cards; 16px for large feature cards
- Use 16px as the canonical body text size with lineHeight 1.5; drop to 14px for dense data and 11–12px for micro-labels
- Apply the soft tint palette (#dcfce7 mint, #dbeaff blue, light yellow) to small badge backgrounds and feature highlights — not to large surfaces
- Keep imagery as product UI mockups and desaturated logos; avoid stock photography and decorative illustrations

### Don't
- Don't use heavy drop shadows for card elevation — the system relies on 1px borders, not depth, to define containers
- Don't use pure black (#000000) for body text — use #171717 or #0a0a0a for slightly softer contrast
- Don't apply the Electric Blue (#2563eb) to large background fills — it's a highlight color, not a surface color
- Don't use multiple chromatic colors on a single component — each pill or feature tag gets exactly one accent
- Don't use Satoshi at body sizes — Satoshi is display-only (36px+); Inter handles everything below 30px
- Don't use radii outside the defined vocabulary (9999px, 16px, 12px, 8px, 6px) — ad-hoc rounding breaks the system's rhythm
- Don't use color for decorative gradients on UI elements — the conic spectrum gradient is reserved for the logo and brand visuals only

## Surfaces

| Level | Name | Value | Purpose |
|-------|------|-------|---------|
| 0 | Canvas | `#ffffff` | Page background — the base layer, always pure white |
| 1 | Paper | `#f5f5f5` | Alt-section backgrounds, nested panel surfaces, subtle hover fills |
| 2 | Card | `#ffffff` | Product cards, dashboard surfaces, popovers — white-on-white separated by 1px #e5e5e5 border |
| 3 | Tinted Accent | `#dcfce7` | Decorative wash for feature highlights and 'new' badges |

## Elevation

- **Primary buttons:** `rgba(0, 0, 0, 0.05) 0px 1px 2px 0px`
- **Elevated cards:** `rgba(0, 0, 0, 0.1) 0px 0px 0px 4px`
- **Feature showcase cards:** `rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.1) 0px 4px 6px -4px`
- **Product mockup frames:** `rgba(0, 0, 0, 0.1) 0px 0px 0px 4px`

## Imagery

Imagery is product-first, not lifestyle. The hero centers a large dashboard screenshot — a real product mockup with sidebar nav, data table, and floating UI elements — presented as a flat panel on the white canvas. Customer logos appear in a desaturated grayscale grid (beehiv, superpower, Chatbase, etc.) for social proof, stripped of color so the page's single blue accent stays dominant. Floating partner cards (small profile + revenue/payout tiles) drift around editorial text blocks in the lower section, giving a sense of depth without using shadows on the text itself. The dotted grid background pattern is a signature: a fine array of small dots at very low opacity creates texture and a sense of a design system / blueprint surface, reinforcing the 'modern link attribution platform' positioning. Iconography is small, outlined-to-filled, and uses the accent palette (orange tangerine, violet lavender, green mint) for feature tags. No photography, no illustrations, no 3D — the product UI IS the visual language.

## Layout

The page follows a centered, max-width contained model at approximately 1200px. The hero is a centered text stack with three floating feature pills (Affiliate Programs, Conversion Analytics, Short Links) arranged horizontally above a large product mockup. Sections stack vertically with consistent 64px gaps, alternating between white canvas and the #f5f5f5 paper mist for tonal separation. The lower section uses a z-pattern: editorial text centered in the middle third, with floating UI cards anchored at the left and right margins, creating an asymmetric, magazine-like rhythm. The logo cloud is a simple 5×2 grid centered on the page. Navigation is a minimal top bar — logo left, nav center, two-button cluster (ghost Log in + filled Sign up) right — with no sticky or mega-menu behavior. The dashboard mockup in the hero shows a classic 2-column app shell: fixed sidebar (240px-ish) + content area, establishing the product's information density for visitors before they scroll.

## Agent Prompt Guide

## Quick Color Reference
- Text primary: #171717
- Text muted: #737373
- Background: #ffffff
- Surface alt: #f5f5f5
- Border: #e5e5e5
- Accent: #2563eb
- primary action: #000000 (filled action)

## Example Component Prompts
1. **Hero Feature Pill**: Transparent background, 9999px radius, 8px vertical / 16px horizontal padding. Small colored emoji-style icon (orange tangerine #ea580c for 'Short Links', violet #7c3aed for 'Conversion Analytics', green #16a34a for 'Affiliate Programs') + 14px Inter weight 500 #171717 label. No border.

2. **Dashboard Card**: White (#ffffff) background, 1px #e5e5e5 border, 12px radius, 16px padding. Content inside uses 14–16px Inter weight 400 #171717. No shadow — borders define the container.

3. Create a Primary Action Button: #000000 background, #ffffff text, 9999px radius, compact pill padding. Use this filled treatment for the main CTA.

4. **Outlined Action Button**: White (#ffffff) background, #171717 text, 1px #e5e5e5 border, 8px radius, 6px vertical / 12px horizontal padding. 14px Inter weight 500. Use for secondary actions like 'Learn more' or 'View invoices'.

5. **Display Headline**: Satoshi weight 500, 48px, lineHeight 1.0, color #171717. No letter-spacing adjustment. Use only for the largest hero and section titles — switch to Inter for anything 30px or below.

## Border-First Elevation Philosophy

Dub deliberately uses 1px borders over shadows as the primary container-defining mechanism. The base border color is #e5e5e5 at 1px solid — used 1942 times across the system, making it the most deployed visual element. Shadows are reserved for three specific cases: (1) a barely-there 1px lift on primary buttons (rgba(0,0,0,0.05) 0px 1px 2px), (2) a 4px outer ring on elevated feature cards and product mockups to create a 'floating panel' effect, and (3) the layered 10px/4px shadow stack on hero showcase elements. The philosophy: borders create a printed-document clarity that's better for information-dense SaaS UIs, while shadows are saved for moments that need to truly pop off the page. This is the opposite of Material Design's shadow-heavy approach.

## Pill Architecture

The 9999px radius is deployed 367 times — the second most common radius token. It's used for: feature category tags, status badges, notification dots, partner avatars, and pill-shaped nav elements. Combined with the 8px and 12px radii for buttons and cards, the system has a clear three-tier radius vocabulary: pills (9999px) for tags and badges, medium (8–12px) for buttons and cards, large (16px) for feature surfaces. This tight radius discipline is a key part of what makes the design feel intentional and cohesive.

## Similar Brands

- **Linear** — Same light-canvas + monochrome + single-accent approach, with similar compact density and 1px-border container treatment over heavy shadows
- **Vercel** — Geometric sans-serif headlines at weight 500 (not bold), hairline borders, white-on-white card surfaces with 12px radius, and a restrained color palette that lets the product UI do the visual work
- **Cal.com** — Open-source SaaS with the same pill-button + flat card aesthetic, similar use of small colored feature tags floating above monochrome layouts, and Inter as the primary workhorse font
- **Plausible Analytics** — Editorial-meets-dashboard layout with centered text stacks, floating UI cards, dotted grid background texture, and a near-monochrome palette with a single accent color for emphasis
- **Raycast** — Compact information density, border-defined containers instead of shadows, pill-shaped status indicators, and a confident use of one saturated accent (blue) against near-black text

## Quick Start

### CSS Custom Properties

```css
:root {
/* Colors */
  --color-canvas-white: #ffffff;
  --color-paper-mist: #f5f5f5;
  --color-ash: #e5e5e5;
  --color-smoke: #d4d4d4;
  --color-pebble: #c8c8c8;
  --color-midnight-ink: #0a0a0a;
  --color-charcoal: #171717;
  --color-graphite: #262626;
  --color-slate: #404040;
  --color-steel: #525252;
  --color-fog: #737373;
  --color-silver: #a3a3a3;
  --color-electric-blue: #2563eb;
  --color-deep-sapphire: #1e40af;
  --color-soft-mint: #dcfce7;
  --color-vivid-green: #16a34a;
  --color-tangerine: #ea580c;
  --color-lavender: #7c3aed;
  --color-conic-spectrum: #8b5cf6;
  --gradient-conic-spectrum: conic-gradient(from -81deg, #ff0000, #eab308 99deg, #5cff80 162deg, #00fff9 216deg, #3a8bfd 288deg, #855afc);
  --color-primary-action-fill: #000000;

/* Typography — Font Families */
  --font-satoshi: 'Satoshi', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-inter: 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-geist-mono: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

/* Typography — Scale */
  --text-caption: 11px;
  --leading-caption: 1.5;
  --text-body: 14px;
  --leading-body: 1.43;
  --text-body-lg: 16px;
  --leading-body-lg: 1.5;
  --text-body-xl: 18px;
  --leading-body-xl: 1.56;
  --text-subheading: 20px;
  --leading-subheading: 1.4;
  --text-heading-sm: 24px;
  --leading-heading-sm: 1.33;
  --text-heading: 30px;
  --leading-heading: 1.38;
  --text-heading-lg: 36px;
  --leading-heading-lg: 1.11;
  --text-display: 48px;
  --leading-display: 1;

/* Typography — Weights */
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;

/* Spacing */
  --spacing-unit: 4px;
  --spacing-4: 4px;
  --spacing-8: 8px;
  --spacing-12: 12px;
  --spacing-16: 16px;
  --spacing-20: 20px;
  --spacing-24: 24px;
  --spacing-28: 28px;
  --spacing-32: 32px;
  --spacing-36: 36px;
  --spacing-40: 40px;
  --spacing-48: 48px;
  --spacing-56: 56px;
  --spacing-64: 64px;
  --spacing-80: 80px;
  --spacing-96: 96px;
  --spacing-112: 112px;

/* Layout */
  --page-max-width: 1200px;
  --section-gap: 64px;
  --card-padding: 16px;
  --element-gap: 8px;

/* Border Radius */
  --radius-lg: 8px;
  --radius-xl: 12px;
  --radius-2xl: 16px;
  --radius-2xl-2: 20px;
  --radius-full: 9999px;

/* Named Radii */
  --radius-tags: 9999px;
  --radius-cards: 12px;
  --radius-inputs: 6px;
  --radius-buttons: 8px;
  --radius-largecards: 16px;

/* Shadows */
  --shadow-subtle: rgba(0, 0, 0, 0.05) 0px 1px 2px 0px;
  --shadow-sm: rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.1) 0px 2px 4px -2px;
  --shadow-sm-2: rgba(0, 0, 0, 0.2) 0px 2px 6px 0px inset;
  --shadow-subtle-2: rgba(0, 0, 0, 0.1) 0px 0px 0px 4px;
  --shadow-md: rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.1) 0px 4px 6px -4px;
  --shadow-lg: rgba(0, 0, 0, 0.09) 0px 20px 20px 0px;
  --shadow-subtle-3: rgb(255, 255, 255) 0px 0px 0px 3px, rgb(0, 0, 0) 0px 0px 0px 4px;

/* Surfaces */
  --surface-canvas: #ffffff;
  --surface-paper: #f5f5f5;
  --surface-card: #ffffff;
  --surface-tinted-accent: #dcfce7;
}
```

### Tailwind v4

```css
@theme {
/* Colors */
  --color-canvas-white: #ffffff;
  --color-paper-mist: #f5f5f5;
  --color-ash: #e5e5e5;
  --color-smoke: #d4d4d4;
  --color-pebble: #c8c8c8;
  --color-midnight-ink: #0a0a0a;
  --color-charcoal: #171717;
  --color-graphite: #262626;
  --color-slate: #404040;
  --color-steel: #525252;
  --color-fog: #737373;
  --color-silver: #a3a3a3;
  --color-electric-blue: #2563eb;
  --color-deep-sapphire: #1e40af;
  --color-soft-mint: #dcfce7;
  --color-vivid-green: #16a34a;
  --color-tangerine: #ea580c;
  --color-lavender: #7c3aed;
  --color-conic-spectrum: #8b5cf6;
  --color-primary-action-fill: #000000;

/* Typography */
  --font-satoshi: 'Satoshi', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-inter: 'Inter', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --font-geist-mono: 'Geist Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

/* Typography — Scale */
  --text-caption: 11px;
  --leading-caption: 1.5;
  --text-body: 14px;
  --leading-body: 1.43;
  --text-body-lg: 16px;
  --leading-body-lg: 1.5;
  --text-body-xl: 18px;
  --leading-body-xl: 1.56;
  --text-subheading: 20px;
  --leading-subheading: 1.4;
  --text-heading-sm: 24px;
  --leading-heading-sm: 1.33;
  --text-heading: 30px;
  --leading-heading: 1.38;
  --text-heading-lg: 36px;
  --leading-heading-lg: 1.11;
  --text-display: 48px;
  --leading-display: 1;

/* Spacing */
  --spacing-4: 4px;
  --spacing-8: 8px;
  --spacing-12: 12px;
  --spacing-16: 16px;
  --spacing-20: 20px;
  --spacing-24: 24px;
  --spacing-28: 28px;
  --spacing-32: 32px;
  --spacing-36: 36px;
  --spacing-40: 40px;
  --spacing-48: 48px;
  --spacing-56: 56px;
  --spacing-64: 64px;
  --spacing-80: 80px;
  --spacing-96: 96px;
  --spacing-112: 112px;

/* Border Radius */
  --radius-lg: 8px;
  --radius-xl: 12px;
  --radius-2xl: 16px;
  --radius-2xl-2: 20px;
  --radius-full: 9999px;

/* Shadows */
  --shadow-subtle: rgba(0, 0, 0, 0.05) 0px 1px 2px 0px;
  --shadow-sm: rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.1) 0px 2px 4px -2px;
  --shadow-sm-2: rgba(0, 0, 0, 0.2) 0px 2px 6px 0px inset;
  --shadow-subtle-2: rgba(0, 0, 0, 0.1) 0px 0px 0px 4px;
  --shadow-md: rgba(0, 0, 0, 0.1) 0px 10px 15px -3px, rgba(0, 0, 0, 0.1) 0px 4px 6px -4px;
  --shadow-lg: rgba(0, 0, 0, 0.09) 0px 20px 20px 0px;
  --shadow-subtle-3: rgb(255, 255, 255) 0px 0px 0px 3px, rgb(0, 0, 0) 0px 0px 0px 4px;
}
```
````

Dub design system \| Refero Styles