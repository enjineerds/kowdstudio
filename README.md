# KowdStudio

Portfolio site for Benjo Delos Santos, hybrid mobile developer in the Philippines.
Vite, vanilla JS, GSAP + ScrollTrigger, Lenis.

## Commands

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production build into dist/
npm run preview    # serve dist/
npm run assets     # rebuild the duotone hero images from scripts/hand-original.jpg
```

## Motion stack

- GSAP drives all animation: hero intro, word-by-word headings, fades, scrubbed lens and contact photo, pointer parallax.
- Lenis is the only smooth-scroll engine. It runs on the GSAP ticker and calls `ScrollTrigger.update`. It is destroyed on `pagehide`.
- Under `prefers-reduced-motion: reduce`, Lenis and every GSAP animation are skipped and the page renders its final state.
- Delight: the wordmark letters swing like a mobile when touched (pointer or tap), and the contact puppet (a cutout of the figure in the hero photo, made by `scripts/make-assets.mjs`) hops as you type, shakes its head on a form error, and spins when the message is ready. The tab title changes when you switch away.
- Three.js is not used. Nothing here needs a shader, and the photo treatment is baked into a static image.

## Assets

- `scripts/hand-original.jpg` is the owner's own black and white photograph (wooden mannequin hand with strings).
- `public/img/hand-duo-*.webp` are generated from it by `scripts/make-assets.mjs` (greyscale, contrast stretch, cobalt-to-yellow gradient map).
- Fonts (Fraunces, Geist, Geist Mono) are self-hosted through `@fontsource-variable/*`.
- Client quotes and stats come from the owner's public Upwork profile and CV. Quotes are shown without client names.

## To confirm before launch

- "Open to new projects", the $50 call and "from $500 in 7 days" prices, and "10+ years" (the CV says 8+ years of JavaScript).
- The public email address and GitHub handle.
- LinkedIn is intentionally left off until the exact URL is confirmed.
- The contact form has no backend. It validates, then opens the visitor's email app with the message filled in.
- Apps: Parcel (parcelroom.cc) and PMS Check (waitlist) are real cards with copy taken from their own sites. B4H links to a 49-screen design PDF on Google Drive (check its sharing is set to anyone with the link). booknlive, EazyLend and Client Portal link to screen-recording videos on Google Drive (same sharing check). No app screenshots are on the page yet.
