# Homepage brand logos

Homepage cards use local assets from the brands' own websites and asset hosts. Original file bytes and colors are preserved. Sources, dimensions, file sizes, and SHA-256 hashes are recorded in `public/images/brands/sources.json`. Run `node scripts/download-brand-logos.mjs` to validate existing assets or fetch missing files; existing images are never overwritten.

All eight display assets are available: PlayStation, Xbox, Nintendo, Logitech, Razer, Corsair, MSI, and ASUS. Nintendo's official square asset includes its original red background; this is part of the image, not a new interface color. Transparent variants are used where available.

The MSI brand-guidelines page links to an official logo pack. `msi-official-black.png` is its unmodified horizontal black wordmark/red-shield variant, suitable for white cards. Archive entry, source, dimensions, and SHA-256 are recorded in `public/images/brands/msi-source.json`. The older white-only `msi.png` remains unused. The MSI card also has a plain text fallback if display metadata is absent; it does not claim to be a replacement logo.

Official-host availability does not establish permission for commercial trademark use. Confirm each brand's usage requirements before production deployment.

Only homepage cards use the new presentation metadata; catalog brand names, existing brand pages, routes, filters, and carousel motion code are unchanged.

The showcase uses 24px card corners, neutral shadows, coral hover borders, 120/110/100px logo areas at desktop/tablet/mobile sizes, and 18/17px navy names. Hover movement is limited to fine hover pointers with motion enabled. Existing autoplay, pause/resume, looping, dragging, and keyboard support remain in the shared rail unchanged. The header retains its original heading, subtitle, and All brands link with a coral underline and faint dot pattern behind it.

The requested reference screenshot was not attached in the current message. Styling follows the written specification; exact screenshot matching and visual browser verification remain unverified.
