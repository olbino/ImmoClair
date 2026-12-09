// Pages Function : sert l'API du radar (apps/api) sous /api/* sur le même domaine que le site.
import app from '../../../api/src/index';

type Contexte = { request: Request; env: { DATABASE_URL: string }; waitUntil: (p: Promise<unknown>) => void };

export const onRequest = (ctx: Contexte) =>
  app.fetch(ctx.request, ctx.env, { waitUntil: ctx.waitUntil, passThroughOnException() {} } as never);
