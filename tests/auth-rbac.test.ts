import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {
  AUTHORIZED_ADMIN_EMAIL,
  canAccessRoute,
  generateSecureTeacherToken,
  getDefaultRouteForAccount,
  hasPermission,
  isInvitationExpired,
} from '../src/services/rbac';
import {
  AdminProfile,
  StudentProfile,
  TeacherInvitation,
  TeacherProfile,
  VisitorProfile,
} from '../src/types';
import { createApp } from '../server';

const visitorAccount: VisitorProfile = {
  id: 'visitor-1',
  role: 'visitor',
  name: 'Visitante',
  email: '',
  isGuest: true,
};

const activeStudent: StudentProfile = {
  id: 'student-1',
  role: 'student',
  name: 'Ana Mondlane',
  email: 'ana@example.com',
  targetUniversity: 'UEM',
  targetCourse: 'Medicina',
  targetYear: 2026,
  targetCutoffScore: 15,
  enrolledSubjects: ['Biologia', 'Química'],
  accountStatus: 'ACTIVE',
};

const suspendedStudent: StudentProfile = {
  ...activeStudent,
  id: 'student-2',
  accountStatus: 'SUSPENDED',
  suspensionReason: 'Suspensão de teste',
};

const activeTeacher: TeacherProfile = {
  id: 'teacher-1',
  role: 'teacher',
  name: 'Prof. Carlos',
  email: 'carlos@uem.mz',
  institution: 'UEM',
  specialties: ['Matemática'],
  status: 'ACTIVE',
  permissions: ['publish_exams', 'manage_questions'],
};

const suspendedTeacher: TeacherProfile = {
  ...activeTeacher,
  id: 'teacher-2',
  status: 'SUSPENDED',
};

const pendingTeacher: TeacherProfile = {
  ...activeTeacher,
  id: 'teacher-3',
  status: 'PENDING',
};

const adminAccount: AdminProfile = {
  id: 'admin-1',
  role: 'admin',
  name: 'Administrador Central',
  email: AUTHORIZED_ADMIN_EMAIL,
  title: 'Administrador Geral',
  permissions: ['*'],
};

test('RBAC: visitor access is limited to public catalog and denied protected routes', () => {
  assert.equal(canAccessRoute(visitorAccount, 'dashboard').allowed, true);
  assert.equal(canAccessRoute(visitorAccount, 'exams').allowed, true);
  assert.equal(canAccessRoute(visitorAccount, 'materials').allowed, true);

  assert.equal(canAccessRoute(visitorAccount, 'study_quiz').allowed, false);
  assert.equal(canAccessRoute(visitorAccount, 'timed_quiz').allowed, false);
  assert.equal(canAccessRoute(visitorAccount, 'analytics').allowed, false);
  assert.equal(canAccessRoute(visitorAccount, 'profile').allowed, false);
  assert.equal(canAccessRoute(visitorAccount, 'teacher_panel').allowed, false);
  assert.equal(canAccessRoute(visitorAccount, 'admin_panel', false).allowed, false);
});

test('RBAC: student permissions & suspension enforcement', () => {
  assert.equal(canAccessRoute(activeStudent, 'timed_quiz').allowed, true);
  assert.equal(canAccessRoute(activeStudent, 'analytics').allowed, true);
  assert.equal(canAccessRoute(activeStudent, 'profile').allowed, true);
  assert.equal(canAccessRoute(activeStudent, 'teacher_panel').allowed, false);
  assert.equal(canAccessRoute(activeStudent, 'admin_panel', true).allowed, false);

  assert.equal(hasPermission(activeStudent, 'take_exams'), true);
  assert.equal(hasPermission(activeStudent, 'publish_exams'), false);

  assert.equal(canAccessRoute(suspendedStudent, 'timed_quiz').allowed, false);
  assert.equal(canAccessRoute(suspendedStudent, 'analytics').allowed, false);
  assert.equal(hasPermission(suspendedStudent, 'take_exams'), false);
});

test('RBAC: teacher route & granular permission toggles', () => {
  assert.equal(canAccessRoute(activeTeacher, 'teacher_panel').allowed, true);
  assert.equal(canAccessRoute(activeTeacher, 'admin_panel', true).allowed, false);

  assert.equal(hasPermission(activeTeacher, 'publish_exams'), true);
  assert.equal(hasPermission(activeTeacher, 'manage_questions'), true);
  assert.equal(hasPermission(activeTeacher, 'publish_manuals'), false);
  assert.equal(hasPermission(activeTeacher, 'evaluate_students'), false);

  assert.equal(canAccessRoute(suspendedTeacher, 'teacher_panel').allowed, false);
  assert.equal(canAccessRoute(pendingTeacher, 'teacher_panel').allowed, false);
  assert.equal(hasPermission(suspendedTeacher, 'publish_exams'), false);
});

test('RBAC: admin access strictly requires AUTHORIZED_ADMIN_EMAIL + active server session', () => {
  assert.equal(canAccessRoute(adminAccount, 'admin_panel', false).allowed, false);
  assert.equal(canAccessRoute(adminAccount, 'admin_panel', true).allowed, true);

  const spoofedAdmin: AdminProfile = {
    ...adminAccount,
    email: 'intruder@example.com',
  };
  assert.equal(canAccessRoute(spoofedAdmin, 'admin_panel', true).allowed, false);
  assert.equal(getDefaultRouteForAccount(adminAccount, true), 'admin_panel');
  assert.equal(getDefaultRouteForAccount(adminAccount, false), 'dashboard');
  assert.equal(getDefaultRouteForAccount(activeTeacher), 'teacher_panel');
  assert.equal(getDefaultRouteForAccount(activeStudent), 'dashboard');
});

