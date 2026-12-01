# Implementation outcomes

- [x] Remove the current public Atelier section completely, including the Nakshatra image and all “Coming Soon” text, without changing other public sections.
- [x] Run the supplied `setup-figma.py` workflow to transfer `code.jsx` and the provided Figma assets into the React application.
- [x] Recreate the supplied 1440×920 white editorial composition with the black-and-white perfumer gesture image and caption on the left.
- [x] Implement the right-side editorial hierarchy with the original chapter label, `[ 01 ]` marker, `L’Atelier` title, editorial statement, descriptive copy, craft philosophy, and `ENTER THE ATELIER` invitation.
- [x] Make the invitation a semantic anchor with a clear hover and keyboard-focus state, preserving the supplied arrow asset.
- [x] Replace the supplied embedded image URLs with local assets at `/assets/3-5.webp` and `/assets/3-23.svg`.
- [x] Verify the final implementation against `frame.webp` at the desktop reference size and responsive viewport sizes, then resolve any visual or loading differences.
- [x] Remove the standalone homepage section shown in the supplied screenshot (“Between the familiar & the unknown.”); move its image and its matching heading/description into Atelier as a paired image-and-description item. Keep the separate About page route and unrelated uses of that asset intact.
- [x] Ensure the Atelier image frame has no border.
- [x] Automatically change Atelier images every few seconds; each image must have its own specific description, and the description beside it must change in sync with the image.
- [x] Keep the Atelier admin editor able to manage each paired image, caption and description. Reuse the existing Supabase `atelier` setting/RPC and schema support; make no redundant database migration.
- [x] Keep carousel interaction responsive and usable: remove the slide-number indicators and previous/next arrows, use the item's responsive image URLs, pause autoplay while a user focuses the Atelier section, and respect reduced-motion preferences.
- [x] Replace the flattened `isth-after-hero-story.png` homepage section image with proper responsive HTML/CSS: use the provided headline, eyebrow, body copy, story link and side label as code-driven text; match the reference's local fonts and warm color palette; display separate photographs in borderless frames and preserve the composition responsively.
- [x] Update each public footer's Instagram link to show the Instagram icon and the label “Instagram” only; remove the words “ISTH on.”

- [x] Replace the root landing route with the supplied ISTH two-panel opening: show only the local floral background first; animate the original inline SVG i → s → t → h glyphs once using their matching SVG masks and growing stroke-dash paths (no pen/cursor, no loop); then move the completed signature from the exact center into its logo slot before revealing the statement and CTA. Keep the supplied exact glyph geometry and local background, and provide a reduced-motion fallback and keyboard-visible focus state.
- [x] Preserve the supplied responsive composition and native smooth-scroll behavior: both scrolling and “Explore the collection” reach `#home`; keep `/home` and all unrelated storefront routes intact.
- [x] Add the supplied background as a project-local asset and keep root route metadata synchronized with the existing route manifest.
- [x] Incorporate the updated ZIP's readiness/compositing changes: preload its display fonts; wait for the hero image to decode and document fonts to settle before starting the one-time signature timeline; start the timeline on image-load failure rather than leaving the introduction hidden; apply alpha mask rendering and the updated cover/transform image treatment.

- [x] Audit the full public route image map, replace the two broken empty frames with two brand-new non-duplicate ISTH editorial visuals, remap repeated Home/Atelier placements to distinct assets, and add integrity coverage for the repaired image paths.
