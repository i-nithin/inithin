# Think different

Next.js page: a centered portrait on a solid black screen, with the quote underneath. `next build` writes a static export to `out/`, and Wrangler publishes that folder as a Cloudflare Worker with static assets.

The live site is [inithin.space](https://inithin.space).

## Local preview

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Deploy

Pushes to `main` build and deploy automatically through Cloudflare Workers Builds.

Build command: `npm run build`  
Deploy command: `npx wrangler deploy`

To deploy from this machine:

```bash
npm run deploy
```
