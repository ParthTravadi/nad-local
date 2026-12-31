/**
 * Optional Self-Hosted Webhook Relay (Cloudflare Worker template)
 * Use this ONLY if your team wants one-click browser pushes to Google Chat
 * or Zoho Cliq (both block direct cross-origin browser fetch requests via CORS).
 *
 * Setup:
 *   1. Deploy to Cloudflare Workers (free tier).
 *   2. Set secrets: ALLOWED_ORIGIN, TARGET_WEBHOOK_URL, RELAY_TOKEN
 *   3. Never commit real webhook URLs into this repository.
 */

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowedOrigin = env.ALLOWED_ORIGIN || '';

    const corsHeaders = {
      'Access-Control-Allow-Origin': origin === allowedOrigin ? origin : '',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: corsHeaders });
    }

    const auth = request.headers.get('Authorization') || '';
    if (!env.RELAY_TOKEN || auth !== `Bearer ${env.RELAY_TOKEN}`) {
      return new Response('Unauthorized', { status: 401, headers: corsHeaders });
    }

    const body = await request.text();
    if (!env.TARGET_WEBHOOK_URL) {
      return new Response('Missing TARGET_WEBHOOK_URL', { status: 500, headers: corsHeaders });
    }

    const upstream = await fetch(env.TARGET_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });

    return new Response(upstream.ok ? 'Delivered' : 'Upstream error', {
      status: upstream.status,
      headers: corsHeaders,
    });
  },
};
