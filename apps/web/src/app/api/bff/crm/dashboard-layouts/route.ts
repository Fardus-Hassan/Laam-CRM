import { NextRequest, NextResponse } from 'next/server';

/**
 * Same-origin BFF for dashboard layouts.
 * Browser → :3000 (this route) → Nest :3333
 * Avoids Chrome's 6-connection limit to the API host (SSE + polls saturate :3333).
 */
const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333/api'
).replace(/\/+$/, '');

async function proxy(req: NextRequest) {
  const incoming = new URL(req.url);
  const target = new URL(`${API_BASE}/crm/dashboard-layouts`);
  incoming.searchParams.forEach((value, key) => {
    target.searchParams.set(key, value);
  });

  const headers = new Headers();
  const auth = req.headers.get('authorization');
  if (auth) headers.set('authorization', auth);
  const tenant = req.headers.get('x-tenant-slug');
  if (tenant) headers.set('x-tenant-slug', tenant);
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);

  const init: RequestInit = {
    method: req.method,
    headers,
    cache: 'no-store',
  };

  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'DELETE') {
    init.body = await req.text();
  } else if (req.method === 'DELETE' && req.headers.get('content-length')) {
    init.body = await req.text();
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch (error) {
    return NextResponse.json(
      {
        message:
          error instanceof Error ? error.message : 'Upstream API unreachable',
        code: 'BFF_UPSTREAM_FAILED',
      },
      { status: 502 },
    );
  }

  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      'content-type':
        upstream.headers.get('content-type') ?? 'application/json',
    },
  });
}

export async function GET(req: NextRequest) {
  return proxy(req);
}

export async function PUT(req: NextRequest) {
  return proxy(req);
}

export async function DELETE(req: NextRequest) {
  return proxy(req);
}
