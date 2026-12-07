# UI baseline imported from 猫猫 / maomao

The editor and prototype chrome now use the light UI baseline from the maomao
project instead of the original dark/orange Refract chrome. The design canvas
and the five phone templates are unchanged.

## Source

| Field | Value |
|---|---|
| Project | `D:\maomao` (猫猫 / 猫咪魂晶) |
| Working tree | `D:\maomao\.local\rebuild\maomao-v1.1` |
| Baseline tokens | `android/assets/shell/real/tokens.css` |
| Tokens sha256 | `95E67C94A2B25F4CD95C7D6501DEFC8E0E265B9672898506AD4A13B4A13659BB` |
| Component reference | `android/assets/shell/real/components.css` |
| Components sha256 | `A261CBA5B70755DA62C82587F845A94831A2957AF83353CDDD0572979534D8BB` |
| Latest evidence | `test-evidence/1.1-home.png` (2026-12-06) |

The source page background is `#F1EEE9`; the latest screenshot palette is
dominated by `#FFFFFF` and `#F1EEE9`, with `#F2E0CD` used for selected surfaces.
That matches the requested white, quiet, elegant direction.

## Imported values

`src/build.js` injects `assets/maomao-ui-baseline.css` through the
`__BASELINE__` placeholder in both exported pages. The file carries only the
token layer, prefixed with `--mm-` so a user design's CSS variables cannot
collide:

- paper `#f1eee9`, surface `#fff`, ink `#201d25`, muted `#67646e`, line `#e3ddd4`
- caramel `#e6b47d`, caramel light `#f2e0cd`, cocoa `#181715`, focus `#80542f`
- type scale 13 / 15 / 18 / 24 px; weights 400 / 550 / 650
- touch 48px; gaps 8 / 12px; edge 18px
- control radius 12px, card radius 25px, pill radius 999px
- Noto Sans SC first in the font stack, then PingFang SC / Microsoft YaHei

The editor keeps its own three-column grid and the prototype keeps its own
stage layout; only the visual layer is imported. The phone frame content is
still rendered from `design.json` and `refract.css`, so template appearance and
the 250-case behaviour are unaffected.

## Why not copy the maomao app itself

The maomao baseline belongs to a different product (a local cat archive with a
4-tab Android shell). Copying its header, dock, cards or routes into the
Refract editor would add screens and controls the editor does not need. The
import is deliberately limited to tokens and component conventions: pill
controls, hairline borders, warm paper surfaces, restrained cocoa primary
actions and caramel selection states.

## Verification

- `node scripts/verify-cases.mjs`: 250/250
- `node scripts/security-scan.mjs`: 0 failures, 0 warnings
- `node scripts/verify-tools.mjs`: 3 tools, 5 templates, 107 layers, export and
  XSS/traversal checks pass
- Exported editor and prototype are self-contained; the token layer adds no
  network request and no new script.
