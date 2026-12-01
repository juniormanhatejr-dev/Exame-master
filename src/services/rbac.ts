import {
  StudentProfile,
  TeacherAccountStatus,
  TeacherInvitation,
  TeacherProfile,
  UserAccount,
} from '../types';

export const AUTHORIZED_ADMIN_EMAIL = 'juniormanhate2@gmail.com';

export type AppRoute =
  | 'dashboard'
  | 'exams'
  | 'study_quiz'
  | 'timed_quiz'
  | 'materials'
  | 'manuals'
  | 'videos'
  | 'analytics'
  | 'profile'
  | 'teacher_panel'
  | 'admin_panel';

export type Permission =
  | 'view_public_catalog'
  | 'take_exams'
  | 'view_own_history'
  | 'view_own_analytics'
  | 'edit_own_profile'
  | 'contact_teachers'
  | 'use_ai_tutor'
  | 'publish_exams'
  | 'manage_questions'
  | 'publish_manuals'
  | 'publish_videos'
  | 'evaluate_students'
  | 'manage_teachers'
  | 'manage_invitations'
  | 'manage_students'
  | 'manage_all_exams'
  | 'manage_all_questions'
  | 'manage_disciplines'
  | 'manage_universities'
  | 'view_audit_logs'
  | 'manage_security';

export const DEFAULT_TEACHER_PERMISSIONS: Permission[] = [
  'publish_exams',
  'manage_questions',
  'publish_manuals',
  'publish_videos',
  'evaluate_students',
];

export const TEACHER_PERMISSION_LABELS: Record<
  'publish_exams' | 'manage_questions' | 'publish_manuals' | 'publish_videos' | 'evaluate_students',
  string
> = {
  publish_exams: 'Publicar e Gerir Exames',
  manage_questions: 'Criar e Editar Perguntas',
  publish_manuals: 'Publicar Manuais de Estudo',
  publish_videos: 'Publicar Vídeo Aulas',
  evaluate_students: 'Avaliar Alunos & Mensagens',
};

const STUDENT_PERMISSIONS: Permission[] = [
  'view_public_catalog',
  'take_exams',
  'view_own_history',
  'view_own_analytics',
  'edit_own_profile',
  'contact_teachers',
  'use_ai_tutor',
];

const VISITOR_PERMISSIONS: Permission[] = ['view_public_catalog', 'use_ai_tutor'];

const ADMIN_PERMISSIONS: Permission[] = [
  'view_public_catalog',
  'use_ai_tutor',
  'manage_teachers',
  'manage_invitations',
  'manage_students',
  'manage_all_exams',
  'manage_all_questions',
  'manage_disciplines',
  'manage_universities',
  'view_audit_logs',
  'manage_security',
  'publish_exams',
  'manage_questions',
  'publish_manuals',
  'publish_videos',
];

export function normalizeTeacherStatus(
  status?: TeacherAccountStatus
): 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'PENDING' | 'INVITED' {
  if (!status) return 'PENDING';
  const s = status.toUpperCase();
  if (s === 'ATIVO' || s === 'ACTIVE') return 'ACTIVE';
  if (s === 'SUSPENSO' || s === 'SUSPENDED') return 'SUSPENDED';
  if (s === 'REVOGADO' || s === 'REVOKED') return 'REVOKED';
  if (s === 'PENDENTE' || s === 'PENDING') return 'PENDING';
  if (s === 'INVITED') return 'INVITED';
  return 'PENDING';
}

export function isStudentSuspended(account: UserAccount): boolean {
  return account.role === 'student' && (account as StudentProfile).accountStatus === 'SUSPENDED';
}

export function isTeacherActive(account: UserAccount): boolean {
  return (
    account.role === 'teacher' &&
    normalizeTeacherStatus((account as TeacherProfile).status) === 'ACTIVE'
  );
}

export function getEffectivePermissions(
  account: UserAccount,
  hasAdminSession = false
): Permission[] {
  if (account.role === 'admin') {
    return hasAdminSession && account.email.trim().toLowerCase() === AUTHORIZED_ADMIN_EMAIL
      ? ADMIN_PERMISSIONS
      : [];
  }

  if (account.role === 'teacher') {
    const tch = account as TeacherProfile;
    if (normalizeTeacherStatus(tch.status) !== 'ACTIVE') {
      return ['view_public_catalog'];
    }
    const configured =
      Array.isArray(tch.permissions) && tch.permissions.length > 0
        ? (tch.permissions as Permission[])
        : DEFAULT_TEACHER_PERMISSIONS;
    return Array.from(new Set<Permission>(['view_public_catalog', 'use_ai_tutor', ...configured]));
  }

  if (account.role === 'student') {
    if (isStudentSuspended(account)) {
      return ['view_public_catalog'];
    }
    return STUDENT_PERMISSIONS;
  }

  return VISITOR_PERMISSIONS;
}

