# 0006: Offer a light theme through named colors

- **Status:** Accepted
- **Date:** 2026-12-31
- **Issue:** [#19](https://github.com/jschlachter/terminus/issues/19)

## Context

Terminus is dark only, and light text on dark is harder for some people to read for long periods.

Tailwind's dark shades, such as `bg-gray-900` and `text-white`, are written directly into nearly every component. How we replace them affects all future UI work.

Some of today's text also falls short of the 4.5:1 contrast that [#15](https://github.com/jschlachter/terminus/issues/15) asks for. Fixing that means changing the same classes.

## Decision

- **Named colors:** components use colors named for their purpose, such as `bg-surface` and `text-ink-muted`. Each is defined once in `web/src/index.css` with a light and a dark value, using CSS `light-dark()`. Components don't choose colors by theme.
- **Hues:** colored text gets one name per hue, such as `text-rose-ink`. Translucent tints and borders, such as `bg-rose-500/20`, and solid accents work on both backgrounds and stay as they are.
- **Choosing a theme:** the app follows the system setting by default. The header menu offers System, Light and Dark.
- **What we store:** Light or Dark in `localStorage`, per browser, like the remembered name ([ADR 0004](0004-remembered-name.md)). System stores nothing.
- **Contrast:** text reaches at least 4.5:1 in both themes. This covers the contrast half of #15, so those classes change only once. Page titles stay in #15.

## Alternatives

- **Swap the gray scale in light mode.** The simplest option: redefine `gray-50` to `gray-950` in reverse and leave most components alone. Not chosen because `bg-gray-900` would mean a pale background, `text-white` would still need fixing everywhere except on buttons, and colored text would still be too pale.
- **Add a `dark:` class beside every color.** Standard Tailwind with nothing to define, but it doubles the color classes in about 25 files, and every new component has to get both right.
- **Follow the system setting only.** Needs no menu or storage. Not chosen because some people want a light app on a dark system, or can't change the setting on a work computer.
- **Offer a switch only.** Ignores a preference people have already set.

## Consequences

- No API or database change is needed.
- New UI must use the named colors. Nothing enforces this automatically, so `CLAUDE.md` states it as a rule.
- People whose system is set to light will see the light theme the first time they open the new version.
- The dark theme changes slightly: faint text gets lighter, solid buttons get darker, and the colored glow around event cards goes away.
- The choice doesn't follow someone to another browser or device.
- A small script in `index.html` applies a saved choice before the first paint. A future content security policy would have to allow it.
