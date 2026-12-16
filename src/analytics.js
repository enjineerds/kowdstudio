/*
  PostHog web analytics. Pageviews, referrers and clicks only: no session replay.
  Does nothing unless VITE_POSTHOG_KEY is set, so local dev never sends events.
  The library loads as its own chunk after the page is idle, so it never
  competes with the preloader or the hero.
*/
const key = (import.meta.env.VITE_POSTHOG_KEY || '').trim();
const host = (import.meta.env.VITE_POSTHOG_HOST || 'https://us.i.posthog.com').trim();

async function start() {
  const { default: posthog } = await import('posthog-js');
  posthog.init(key, {
    api_host: host,
    defaults: '2025-05-24',
    person_profiles: 'identified_only',
    respect_dnt: true,
    disable_session_recording: true,
  });
  posthog.register({ site: 'kowdstudio' });
}

if (key) {
  const run = () => start().catch(() => {});
  const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1));
  if (document.readyState === 'complete') idle(run);
  else window.addEventListener('load', () => idle(run), { once: true });
}
