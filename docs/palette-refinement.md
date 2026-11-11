# Homepage palette refinement

Trending Offers displays six distinct products (three columns on desktop, two at widths up to 850px), including six loading placeholders. Featured Products and New Arrivals retain eight each.

Active UI palette: navy #101F49, coral #EE4C67, white #FFFFFF, light gray #F5F6F8, secondary text #6B7078, borders #DDE0E5 and #BCC1C9. Category SVG strokes retain #102653 / #EE4C67. White and navy opacity variants remain for overlays and shadows.

Pale pink offers, badges and bundle backgrounds, mint hero backgrounds, green availability/check accents, blue-tinted neutrals, and alternate navy shades were consolidated. Offers uses white; hero and bundle surfaces use neutral gradients. Badges retain coral borders with navy text. Primary button hover colors remain navy; existing motion feedback remains. Original logo and product imagery are unchanged. Unreferenced starter SVG assets are not part of the rendered UI and were left unchanged.

## Original active CSS color inventory and replacements

| Original literal | Consolidated value   |
| ---------------- | -------------------- |
| #101f49          | #101f49              |
| #fafbfd          | var(--surface-muted) |
| #ee4c67          | #ee4c67              |
| #647086          | var(--muted)         |
| #e5e9f0          | var(--surface-muted) |
| #e3e7f0          | var(--line-strong)   |
| #58667f          | var(--muted)         |
| #f6f7fa          | var(--surface-muted) |
| #e9edf3          | var(--surface-muted) |
| #6c788c          | var(--muted)         |
| #f0f2f6          | var(--surface-muted) |
| #101f491a        | #101f491a            |
| #f3f5f9          | var(--surface-muted) |
| #20365f          | var(--navy)          |
| #eff2f7          | var(--surface-muted) |
| #eef1f6          | var(--surface-muted) |
| #e5ebf4          | var(--surface-muted) |
| #f5eff1          | var(--surface-muted) |
| #f3e6e9          | var(--surface-muted) |
| #eff4f3          | var(--surface-muted) |
| #e2edeb          | var(--surface-muted) |
| #58667c          | var(--muted)         |
| #182c4d1a        | #101f491a            |
| #ffffffb3        | #ffffffb3            |
| #ffffff33        | #ffffff33            |
| #ffffff1a        | #ffffff1a            |
| #fff9            | #fff9                |
| #ffffffd9        | #ffffffd9            |
| #15274909        | #101f4909            |
| #5d6b80          | var(--muted)         |
| #6a7488          | var(--muted)         |
| #c4cbd7          | var(--line-strong)   |
| #606c80          | var(--muted)         |
| #68758a          | var(--muted)         |
| #f0f3f7          | var(--surface-muted) |
| #e7ebf2          | var(--surface-muted) |
| #fff0f2          | var(--surface-muted) |
| #ee4c6770        | #ee4c6770            |
| #6d7788          | var(--muted)         |
| #101f490b        | #101f490b            |
| #ccd4e2          | var(--line-strong)   |
| #f6f7f9          | var(--surface-muted) |
| #ffe4e9          | var(--surface-muted) |
| #e7edf9          | var(--surface-muted) |
| #ffffffed        | #ffffffed            |
| #637085          | var(--muted)         |
| #2d8069          | var(--navy)          |
| #68748a          | var(--muted)         |
| #2b416c          | var(--navy)          |
| #42567b          | var(--navy)          |
| #667287          | var(--muted)         |
| #f9eef0          | var(--surface-muted) |
| #f0e4e9          | var(--surface-muted) |
| #ecdee4          | var(--surface-muted) |
| #6f6174          | var(--muted)         |
| #344467          | var(--navy)          |
| #b7c1d1          | var(--line-strong)   |
| #ffffff14        | #ffffff14            |
| #ffffff05        | #ffffff05            |
| #ffffff03        | #ffffff03            |
| #ffffff25        | #ffffff25            |
| #f99aab          | var(--coral)         |
| #c3ccdf          | var(--line-strong)   |
| #c7cfdf          | var(--line-strong)   |
| #ffffff50        | #ffffff50            |
| #ffffff0a        | #ffffff0a            |
| #c8cfde          | var(--line-strong)   |
| #c3cce1          | var(--line-strong)   |
| #0d1b3d          | #101f49              |
| #fff             | #fff                 |
| #aebad2          | var(--line-strong)   |
| #b9c4d9          | var(--line-strong)   |
| #bec9dc          | var(--line-strong)   |
| #bdc8dc          | var(--line-strong)   |
| #ffffff18        | #ffffff18            |
| #ee8498          | var(--coral)         |
| #d1d8e8          | var(--line-strong)   |
| #ffffff16        | #ffffff16            |
| #afbbd1          | var(--line-strong)   |
| #0a153b80        | #101f4980            |
| #0d1b3d30        | #101f4930            |
| #657188          | var(--muted)         |
| #677c9c          | var(--muted)         |
| #67738a          | var(--muted)         |
| #f4f6f9          | var(--surface-muted) |
| #69758b          | var(--muted)         |
| #0d1b3d33        | #101f4933            |
| #65728a          | var(--muted)         |
| #69778d          | var(--muted)         |
| #69758a          | var(--muted)         |
| #66758d          | var(--muted)         |
| #f3f5f8          | var(--surface-muted) |
| #64718a          | var(--muted)         |
| #ffe7ed          | var(--surface-muted) |
| #3e6d5e          | var(--navy)          |
| #6b7689          | var(--muted)         |
| #65758f          | var(--muted)         |
| #edf0f5          | var(--surface-muted) |
| #fffffff5        | #fffffff5            |
| #101f4912        | #101f4912            |

Root token values and context-specific surfaces/borders override the generic mappings above. Small text uses navy or neutral gray; coral remains on large headings, brand text, icons, borders and accents.

The secondary navigation strip now uses the navy surface with white text and icons. Coral marks hover, keyboard focus, the current destination, and the Hot Deals dot. On screens up to 700px wide, the same link strip remains available through horizontal scrolling while the existing mobile drawer remains intact.