test('Invitation security: token format uniqueness and expiration check', () => {
  const token1 = generateSecureTeacherToken();
  const token2 = generateSecureTeacherToken();
  assert.match(token1, /^MZ-PROF-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.notEqual(token1, token2);

  const expiredInvite: TeacherInvitation = {
    id: 'inv-1',
    fullName: 'Docente Teste',
    email: 'docente@uem.mz',
    institution: 'UEM',
    specialties: ['Física'],
    token: token1,
    status: 'PENDING',
    createdAt: '01/01/2025',
    expiresAt: '01/01/2025',
    expiresAtIso: '2025-01-01T23:59:59.000Z',
    invitedByAdminEmail: AUTHORIZED_ADMIN_EMAIL,
    invitedByAdminName: 'Administrador Central',
    inviteLink: `https://example.com/?invite_token=${token1}`,
  };
  assert.equal(isInvitationExpired(expiredInvite, Date.parse('2026-01-01T00:00:00Z')), true);

  const futureInvite: TeacherInvitation = {
    ...expiredInvite,
    expiresAtIso: '2099-01-01T23:59:59.000Z',
  };
  assert.equal(isInvitationExpired(futureInvite, Date.parse('2026-01-01T00:00:00Z')), false);
});

async function startTestServer(tmpDir: string) {
  const app = createApp({
    dataDir: tmpDir,
    initialPasscodeOverride: '',
    enableVite: false,
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

test('Server Admin Auth: bootstrap, exclusive email, brute-force lock, session & change-password', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'examemaster-auth-'));
  const { server, baseUrl } = await startTestServer(tmpDir);

  try {
    // 1. Initial status is unconfigured
    const statusRes = await fetch(`${baseUrl}/api/admin/auth-status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as { configured: boolean; authorizedEmail: string };
    assert.equal(statusJson.configured, false);
    assert.equal(statusJson.authorizedEmail, AUTHORIZED_ADMIN_EMAIL);

    // 2. Reject bootstrap from unauthorized email
    const badBoot = await fetch(`${baseUrl}/api/admin/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'other@gmail.com', password: 'TestAdminPassword1!' }),
    });
    assert.equal(badBoot.status, 403);

    // 3. Bootstrap with authorized email
    const goodBoot = await fetch(`${baseUrl}/api/admin/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: AUTHORIZED_ADMIN_EMAIL, password: 'TestAdminPassword1!' }),
    });
    assert.equal(goodBoot.status, 201);
    const bootJson = (await goodBoot.json()) as { token: string; role: string; email: string };
    assert.ok(bootJson.token);
    assert.equal(bootJson.role, 'admin');
    assert.equal(bootJson.email, AUTHORIZED_ADMIN_EMAIL);

    // 4. Second bootstrap is blocked
    const dupBoot = await fetch(`${baseUrl}/api/admin/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: AUTHORIZED_ADMIN_EMAIL, password: 'AnotherPassword1!' }),
    });
    assert.equal(dupBoot.status, 409);

    // 5. Verify Bearer session check
    const unauthSession = await fetch(`${baseUrl}/api/admin/session`);
    assert.equal(unauthSession.status, 401);

    const authSession = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { Authorization: `Bearer ${bootJson.token}` },
    });
    assert.equal(authSession.status, 200);

    // 6. Change password flow
    const badChange = await fetch(`${baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bootJson.token}`,
      },
      body: JSON.stringify({ currentPassword: 'WrongPassword!', newPassword: 'NewAdminPassword2!' }),
    });
    assert.equal(badChange.status, 401);

    const goodChange = await fetch(`${baseUrl}/api/admin/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bootJson.token}`,
      },
      body: JSON.stringify({ currentPassword: 'TestAdminPassword1!', newPassword: 'NewAdminPassword2!' }),
    });
    assert.equal(goodChange.status, 200);

    // 7. Old password fails, new password succeeds
    const oldLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: AUTHORIZED_ADMIN_EMAIL, password: 'TestAdminPassword1!' }),
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: AUTHORIZED_ADMIN_EMAIL, password: 'NewAdminPassword2!' }),
    });
    assert.equal(newLogin.status, 200);
    const loginJson = (await newLogin.json()) as { token: string };
    assert.ok(loginJson.token);

    // 8. Invitation email dispatch requires Admin Bearer and honestly reports unconfigured SMTP
    const unauthInvite = await fetch(`${baseUrl}/api/invitations/send-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'prof@uem.mz', inviteLink: 'https://example.com', token: 'MZ-PROF-1234' }),
    });
    assert.equal(unauthInvite.status, 401);

    const authInvite = await fetch(`${baseUrl}/api/invitations/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginJson.token}`,
      },
      body: JSON.stringify({ email: 'prof@uem.mz', inviteLink: 'https://example.com', token: 'MZ-PROF-1234' }),
    });
    assert.equal(authInvite.status, 200);
    const inviteJson = (await authInvite.json()) as { sent: boolean; configured: boolean };
    assert.equal(inviteJson.sent, false);

    // 9. Logout revokes token immediately
    const logoutRes = await fetch(`${baseUrl}/api/admin/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginJson.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const postLogoutSession = await fetch(`${baseUrl}/api/admin/session`, {
      headers: { Authorization: `Bearer ${loginJson.token}` },
    });
    assert.equal(postLogoutSession.status, 401);

    // 10. Brute-force lockout after 5 wrong attempts
    for (let i = 0; i < 4; i++) {
      const failRes = await fetch(`${baseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: AUTHORIZED_ADMIN_EMAIL, password: 'WrongPassword!' }),
      });
      assert.equal(failRes.status, 401);
    }
    const fifthFail = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: AUTHORIZED_ADMIN_EMAIL, password: 'WrongPassword!' }),
    });
    assert.equal(fifthFail.status, 429);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
