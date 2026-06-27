This is a [Next.js](https://nextjs.org) project with a server-rendered PostHog analytics dashboard.

## PostHog setup

Create a local `.env.local` file and add:

```bash
POSTHOG_PROJECT_ID=your_project_id
POSTHOG_PERSONAL_API_KEY=phx_your_personal_api_key
POSTHOG_HOST=https://us.posthog.com
POSTHOG_ANALYSIS_WINDOW_DAYS=30
```

Use `https://eu.posthog.com` for EU cloud projects. The personal API key is read only on the server and is never sent to the browser.

## Dashboard controls

The dashboard reads filters from the URL query string so views are shareable and reload-safe.

- `range`: `7d`, `14d`, `30d`, `90d`, `180d`, `365d`, `custom`, or `all`
- `from` / `to`: used when `range=custom`, formatted as `YYYY-MM-DD`
- `interval`: `day`, `week`, or `month`
- `event`: exact event name, such as `$pageview`
- `eventSearch`: partial event-name match
- `page`: partial match against `$current_url`
- `person`: partial match against `person_id`
- `breakdown`: `event`, `page`, `person`, `browser`, `os`, or `referrer`
- `sortBy`: `events`, `users`, or `pageviews`
- `limit`: result rows, from `5` to `50`

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