export function hasPermission(
  account: UserAccount,
  permission: Permission,
  hasAdminSession = false
): boolean {
  return getEffectivePermissions(account, hasAdminSession).includes(permission);
}

export function canAccessRoute(
  account: UserAccount,
  route: AppRoute,
  hasAdminSession = false
): { allowed: boolean; reason?: string } {
  if (route === 'admin_panel') {
    if (
      account.role === 'admin' &&
      hasAdminSession &&
      account.email.trim().toLowerCase() === AUTHORIZED_ADMIN_EMAIL
    ) {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: 'Área exclusiva do administrador autenticado.',
    };
  }

  if (route === 'teacher_panel') {
    if (account.role !== 'teacher') {
      return {
        allowed: false,
        reason: 'Área restrita a professores convidados e validados.',
      };
    }
    const status = normalizeTeacherStatus((account as TeacherProfile).status);
    if (status !== 'ACTIVE') {
      return {
        allowed: false,
        reason:
          status === 'SUSPENDED'
            ? 'A sua conta docente encontra-se temporariamente suspensa pela administração.'
            : status === 'REVOKED'
            ? 'A sua autorização docente foi revogada pela administração.'
            : 'A sua conta docente ainda não foi activada.',
      };
    }
    return { allowed: true };
  }

  if (route === 'study_quiz' || route === 'timed_quiz') {
    if (account.role === 'visitor') {
      return {
        allowed: false,
        reason: 'Entre ou crie a sua conta de aluno para realizar simulados e treinos cronometrados.',
      };
    }
    if (isStudentSuspended(account)) {
      return {
        allowed: false,
        reason: 'A sua conta de estudante encontra-se suspensa. Contacte a administração.',
      };
    }
    return { allowed: true };
  }

  if (route === 'analytics') {
    if (account.role === 'visitor') {
      return {
        allowed: false,
        reason: 'Autentique-se para consultar o seu desempenho individual e histórico de exames.',
      };
    }
    if (account.role === 'student' && isStudentSuspended(account)) {
      return {
        allowed: false,
        reason: 'Conta de estudante suspensa.',
      };
    }
    return { allowed: true };
  }

  if (route === 'profile') {
    if (account.role === 'visitor') {
      return {
        allowed: false,
        reason: 'Entre ou crie uma conta para gerir o seu perfil académico.',
      };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

export function getDefaultRouteForAccount(
  account: UserAccount,
  hasAdminSession = false
): AppRoute {
  if (
    account.role === 'admin' &&
    hasAdminSession &&
    account.email.trim().toLowerCase() === AUTHORIZED_ADMIN_EMAIL
  ) {
    return 'admin_panel';
  }
  if (account.role === 'teacher' && isTeacherActive(account)) {
    return 'teacher_panel';
  }
  return 'dashboard';
}

// Cryptographically random single-use teacher invitation token generator
export function generateSecureTeacherToken(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += alphabet[bytes[i] % alphabet.length];
    part2 += alphabet[bytes[i + 4] % alphabet.length];
  }
  return `MZ-PROF-${part1}-${part2}`;
}

export function parseInvitationExpiryMs(invite: TeacherInvitation): number | null {
  if (invite.expiresAtIso) {
    const ms = Date.parse(invite.expiresAtIso);
    if (!Number.isNaN(ms)) return ms;
  }
  // Fallback parse for legacy formatted strings like "15/11/2026 às 23:59"
  const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec((invite.expiresAt || '').trim());
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]) - 1;
    const year = Number(match[3]);
    return new Date(year, month, day, 23, 59, 59, 999).getTime();
  }
  return null;
}

export function isInvitationExpired(invite: TeacherInvitation, nowMs = Date.now()): boolean {
  if (invite.status === 'EXPIRED') return true;
  const expiryMs = parseInvitationExpiryMs(invite);
  if (expiryMs === null) return false;
  return nowMs > expiryMs;
}

export function sanitizeSafeUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('https://') ||
    lower.startsWith('http://') ||
    lower.startsWith('blob:') ||
    lower.startsWith('data:application/pdf') ||
    lower.startsWith('data:video/')
  ) {
    return trimmed;
  }
  return undefined;
}

