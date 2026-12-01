import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { StudentProfile, UserAccount } from '../types';
import { resolveAuthenticatedAccount, syncStudentProfileToCloud } from '../services/firestoreSync';
import { AUTHORIZED_ADMIN_EMAIL } from '../services/rbac';

export interface AdminSession {
  token: string;
  email: string;
  expiresAt: number;
}

export interface EmailAuthResult {
  account: UserAccount | null;
  needsEmailVerification?: boolean;
  error?: string;
}

export interface AdminLoginResult {
  ok: boolean;
  needsBootstrap?: boolean;
  lockRemainingSeconds?: number;
  error?: string;
}

interface FirebaseContextValue {
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  cloudAccount: UserAccount | null;
  isLoggingIn: boolean;
  authError: string | null;
  pendingVerificationEmail: string | null;
  adminSession: AdminSession | null;
  adminConfigured: boolean | null;
  adminLockSeconds: number;
  smtpConfigured: boolean;
  refreshAdminAuthStatus: () => Promise<void>;
  loginAdminPortal: (email: string, password: string) => Promise<AdminLoginResult>;
  bootstrapAdminPortal: (email: string, password: string) => Promise<AdminLoginResult>;
  changeAdminPassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; message: string }>;
  logoutAdminPortal: () => Promise<void>;
  registerStudentWithEmail: (input: {
    name: string;
    email: string;
    password: string;
    studentDraft?: Partial<StudentProfile>;
  }) => Promise<EmailAuthResult>;
  signInWithEmail: (email: string, password: string) => Promise<EmailAuthResult>;
  authenticateTeacherForInvite: (input: {
    name: string;
    email: string;
    password: string;
  }) => Promise<{ firebaseUser: FirebaseUser | null; needsEmailVerification?: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; message: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; message: string }>;
  checkEmailVerificationAndResolve: () => Promise<{ verified: boolean; account: UserAccount | null; error?: string }>;
  signInWithGoogle: () => Promise<UserAccount | null>;
  signOutFirebase: () => Promise<void>;
  refreshCloudProfile: () => Promise<UserAccount | null>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue | undefined>(undefined);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Este endereço de e-mail já se encontra registado. Utilize a aba Entrar ou recupere a sua senha.';
    case 'auth/invalid-email':
      return 'O endereço de e-mail introduzido não é válido.';
    case 'auth/weak-password':
      return 'A senha é demasiado fraca. Utilize pelo menos 6 caracteres com letras e números.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'E-mail ou senha incorrectos. Verifique os seus dados e tente novamente.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos antes de tentar novamente.';
    case 'auth/user-disabled':
      return 'Esta conta foi desactivada. Contacte a administração do Exame Master.';
    case 'auth/operation-not-allowed':
      return 'O método de autenticação por E-mail/Senha ainda não está activado no Firebase Authentication.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'A janela de autenticação Google foi fechada antes de concluir. Tente novamente e mantenha o popup aberto até terminar.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela de autenticação Google. Permita popups para este site.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'este domínio';
      return `Domínio (${host}) não autorizado para Google Sign-In no Firebase Authentication. Definir no firebaseConfig não basta: adicione "${host}" na Consola Firebase em Authentication → Definições → Domínios autorizados, ou entre usando E-mail e Senha.`;
    }
    default:
      return 'Não foi possível concluir a autenticação. Verifique a ligação e tente novamente.';
  }
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudAccount, setCloudAccount] = useState<UserAccount | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  // Admin session kept strictly in memory (never in localStorage)
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const adminSessionRef = useRef<AdminSession | null>(null);
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [adminLockSeconds, setAdminLockSeconds] = useState<number>(0);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean>(false);

  const pendingStudentDraftRef = useRef<Partial<StudentProfile> | null>(null);
  const googlePopupInFlightRef = useRef<boolean>(false);

  const updateAdminSessionState = useCallback((next: AdminSession | null) => {
    adminSessionRef.current = next;
    setAdminSession(next);
  }, []);

  const refreshAdminAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/auth-status');
      if (!res.ok) return;
      const data = await res.json();
      setAdminConfigured(Boolean(data.configured));
      setAdminLockSeconds(Number(data.lockRemainingSeconds) || 0);
      setSmtpConfigured(Boolean(data.smtpConfigured));
    } catch {
      // Server status unavailable in static-only preview
    }
  }, []);

  useEffect(() => {
    void refreshAdminAuthStatus();
  }, [refreshAdminAuthStatus]);

  const applyPendingStudentDraftIfNeeded = useCallback(
    async (user: FirebaseUser, resolved: UserAccount): Promise<UserAccount> => {
      const draft = pendingStudentDraftRef.current;
      if (!draft || resolved.role !== 'student') return resolved;
      const merged: StudentProfile = {
        ...(resolved as StudentProfile),
        ...draft,
        role: 'student',
        id: user.uid,
        email: (user.email || resolved.email).toLowerCase(),
      };
      try {
        await syncStudentProfileToCloud(merged);
        pendingStudentDraftRef.current = null;
        return merged;
      } catch (err) {
        console.error('Falha ao sincronizar rascunho de estudante após verificação:', err);
        return resolved;
      }
    },
    []
  );

  const refreshCloudProfile = useCallback(async (): Promise<UserAccount | null> => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      setCloudAccount(null);
      setPendingVerificationEmail(null);
      return null;
    }
    if (!activeUser.emailVerified) {
      setPendingVerificationEmail(activeUser.email || null);
      setCloudAccount(null);
      return null;
    }
    setPendingVerificationEmail(null);
    const resolved = await resolveAuthenticatedAccount(activeUser, {
      allowAdminSession: Boolean(adminSessionRef.current),
    });
    const hydrated = await applyPendingStudentDraftIfNeeded(activeUser, resolved);
    setCloudAccount(hydrated);
    return hydrated;
  }, [applyPendingStudentDraftIfNeeded]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        if (!user.emailVerified) {
          setPendingVerificationEmail(user.email || null);
          setCloudAccount(null);
          setAuthReady(true);
          return;
        }
        setPendingVerificationEmail(null);
        try {
          const resolved = await resolveAuthenticatedAccount(user, {
            allowAdminSession: Boolean(adminSessionRef.current),
          });
          const hydrated = await applyPendingStudentDraftIfNeeded(user, resolved);
          setCloudAccount(hydrated);
          setAuthError(null);
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'ADMIN_PORTAL_REQUIRED') {
            setCloudAccount(null);
            setAuthError('Esta conta pertence à administração. Autentique-se através de Acesso administrativo.');
          } else {
            console.error('Erro ao carregar perfil Firebase:', err);
            setAuthError('Não foi possível sincronizar o perfil na nuvem.');
          }
        }
      } else {
        setPendingVerificationEmail(null);
        setCloudAccount(null);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, [applyPendingStudentDraftIfNeeded]);

  const loginAdminPortal = useCallback(
    async (email: string, password: string): Promise<AdminLoginResult> => {
      try {
        const res = await fetch('/api/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
        });
        const isJson = (res.headers.get('content-type') || '').includes('application/json');
        if (!isJson) {
          return {
            ok: false,
            error:
              'O servidor de autenticação administrativa (/api/admin/login) não respondeu em JSON. Certifique-se de que as rotas /api estão activas neste deploy.',
          };
        }
        const data = await res.json();
        if (!res.ok) {
          if (typeof data.lockRemainingSeconds === 'number') {
            setAdminLockSeconds(data.lockRemainingSeconds);
          }
          return {
            ok: false,
            needsBootstrap: Boolean(data.needsBootstrap),
            lockRemainingSeconds: data.lockRemainingSeconds,
            error: data.error || 'Falha na autenticação administrativa.',
          };
        }
        updateAdminSessionState({
          token: data.token,
          email: data.email,
          expiresAt: data.expiresAt,
        });
        setAdminConfigured(true);
        setAdminLockSeconds(0);
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Não foi possível contactar o servidor de autenticação administrativa.',
        };
      }
    },
    [updateAdminSessionState]
  );

  const bootstrapAdminPortal = useCallback(
    async (email: string, password: string): Promise<AdminLoginResult> => {
      try {
        const res = await fetch('/api/admin/bootstrap', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
        });
        const isJson = (res.headers.get('content-type') || '').includes('application/json');
        if (!isJson) {
          return {
            ok: false,
            error:
              'O servidor de autenticação administrativa (/api/admin/bootstrap) não respondeu em JSON. Certifique-se de que as rotas /api estão activas neste deploy.',
          };
        }
        const data = await res.json();
        if (!res.ok) {
          return {
            ok: false,
            error: data.error || 'Falha ao configurar a senha inicial de administrador.',
          };
        }
        updateAdminSessionState({
          token: data.token,
          email: data.email,
          expiresAt: data.expiresAt,
        });
        setAdminConfigured(true);
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'Não foi possível contactar o servidor de autenticação administrativa.',
        };
      }
    },
    [updateAdminSessionState]
  );

  const changeAdminPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<{ ok: boolean; message: string }> => {
      const session = adminSessionRef.current;
      if (!session) {
        return { ok: false, message: 'Sessão administrativa expirada. Autentique-se novamente.' };
      }
      try {
        const res = await fetch('/api/admin/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({ currentPassword, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, message: data.error || 'Não foi possível alterar a senha.' };
        }
        if (typeof data.token === 'string' && typeof data.expiresAt === 'number') {
          updateAdminSessionState({
            token: data.token,
            email: data.email || session.email,
            expiresAt: data.expiresAt,
          });
        }
        return { ok: true, message: data.message || 'Senha administrativa actualizada.' };
      } catch {
        return { ok: false, message: 'Erro de rede ao tentar alterar a senha.' };
      }
    },
    [updateAdminSessionState]
  );

  const logoutAdminPortal = useCallback(async (): Promise<void> => {
    const current = adminSessionRef.current;
    updateAdminSessionState(null);
    if (current) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${current.token}` },
        });
      } catch {
        // Ignore network errors during logout
      }
    }
    if (auth.currentUser?.email?.toLowerCase() === AUTHORIZED_ADMIN_EMAIL) {
      await signOut(auth);
      setFirebaseUser(null);
      setCloudAccount(null);
    }
  }, [updateAdminSessionState]);

  const registerStudentWithEmail = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      studentDraft?: Partial<StudentProfile>;
    }): Promise<EmailAuthResult> => {
      const cleanEmail = input.email.trim().toLowerCase();
      if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
        const msg = 'Este endereço pertence à administração e não pode ser registado no cadastro público.';
        setAuthError(msg);
        return { account: null, error: msg };
      }
      setIsLoggingIn(true);
      setAuthError(null);
      try {
        pendingStudentDraftRef.current = {
          ...(input.studentDraft || {}),
          role: 'student',
          name: input.name.trim(),
          email: cleanEmail,
        };
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
        if (input.name.trim()) {
          await updateProfile(cred.user, { displayName: input.name.trim() });
        }
        await sendEmailVerification(cred.user);
        setFirebaseUser(cred.user);
        setPendingVerificationEmail(cleanEmail);
        setCloudAccount(null);
        return {
          account: null,
          needsEmailVerification: true,
        };
      } catch (err) {
        pendingStudentDraftRef.current = null;
        const msg = mapFirebaseAuthError(err);
        setAuthError(msg);
        return { account: null, error: msg };
      } finally {
        setIsLoggingIn(false);
      }
    },
    []
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<EmailAuthResult> => {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
        const msg = 'Esta conta pertence à administração. Utilize a secção Acesso administrativo.';
        setAuthError(msg);
        return { account: null, error: msg };
      }
      setIsLoggingIn(true);
      setAuthError(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        setFirebaseUser(cred.user);
        if (!cred.user.emailVerified) {
          setPendingVerificationEmail(cred.user.email || cleanEmail);
          setCloudAccount(null);
          return {
            account: null,
            needsEmailVerification: true,
            error: 'Verifique a sua caixa de entrada e confirme o seu e-mail antes de continuar.',
          };
        }
        setPendingVerificationEmail(null);
        const resolved = await resolveAuthenticatedAccount(cred.user, { allowAdminSession: false });
        const hydrated = await applyPendingStudentDraftIfNeeded(cred.user, resolved);
        setCloudAccount(hydrated);
        return { account: hydrated, needsEmailVerification: false };
      } catch (err) {
        const msg = mapFirebaseAuthError(err);
        setAuthError(msg);
        return { account: null, error: msg };
      } finally {
        setIsLoggingIn(false);
      }
    },
    [applyPendingStudentDraftIfNeeded]
  );

  const authenticateTeacherForInvite = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
    }): Promise<{ firebaseUser: FirebaseUser | null; needsEmailVerification?: boolean; error?: string }> => {
      const cleanEmail = input.email.trim().toLowerCase();
      if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
        return { firebaseUser: null, error: 'O e-mail administrativo não pode ser activado como docente.' };
      }
      setIsLoggingIn(true);
      setAuthError(null);
      try {
        try {
          const cred = await createUserWithEmailAndPassword(auth, cleanEmail, input.password);
          if (input.name.trim()) {
            await updateProfile(cred.user, { displayName: input.name.trim() });
          }
          await sendEmailVerification(cred.user);
          setFirebaseUser(cred.user);
          setPendingVerificationEmail(cleanEmail);
          return { firebaseUser: cred.user, needsEmailVerification: !cred.user.emailVerified };
        } catch (createErr: unknown) {
          const createCode = (createErr as { code?: string })?.code || '';
          if (createCode === 'auth/email-already-in-use') {
            const cred = await signInWithEmailAndPassword(auth, cleanEmail, input.password);
            setFirebaseUser(cred.user);
            if (!cred.user.emailVerified) {
              await sendEmailVerification(cred.user);
              setPendingVerificationEmail(cleanEmail);
              return { firebaseUser: cred.user, needsEmailVerification: true };
            }
            setPendingVerificationEmail(null);
            return { firebaseUser: cred.user, needsEmailVerification: false };
          }
          throw createErr;
        }
      } catch (err) {
        const msg = mapFirebaseAuthError(err);
        setAuthError(msg);
        return { firebaseUser: null, error: msg };
      } finally {
        setIsLoggingIn(false);
      }
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string): Promise<{ ok: boolean; message: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      return { ok: false, message: 'Introduza o endereço de e-mail da sua conta.' };
    }
    if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
      return {
        ok: false,
        message: 'A senha administrativa é gerida exclusivamente no painel de Acesso administrativo.',
      };
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return {
        ok: true,
        message: `Enviámos um link de recuperação de senha para ${cleanEmail}. Verifique a caixa de entrada e spam.`,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const active = auth.currentUser;
    if (!active) {
      return { ok: false, message: 'Nenhuma conta pendente encontrada.' };
    }
    try {
      await sendEmailVerification(active);
      return {
        ok: true,
        message: `E-mail de confirmação reenviado para ${active.email}.`,
      };
    } catch (err) {
      return { ok: false, message: mapFirebaseAuthError(err) };
    }
  }, []);

  const checkEmailVerificationAndResolve = useCallback(async (): Promise<{
    verified: boolean;
    account: UserAccount | null;
    error?: string;
  }> => {
    const active = auth.currentUser;
    if (!active) {
      return { verified: false, account: null, error: 'Sessão não encontrada.' };
    }
    try {
      await active.reload();
      await active.getIdToken(true);
      if (!active.emailVerified) {
        return {
          verified: false,
          account: null,
          error: 'O e-mail ainda não foi confirmado. Clique no link enviado para a sua caixa de entrada e tente novamente.',
        };
      }
      setPendingVerificationEmail(null);
      const resolved = await resolveAuthenticatedAccount(active, {
        allowAdminSession: Boolean(adminSessionRef.current),
      });
      const hydrated = await applyPendingStudentDraftIfNeeded(active, resolved);
      setCloudAccount(hydrated);
      return { verified: true, account: hydrated };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao confirmar verificação.';
      return { verified: false, account: null, error: msg };
    }
  }, [applyPendingStudentDraftIfNeeded]);

  const signInWithGoogle = useCallback(async (): Promise<UserAccount | null> => {
    if (googlePopupInFlightRef.current) {
      return null;
    }
    googlePopupInFlightRef.current = true;
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = (cred.user.email || '').trim().toLowerCase();
      if (email === AUTHORIZED_ADMIN_EMAIL && !adminSessionRef.current) {
        await signOut(auth);
        setFirebaseUser(null);
        setCloudAccount(null);
        setAuthError(
          'Esta conta pertence à administração. Autentique-se primeiro em Acesso administrativo.'
        );
        return null;
      }

      setFirebaseUser(cred.user);
      setPendingVerificationEmail(null);
      const resolved = await resolveAuthenticatedAccount(cred.user, {
        allowAdminSession: Boolean(adminSessionRef.current),
      });
      setCloudAccount(resolved);
      return resolved;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const errMsg = err instanceof Error ? err.message : '';
      if (errMsg === 'ADMIN_PORTAL_REQUIRED') {
        await signOut(auth);
        setFirebaseUser(null);
        setCloudAccount(null);
        setAuthError(
          'Esta conta pertence à administração. Autentique-se primeiro em Acesso administrativo.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // Expected user cancellation — surface UI guidance without triggering error telemetry
        setAuthError(mapFirebaseAuthError(err));
      } else {
        setAuthError(mapFirebaseAuthError(err));
        console.warn('Firebase Google Sign-In failed:', code || errMsg);
      }
      return null;
    } finally {
      googlePopupInFlightRef.current = false;
      setIsLoggingIn(false);
    }
  }, []);

  const signOutFirebase = useCallback(async (): Promise<void> => {
    try {
      await logoutAdminPortal();
      await signOut(auth);
      pendingStudentDraftRef.current = null;
      setFirebaseUser(null);
      setCloudAccount(null);
      setPendingVerificationEmail(null);
      setAuthError(null);
    } catch (err) {
      console.error('Firebase Sign-Out error:', err);
    }
  }, [logoutAdminPortal]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <FirebaseContext.Provider
      value={{
        firebaseUser,
        authReady,
        cloudAccount,
        isLoggingIn,
        authError,
        pendingVerificationEmail,
        adminSession,
        adminConfigured,
        adminLockSeconds,
        smtpConfigured,
        refreshAdminAuthStatus,
        loginAdminPortal,
        bootstrapAdminPortal,
        changeAdminPassword,
        logoutAdminPortal,
        registerStudentWithEmail,
        signInWithEmail,
        authenticateTeacherForInvite,
        sendPasswordReset,
        resendVerificationEmail,
        checkEmailVerificationAndResolve,
        signInWithGoogle,
        signOutFirebase,
        refreshCloudProfile,
        clearAuthError,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase deve ser usado dentro de <FirebaseProvider>');
  }
  return ctx;
}
