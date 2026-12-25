import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  getAdminSessionFromRequest,
  verifyPasscode,
} from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ authenticated: false, role: null });
  }
  return NextResponse.json({ authenticated: true, role: session.role });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { passcode?: string };
    const role = verifyPasscode(body?.passcode || '');

    if (!role) {
      return NextResponse.json(
        { success: false, error: 'Incorrect passcode. Please check with the store owner.' },
        { status: 401 }
      );
    }

    const token = createSessionToken(role);
    const response = NextResponse.json({ success: true, role });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid login request.' },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
