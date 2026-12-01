import React, { useState, useEffect } from 'react';
import {
  UserRole,
  StudentProfile,
  TeacherInvitation,
  UserAccount,
} from '../types';
import {
  UNIVERSITIES,
  SUBJECTS,
  MOZ_PROVINCES,
  INITIAL_TEACHER_INVITATIONS,
  initialAdminProfile,
} from '../data/mockData';
import {
  GraduationCap,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  X,
  UserPlus,
  Lock,
  KeyRound,
  AlertCircle,
  Mail,
  LogOut,
  Cloud,
  LogIn,
  RefreshCw,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  acceptTeacherInvitationAtomically,
  fetchInvitedTeacherTokensForEmail,
  logAuditEventToCloud,
} from '../services/firestoreSync';
import { AUTHORIZED_ADMIN_EMAIL, isInvitationExpired } from '../services/rbac';

export type AuthModalMode = 'login' | 'register' | 'accept_invite' | 'admin';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  onLogin: (account: UserAccount) => void;
  initialRole?: UserRole;
  initialMode?: AuthModalMode;
  initialInviteToken?: string;
  invitations?: TeacherInvitation[];
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLogin,
  initialMode = 'login',
  initialInviteToken,
  invitations: externalInvitations,
}) => {
  const {
    firebaseUser,
    cloudAccount,
    isLoggingIn,
    authError,
    pendingVerificationEmail,
    adminConfigured,
    adminLockSeconds,
    refreshAdminAuthStatus,
    loginAdminPortal,
    bootstrapAdminPortal,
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
  } = useFirebase();

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isValidatingCloudToken, setIsValidatingCloudToken] = useState(false);
  const [isSubmittingCloud, setIsSubmittingCloud] = useState(false);

  // Login & Password Reset state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showResetBox, setShowResetBox] = useState(false);
  const [resetEmail, setResetEmail] = useState('');

  // Public Student Registration state (role always forced to 'student')
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPassword, setStudentPassword] = useState('');
  const [studentConfirmPassword, setStudentConfirmPassword] = useState('');
  const [studentPhone, setStudentPhone] = useState('+258 ');
  const [studentUniversity, setStudentUniversity] = useState(UNIVERSITIES[0].name);
  const [studentCourse, setStudentCourse] = useState('Engenharia Informática');
  const [studentYear, setStudentYear] = useState<number>(2025);
  const [studentCutoffScore, setStudentCutoffScore] = useState<number>(14.5);
  const [studentProvince, setStudentProvince] = useState(MOZ_PROVINCES[0]);
  const [studentSubjects, setStudentSubjects] = useState<string[]>(['Matemática']);

  // Teacher Invitation Activation state
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [validatedInvite, setValidatedInvite] = useState<TeacherInvitation | null>(null);
  const [inviteTokenError, setInviteTokenError] = useState<string | null>(null);
  const [activeTeacherName, setActiveTeacherName] = useState('');
  const [activeTeacherPhone, setActiveTeacherPhone] = useState('+258 ');
  const [activeTeacherStaffId, setActiveTeacherStaffId] = useState('');
  const [activeTeacherPassword, setActiveTeacherPassword] = useState('');
  const [activeTeacherConfirmPassword, setActiveTeacherConfirmPassword] = useState('');
  const [teacherAwaitingVerification, setTeacherAwaitingVerification] = useState(false);
  const [inviteLookupEmail, setInviteLookupEmail] = useState('');
  const [inviteLookupPassword, setInviteLookupPassword] = useState('');
  const [showTeacherEmailAuth, setShowTeacherEmailAuth] = useState(false);
  const [preVerifyAwaitingEmail, setPreVerifyAwaitingEmail] = useState(false);

  // Admin Portal Login / Bootstrap state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminBootstrapConfirm, setAdminBootstrapConfirm] = useState('');
  const [needsBootstrap, setNeedsBootstrap] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setInfoMsg(null);
    clearAuthError();
    if (initialInviteToken && initialInviteToken.trim()) {
      setMode('accept_invite');
      setInviteTokenInput(initialInviteToken.trim());
      void validateToken(initialInviteToken.trim());
    } else {
      setMode(initialMode);
    }
    if (initialMode === 'admin') {
      void refreshAdminAuthStatus();
    }
  }, [isOpen, initialMode, initialInviteToken]);

  useEffect(() => {
    if (mode === 'admin') {
      void refreshAdminAuthStatus();
      if (adminConfigured === false) {
        setNeedsBootstrap(true);
      }
    }
  }, [mode, adminConfigured, refreshAdminAuthStatus]);

  if (!isOpen) return null;

  const getAvailableInvitations = (): TeacherInvitation[] => {
    if (externalInvitations && externalInvitations.length > 0) {
      return externalInvitations;
    }
    try {
      const saved = localStorage.getItem('em_teacher_invitations');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return INITIAL_TEACHER_INVITATIONS;
  };

  const toggleStudentSubject = (sub: string) => {
    if (studentSubjects.includes(sub)) {
      if (studentSubjects.length > 1) {
        setStudentSubjects(studentSubjects.filter((s) => s !== sub));
      }
    } else {
      setStudentSubjects([...studentSubjects, sub]);
    }
  };

  // -----------------------------------------------------------------
  // 1. SIGN IN (ALUNOS E PROFESSORES ACTIVOS)
  // -----------------------------------------------------------------
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = loginEmail.trim().toLowerCase();
    if (!cleanEmail || !loginPassword) {
      setErrorMsg('Introduza o seu e-mail e palavra-passe.');
      return;
    }

    if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
      setErrorMsg(
        'Esta conta pertence à administração central. Clique em "Acesso administrativo" no rodapé para entrar.'
      );
      return;
    }

    const result = await signInWithEmail(cleanEmail, loginPassword);
    if (result.needsEmailVerification) {
      setErrorMsg(
        result.error ||
          'A sua conta ainda aguarda confirmação de e-mail. Verifique a sua caixa de entrada.'
      );
      return;
    }
    if (result.error || !result.account) {
      setErrorMsg(result.error || 'Falha na autenticação.');
      return;
    }

    onLogin(result.account);
    onClose();
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await sendPasswordReset(resetEmail || loginEmail);
    if (res.ok) {
      setInfoMsg(res.message);
      setShowResetBox(false);
    } else {
      setErrorMsg(res.message);
    }
  };

  // -----------------------------------------------------------------
  // 2. PUBLIC STUDENT REGISTRATION (EXCLUSIVELY ALUNO)
  // -----------------------------------------------------------------
  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanName = studentName.trim();
    const cleanEmail = studentEmail.trim().toLowerCase();

    if (cleanName.length < 3) {
      setErrorMsg('Introduza o seu nome completo (mínimo 3 caracteres).');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Introduza um endereço de e-mail válido.');
      return;
    }
    if (cleanEmail === AUTHORIZED_ADMIN_EMAIL) {
      setErrorMsg('Este endereço está reservado à administração e não pode ser registado publicamente.');
      return;
    }
    if (studentPassword.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (studentPassword !== studentConfirmPassword) {
      setErrorMsg('As palavras-passe introduzidas não coincidem.');
      return;
    }

    // Role is ALWAYS locked to 'student'
    const draft: Partial<StudentProfile> = {
      role: 'student',
      name: cleanName,
      email: cleanEmail,
      phone: studentPhone.trim(),
      targetUniversity: studentUniversity,
      targetCourse: studentCourse.trim() || 'Ensino Superior',
      targetYear: Number(studentYear) || 2025,
      targetCutoffScore: Number(studentCutoffScore) || 14.5,
      province: studentProvince,
      enrolledSubjects: studentSubjects.length > 0 ? studentSubjects : ['Matemática'],
    };

    const result = await registerStudentWithEmail({
      name: cleanName,
      email: cleanEmail,
      password: studentPassword,
      studentDraft: draft,
    });

    if (result.error) {
      setErrorMsg(result.error);
      return;
    }

    if (result.needsEmailVerification) {
      setInfoMsg(
        `Conta de aluno criada para ${cleanEmail}. Enviámos um link de confirmação para o seu e-mail.`
      );
      return;
    }

    if (result.account) {
      onLogin(result.account);
      onClose();
    }
  };

  // -----------------------------------------------------------------
  // 3. TEACHER INVITATION VALIDATION & ACTIVATION
  // -----------------------------------------------------------------
  const validateToken = async (tokenToTest: string, emailOverride?: string) => {
    setInviteTokenError(null);
    setValidatedInvite(null);
    setTeacherAwaitingVerification(false);

    const clean = tokenToTest.trim().toUpperCase();
    if (!clean) {
      setInviteTokenError('Por favor introduza o token de convite.');
      return;
    }

    let currentInvites = getAvailableInvitations();
    const emailForCloudLookup = (emailOverride || firebaseUser?.email || '').trim().toLowerCase();

    if (emailForCloudLookup) {
      try {
        setIsValidatingCloudToken(true);
        const cloudInvites = await fetchInvitedTeacherTokensForEmail(emailForCloudLookup);
        if (cloudInvites.length > 0) {
          const cloudIds = new Set(cloudInvites.map((c) => c.id));
          currentInvites = [
            ...cloudInvites,
            ...currentInvites.filter((c) => !cloudIds.has(c.id)),
          ];
        }
      } catch (err) {
        console.error('Falha ao consultar convites no Firestore:', err);
      } finally {
        setIsValidatingCloudToken(false);
      }
    }

    const matched = currentInvites.find((i) => i.token.trim().toUpperCase() === clean);

    if (!matched) {
      setInviteTokenError(
        firebaseUser
          ? 'Token de convite não encontrado para o e-mail autenticado. Verifique o código ou solicite novo convite ao administrador.'
          : 'Token de convite não encontrado. Se o convite foi emitido na nuvem Firebase, autentique-se primeiro ou confirme o código com o administrador.'
      );
      return;
    }

    if (matched.status === 'USED') {
      setInviteTokenError(
        `Este convite já foi utilizado anteriormente${matched.usedAt ? ` em ${matched.usedAt}` : ''}. Convites docentes são de utilização única.`
      );
      return;
    }

    if (matched.status === 'REVOKED') {
      setInviteTokenError('Este convite foi revogado pela administração central do Exame Master.');
      return;
    }

    if (isInvitationExpired(matched)) {
      setInviteTokenError(
        `Este convite expirou em ${matched.expiresAt}. Solicite ao administrador o reenvio do convite.`
      );
      return;
    }

    setValidatedInvite(matched);
    if (matched.fullName) {
      setActiveTeacherName(matched.fullName);
    }
  };

  const completeAtomicTeacherActivation = async (
    userForActivation: NonNullable<typeof firebaseUser>,
    invite: TeacherInvitation
  ) => {
    const signedEmail = (userForActivation.email || '').trim().toLowerCase();
    if (signedEmail !== invite.email.trim().toLowerCase()) {
      setErrorMsg(
        `Este convite pertence exclusivamente a ${invite.email}, mas a sessão actual está autenticada como ${userForActivation.email}.`
      );
      return;
    }

    if (!userForActivation.emailVerified) {
      setTeacherAwaitingVerification(true);
      setInfoMsg(
        `Enviámos um link de verificação para ${invite.email}. Confirme o e-mail e clique em "Concluir Ativação".`
      );
      return;
    }

    try {
      setIsSubmittingCloud(true);
      const activatedTeacher = await acceptTeacherInvitationAtomically({
        firebaseUser: userForActivation,
        invitation: invite,
        teacherName: activeTeacherName.trim() || invite.fullName || 'Docente Exame Master',
        phone: activeTeacherPhone.trim(),
        staffId: activeTeacherStaffId.trim() || undefined,
      });

      const nowFormatted =
        'Hoje às ' +
        new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });

      await logAuditEventToCloud(
        {
          id: `log-${Date.now()}`,
          timestamp: nowFormatted,
          action: 'ATIVAÇÃO_CONTA_DOCENTE',
          userEmail: invite.email,
          adminResponsible: invite.invitedByAdminEmail,
          affectedUserEmail: invite.email,
          operationType: 'ATIVAR_DOCENTE_POR_CONVITE',
          previousStatus: 'INVITED',
          newStatus: 'ACTIVE',
          details: `Docente ${activatedTeacher.name} (${invite.email}) activou o token único ${invite.token}.`,
          status: 'SUCESSO',
        },
        userForActivation.uid
      );

      // Update local mirror
      try {
        const updatedInvites = getAvailableInvitations().map((item) =>
          item.id === invite.id ? { ...item, status: 'USED' as const, usedAt: nowFormatted } : item
        );
        localStorage.setItem('em_teacher_invitations', JSON.stringify(updatedInvites));
      } catch {
        // ignore storage failures
      }

      await refreshCloudProfile();
      onLogin(activatedTeacher);
      onClose();
    } catch (err) {
      console.error('Erro na ativação docente:', err);
      setErrorMsg(
        'Não foi possível activar o convite no Firebase. Confirme se o convite ainda está válido e associado ao seu e-mail.'
      );
    } finally {
      setIsSubmittingCloud(false);
    }
  };

  const handleTeacherActivationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!validatedInvite) {
      setErrorMsg('Valide primeiro o token de convite.');
      return;
    }
    if (isInvitationExpired(validatedInvite) || validatedInvite.status !== 'INVITED') {
      setErrorMsg('Este convite já expirou ou já não se encontra activo.');
      return;
    }
    if (activeTeacherName.trim().length < 3) {
      setErrorMsg('Introduza o seu nome completo.');
      return;
    }

    // If user is already signed in with the matching email
    if (
      firebaseUser &&
      (firebaseUser.email || '').trim().toLowerCase() === validatedInvite.email.trim().toLowerCase()
    ) {
      await completeAtomicTeacherActivation(firebaseUser, validatedInvite);
      return;
    }

    if (activeTeacherPassword.length < 6) {
      setErrorMsg('Defina uma palavra-passe com pelo menos 6 caracteres para a sua conta docente.');
      return;
    }
    if (activeTeacherPassword !== activeTeacherConfirmPassword) {
      setErrorMsg('As palavras-passe introduzidas não coincidem.');
      return;
    }

    const authResult = await authenticateTeacherForInvite({
      name: activeTeacherName.trim(),
      email: validatedInvite.email,
      password: activeTeacherPassword,
    });

    if (authResult.error || !authResult.firebaseUser) {
      setErrorMsg(authResult.error || 'Não foi possível autenticar a conta do docente.');
      return;
    }

    if (authResult.needsEmailVerification) {
      setTeacherAwaitingVerification(true);
      setInfoMsg(
        `Credencial criada! Enviámos um e-mail de verificação para ${validatedInvite.email}. Confirme-o e clique em "Já confirmei o e-mail".`
      );
      return;
    }

    await completeAtomicTeacherActivation(authResult.firebaseUser, validatedInvite);
  };

  // -----------------------------------------------------------------
  // 4. EXCLUSIVE ADMIN PORTAL AUTHENTICATION
  // -----------------------------------------------------------------
  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = adminEmail.trim().toLowerCase();
    if (cleanEmail !== AUTHORIZED_ADMIN_EMAIL) {
      setErrorMsg('Acesso administrativo negado. Este endereço não está autorizado.');
      return;
    }

    if (needsBootstrap || adminConfigured === false) {
      if (adminPassword.length < 6) {
        setErrorMsg('A senha administrativa inicial deve ter pelo menos 6 caracteres.');
        return;
      }
      if (adminPassword !== adminBootstrapConfirm) {
        setErrorMsg('A confirmação da senha inicial não coincide.');
        return;
      }
      const res = await bootstrapAdminPortal(cleanEmail, adminPassword);
      if (!res.ok) {
        setErrorMsg(res.error || 'Falha ao configurar a senha inicial de administrador.');
        return;
      }
      onLogin({
        ...initialAdminProfile,
        email: AUTHORIZED_ADMIN_EMAIL,
      });
      onClose();
      return;
    }

    const res = await loginAdminPortal(cleanEmail, adminPassword);
    if (!res.ok) {
      if (res.needsBootstrap) {
        setNeedsBootstrap(true);
        setInfoMsg(
          'Primeira configuração do servidor detectada: defina a senha inicial exclusiva do administrador.'
        );
      }
      setErrorMsg(res.error || 'Credenciais administrativas inválidas.');
      return;
    }

    onLogin({
      ...initialAdminProfile,
      email: AUTHORIZED_ADMIN_EMAIL,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-xl w-full border border-stone-200 shadow-2xl my-auto overflow-hidden animate-fade-in flex flex-col max-h-[92vh]">
        {/* Top Header */}
        <div
          className={`${
            mode === 'admin' ? 'bg-slate-900' : 'bg-emerald-950'
          } text-white p-5 sm:p-6 relative shrink-0 transition-colors`}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="absolute top-5 right-5 text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2 text-xs text-amber-300 font-mono tracking-wider uppercase mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>
              {mode === 'admin'
                ? 'Acesso Administrativo Restrito · Exame Master'
                : 'Portal Oficial Exame Master · Autenticação'}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight">
            {mode === 'login' && 'Entrar no Exame Master'}
            {mode === 'register' && 'Cadastro de Novo Aluno'}
            {mode === 'accept_invite' && 'Ativar Convite de Professor'}
            {mode === 'admin' && 'Autenticação Exclusiva do Administrador'}
          </h2>
          <p className="text-xs sm:text-sm text-white/80 mt-1">
            {mode === 'admin'
              ? 'Área restrita e separada do acesso público. Apenas a identidade administrativa autorizada é aceite.'
              : 'O cadastro público cria exclusivamente contas de Aluno. Professores entram mediante convite administrativo.'}
          </p>
        </div>

        {/* Mode Switcher Tabs (hidden in exclusive Admin view) */}
        {mode !== 'admin' && (
          <div className="flex border-b border-stone-200 bg-stone-50 px-4 sm:px-6 pt-3 text-xs font-semibold shrink-0 gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`pb-3 px-3 sm:px-4 flex items-center space-x-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
                mode === 'login'
                  ? 'border-emerald-800 text-emerald-900 font-bold'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Entrar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`pb-3 px-3 sm:px-4 flex items-center space-x-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
                mode === 'register'
                  ? 'border-emerald-800 text-emerald-900 font-bold'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Cadastro (Alunos)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('accept_invite');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`pb-3 px-3 sm:px-4 flex items-center space-x-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
                mode === 'accept_invite'
                  ? 'border-amber-600 text-amber-900 font-bold'
                  : 'border-transparent text-stone-500 hover:text-stone-800'
              }`}
            >
              <KeyRound className="w-4 h-4 text-amber-600" />
              <span>Convite Docente</span>
            </button>
          </div>
        )}

        {/* PENDING EMAIL VERIFICATION BANNER (for Email/Password Students) */}
        {pendingVerificationEmail && mode !== 'accept_invite' && mode !== 'admin' ? (
          <div className="p-6 space-y-5 overflow-y-auto flex-1">
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3 text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
                <Mail className="w-6 h-6" />
              </div>
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Confirme o seu endereço de E-mail
              </h3>
              <p className="text-xs text-stone-700 leading-relaxed">
                Enviámos um link de verificação para{' '}
                <strong className="font-mono text-emerald-900">{pendingVerificationEmail}</strong>.
                Abra a sua caixa de entrada (ou spam), clique no link e depois confirme abaixo.
              </p>
            </div>

            {errorMsg && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl text-xs flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>{infoMsg}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={async () => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  const res = await checkEmailVerificationAndResolve();
                  if (res.verified && res.account) {
                    onLogin(res.account);
                    onClose();
                  } else {
                    setErrorMsg(res.error || 'O e-mail ainda não foi confirmado.');
                  }
                }}
                className="w-full py-3 bg-emerald-800 hover:bg-emerald-900 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center space-x-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Já confirmei o meu e-mail — Aceder ao Painel</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await resendVerificationEmail();
                    if (res.ok) setInfoMsg(res.message);
                    else setErrorMsg(res.message);
                  }}
                  className="py-2.5 border border-stone-300 hover:bg-stone-50 text-stone-800 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reenviar link</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await signOutFirebase();
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="py-2.5 border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Usar outra conta</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* ======================================================== */}
            {/* VIEW 1: ENTRAR (LOGIN ALUNOS E PROFESSORES) */}
            {/* ======================================================== */}
            {mode === 'login' && (
              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                {firebaseUser && cloudAccount && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-emerald-950">
                        Sessão activa: {cloudAccount.name}
                      </div>
                      <div className="text-emerald-800 font-mono text-[11px]">
                        {cloudAccount.email} · Papel: {cloudAccount.role.toUpperCase()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onLogin(cloudAccount);
                        onClose();
                      }}
                      className="px-3.5 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg font-bold cursor-pointer shrink-0"
                    >
                      Continuar
                    </button>
                  </div>
                )}

                {(errorMsg || authError) && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{errorMsg || authError}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl text-xs flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {!showResetBox ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Endereço de E-mail *</label>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        placeholder="seu.email@exemplo.com"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        className="w-full text-xs p-3 border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-800 font-mono"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-stone-800">Palavra-passe *</label>
                        <button
                          type="button"
                          onClick={() => {
                            setShowResetBox(true);
                            setResetEmail(loginEmail);
                            setErrorMsg(null);
                            setInfoMsg(null);
                          }}
                          className="text-[11px] font-semibold text-emerald-800 hover:underline cursor-pointer"
                        >
                          Esqueci a minha senha
                        </button>
                      </div>
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        className="w-full text-xs p-3 border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-800"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="w-full py-3 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center space-x-2 cursor-pointer transition"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{isLoggingIn ? 'A autenticar...' : 'Entrar na Plataforma'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handlePasswordResetSubmit} className="space-y-4 bg-stone-50 p-4 rounded-xl border border-stone-200">
                    <div className="text-xs font-bold text-stone-900">Recuperar Palavra-passe</div>
                    <p className="text-xs text-stone-600">
                      Introduza o seu e-mail para receber o link oficial de redefinição de senha.
                    </p>
                    <input
                      type="email"
                      required
                      placeholder="seu.email@exemplo.com"
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      className="w-full text-xs p-2.5 border border-stone-300 rounded-lg font-mono bg-white"
                    />
                    <div className="flex space-x-2">
                      <button
                        type="button"
                        onClick={() => setShowResetBox(false)}
                        className="flex-1 py-2 border border-stone-300 rounded-lg text-xs font-semibold text-stone-700 hover:bg-white cursor-pointer"
                      >
                        Voltar
                      </button>
                      <button
                        type="submit"
                        className="flex-1 py-2 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        Enviar Link
                      </button>
                    </div>
                  </form>
                )}

                <div className="relative flex py-1 items-center">
                  <div className="grow border-t border-stone-200" />
                  <span className="shrink mx-3 text-[11px] text-stone-400 uppercase font-semibold">
                    ou continuar com
                  </span>
                  <div className="grow border-t border-stone-200" />
                </div>

                <button
                  type="button"
                  disabled={isLoggingIn}
                  onClick={async () => {
                    clearAuthError();
                    setErrorMsg(null);
                    const resolved = await signInWithGoogle();
                    if (resolved) {
                      onLogin(resolved);
                      onClose();
                    }
                  }}
                  className="w-full py-2.5 bg-white hover:bg-stone-50 border border-stone-300 text-stone-900 rounded-xl text-xs font-bold flex items-center justify-center space-x-2 cursor-pointer transition"
                >
                  <Cloud className="w-4 h-4 text-emerald-800" />
                  <span>{isLoggingIn ? 'A autenticar...' : 'Entrar com Conta Google'}</span>
                </button>

                <div className="pt-3 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setMode('register')}
                    className="text-emerald-900 font-bold hover:underline cursor-pointer"
                  >
                    É aluno novo? Criar conta gratuita →
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('admin');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-stone-500 hover:text-slate-900 font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    <Lock className="w-3 h-3" />
                    <span>Acesso administrativo</span>
                  </button>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* VIEW 2: CADASTRO PÚBLICO — EXCLUSIVO PARA ALUNOS */}
            {/* ======================================================== */}
            {mode === 'register' && (
              <form onSubmit={handleStudentSubmit} className="flex flex-col flex-1 overflow-hidden">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-start space-x-3 text-xs text-emerald-950">
                    <GraduationCap className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold block">Cadastro Exclusivo de Alunos</span>
                      <span className="text-emerald-900/90 leading-relaxed">
                        Todas as contas criadas por este formulário recebem automaticamente o papel{' '}
                        <strong>ALUNO</strong>. Professores convidados devem usar a aba{' '}
                        <button
                          type="button"
                          onClick={() => setMode('accept_invite')}
                          className="text-amber-800 font-bold underline cursor-pointer"
                        >
                          Convite Docente
                        </button>
                        .
                      </span>
                    </div>
                  </div>

                  {(errorMsg || authError) && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{errorMsg || authError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Nome Completo *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: Armando Cossa"
                        value={studentName}
                        onChange={(e) => setStudentName(e.target.value)}
                        className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Email *</label>
                      <input
                        type="email"
                        required
                        placeholder="seu.email@exemplo.com"
                        value={studentEmail}
                        onChange={(e) => setStudentEmail(e.target.value)}
                        className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800 font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Senha * (mín. 6 caracteres)</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        placeholder="••••••••"
                        value={studentPassword}
                        onChange={(e) => setStudentPassword(e.target.value)}
                        className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Confirmação da Senha *</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        placeholder="••••••••"
                        value={studentConfirmPassword}
                        onChange={(e) => setStudentConfirmPassword(e.target.value)}
                        className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                      />
                    </div>
                  </div>

                  {/* Academic Target Metadata */}
                  <div className="space-y-3 pt-2 border-t border-stone-200">
                    <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                      Metas de Admissão Universitária
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800">Universidade Pretendida</label>
                        <select
                          value={studentUniversity}
                          onChange={(e) => setStudentUniversity(e.target.value)}
                          className="w-full text-xs p-2.5 border border-stone-300 rounded-lg bg-white"
                        >
                          {UNIVERSITIES.map((u) => (
                            <option key={u.code} value={u.name}>
                              {u.name} ({u.code})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800">Curso Pretendido</label>
                        <input
                          type="text"
                          placeholder="Ex: Engenharia Informática"
                          value={studentCourse}
                          onChange={(e) => setStudentCourse(e.target.value)}
                          className="w-full text-xs p-2.5 border border-stone-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800">Contacto</label>
                        <input
                          type="text"
                          value={studentPhone}
                          onChange={(e) => setStudentPhone(e.target.value)}
                          className="w-full text-xs p-2.5 border border-stone-300 rounded-lg font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800">Província</label>
                        <select
                          value={studentProvince}
                          onChange={(e) => setStudentProvince(e.target.value)}
                          className="w-full text-xs p-2.5 border border-stone-300 rounded-lg bg-white"
                        >
                          {MOZ_PROVINCES.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 col-span-2 sm:col-span-1">
                        <label className="text-xs font-bold text-stone-800">Ano / Meta</label>
                        <div className="flex space-x-1.5">
                          <input
                            type="number"
                            value={studentYear}
                            onChange={(e) => setStudentYear(Number(e.target.value))}
                            className="w-1/2 text-xs p-2 border border-stone-300 rounded-lg font-mono"
                          />
                          <input
                            type="number"
                            step="0.5"
                            min="10"
                            max="20"
                            value={studentCutoffScore}
                            onChange={(e) => setStudentCutoffScore(Number(e.target.value))}
                            className="w-1/2 text-xs p-2 border border-stone-300 rounded-lg font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Disciplinas de Preparação:</label>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {SUBJECTS.map((sub) => {
                          const isChecked = studentSubjects.includes(sub);
                          return (
                            <button
                              type="button"
                              key={sub}
                              onClick={() => toggleStudentSubject(sub)}
                              className={`px-3 py-1 text-xs rounded-full border transition cursor-pointer ${
                                isChecked
                                  ? 'bg-emerald-800 text-white border-emerald-900 font-semibold'
                                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-stone-300'
                              }`}
                            >
                              {isChecked && '✓ '}
                              {sub}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 bg-white border-t border-stone-200 px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="text-xs font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Já tenho conta
                  </button>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 border border-stone-300 text-stone-700 hover:bg-stone-50 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isLoggingIn}
                      className="px-6 py-2.5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-1.5 cursor-pointer"
                    >
                      <span>{isLoggingIn ? 'A criar conta...' : 'Criar Conta de Aluno'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* ======================================================== */}
            {/* VIEW 3: ATIVAR CONVITE DOCENTE */}
            {/* ======================================================== */}
            {mode === 'accept_invite' && (
              <div className="flex flex-col flex-1 overflow-hidden">
                <div className="p-6 space-y-4 overflow-y-auto flex-1">
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start space-x-3 text-xs text-amber-950">
                    <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="font-bold text-sm block">Ativação Exclusiva por Convite</span>
                      <p className="leading-relaxed text-amber-900/90">
                        Professores não possuem cadastro público. Introduza o token seguro recebido do Administrador para activar o seu perfil docente.
                      </p>
                    </div>
                  </div>

                  {inviteTokenError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{inviteTokenError}</span>
                    </div>
                  )}

                  {(errorMsg || authError) && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{errorMsg || authError}</span>
                    </div>
                  )}

                  {infoMsg && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl text-xs flex items-center space-x-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                      <span>{infoMsg}</span>
                    </div>
                  )}

                  {!validatedInvite ? (
                    <div className="space-y-4 bg-stone-50 p-5 rounded-2xl border border-stone-200">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800 block">
                          Token de Convite Administrativo *
                        </label>
                        <div className="flex items-center space-x-2">
                          <input
                            type="text"
                            placeholder="MZ-PROF-XXXX-XXXX"
                            value={inviteTokenInput}
                            onChange={(e) => setInviteTokenInput(e.target.value.toUpperCase())}
                            className="flex-1 text-sm p-3 border border-stone-300 rounded-xl font-mono uppercase font-bold text-slate-900 bg-white focus:outline-hidden focus:border-amber-600"
                          />
                          <button
                            type="button"
                            disabled={isValidatingCloudToken}
                            onClick={() => void validateToken(inviteTokenInput)}
                            className="px-5 py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center space-x-1.5 shrink-0"
                          >
                            <ShieldCheck className="w-4 h-4 text-emerald-400" />
                            <span>{isValidatingCloudToken ? 'A validar...' : 'Validar Token'}</span>
                          </button>
                        </div>
                      </div>

                      {!firebaseUser && (
                        <div className="p-3.5 bg-white border border-amber-200 rounded-xl space-y-3 text-xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="text-stone-700">
                              Para validar um convite emitido no Firebase, autentique-se primeiro com o e-mail convidado:
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  clearAuthError();
                                  setErrorMsg(null);
                                  setShowTeacherEmailAuth((prev) => !prev);
                                }}
                                className="px-3 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg font-bold text-xs cursor-pointer"
                              >
                                {showTeacherEmailAuth ? 'Fechar E-mail' : 'Usar E-mail e Senha'}
                              </button>
                              <button
                                type="button"
                                disabled={isLoggingIn}
                                onClick={async () => {
                                  clearAuthError();
                                  setErrorMsg(null);
                                  const resolved = await signInWithGoogle();
                                  if (resolved && inviteTokenInput.trim()) {
                                    void validateToken(inviteTokenInput, resolved.email);
                                  }
                                }}
                                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs cursor-pointer"
                              >
                                {isLoggingIn ? 'A autenticar...' : 'Entrar com Google'}
                              </button>
                            </div>
                          </div>

                          {showTeacherEmailAuth && !preVerifyAwaitingEmail && (
                            <div className="pt-3 border-t border-stone-200 space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <input
                                  type="email"
                                  placeholder="E-mail convidado do docente"
                                  value={inviteLookupEmail}
                                  onChange={(e) => setInviteLookupEmail(e.target.value)}
                                  className="w-full text-xs p-2.5 border border-stone-300 rounded-lg bg-white"
                                />
                                <input
                                  type="password"
                                  placeholder="Senha (mín. 6 caracteres)"
                                  value={inviteLookupPassword}
                                  onChange={(e) => setInviteLookupPassword(e.target.value)}
                                  className="w-full text-xs p-2.5 border border-stone-300 rounded-lg bg-white"
                                />
                              </div>
                              <p className="text-[11px] text-stone-500">
                                Se for o seu primeiro acesso, esta senha será registada para a sua conta docente após confirmar o e-mail.
                              </p>
                              <button
                                type="button"
                                disabled={isLoggingIn}
                                onClick={async () => {
                                  clearAuthError();
                                  setErrorMsg(null);
                                  setInfoMsg(null);
                                  const cleanEmail = inviteLookupEmail.trim().toLowerCase();
                                  if (!cleanEmail || !cleanEmail.includes('@')) {
                                    setErrorMsg('Introduza o endereço de e-mail convidado.');
                                    return;
                                  }
                                  if (inviteLookupPassword.length < 6) {
                                    setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
                                    return;
                                  }
                                  const res = await authenticateTeacherForInvite({
                                    name: activeTeacherName.trim() || 'Docente Exame Master',
                                    email: cleanEmail,
                                    password: inviteLookupPassword,
                                  });
                                  if (res.error || !res.firebaseUser) {
                                    setErrorMsg(res.error || 'Não foi possível autenticar este e-mail.');
                                    return;
                                  }
                                  if (res.needsEmailVerification) {
                                    setPreVerifyAwaitingEmail(true);
                                    setInfoMsg(
                                      `Enviámos um link de verificação para ${cleanEmail}. Confirme na sua caixa de entrada e clique em "Já confirmei — Validar Convite".`
                                    );
                                    return;
                                  }
                                  await validateToken(inviteTokenInput, cleanEmail);
                                }}
                                className="w-full py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-lg text-xs font-bold cursor-pointer"
                              >
                                {isLoggingIn ? 'A autenticar e-mail...' : 'Autenticar E-mail e Validar Convite'}
                              </button>
                            </div>
                          )}

                          {preVerifyAwaitingEmail && (
                            <div className="pt-3 border-t border-amber-200 bg-amber-50/70 p-3 rounded-lg space-y-2 text-center">
                              <p className="text-xs text-stone-800 font-medium">
                                Confirme o link enviado para <strong className="font-mono">{inviteLookupEmail.trim().toLowerCase()}</strong>.
                              </p>
                              <div className="flex flex-wrap gap-2 justify-center">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const check = await checkEmailVerificationAndResolve();
                                    if (check.verified) {
                                      setPreVerifyAwaitingEmail(false);
                                      await validateToken(inviteTokenInput, inviteLookupEmail.trim().toLowerCase());
                                    } else {
                                      setErrorMsg(check.error || 'O e-mail ainda não foi confirmado.');
                                    }
                                  }}
                                  className="px-3.5 py-1.5 bg-emerald-800 hover:bg-emerald-900 text-white rounded-lg text-xs font-bold cursor-pointer"
                                >
                                  Já confirmei — Validar Convite
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const r = await resendVerificationEmail();
                                    if (r.ok) setInfoMsg(r.message);
                                    else setErrorMsg(r.message);
                                  }}
                                  className="px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-semibold text-stone-700 cursor-pointer"
                                >
                                  Reenviar link
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : teacherAwaitingVerification ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 space-y-4 text-center">
                      <Mail className="w-8 h-8 text-amber-700 mx-auto" />
                      <div className="space-y-1">
                        <h3 className="font-serif font-bold text-base text-stone-900">
                          Confirme o e-mail do docente
                        </h3>
                        <p className="text-xs text-stone-700">
                          Clique no link enviado para <strong className="font-mono">{validatedInvite.email}</strong> e depois conclua a activação.
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2 justify-center">
                        <button
                          type="button"
                          onClick={async () => {
                            const check = await checkEmailVerificationAndResolve();
                            if (check.verified && firebaseUser) {
                              setTeacherAwaitingVerification(false);
                              await completeAtomicTeacherActivation(firebaseUser, validatedInvite);
                            } else {
                              setErrorMsg(check.error || 'O e-mail ainda não foi confirmado.');
                            }
                          }}
                          className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                        >
                          Já confirmei o e-mail — Concluir Ativação
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await resendVerificationEmail();
                            if (res.ok) setInfoMsg(res.message);
                            else setErrorMsg(res.message);
                          }}
                          className="px-4 py-2.5 border border-stone-300 bg-white rounded-xl text-xs font-semibold text-stone-700 cursor-pointer"
                        >
                          Reenviar link
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form id="teacher-activation-form" onSubmit={handleTeacherActivationSubmit} className="space-y-4">
                      <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between text-xs text-emerald-950">
                        <div className="flex items-center space-x-2">
                          <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                          <div>
                            <span className="font-bold block">Convite Válido</span>
                            <span className="text-emerald-800">
                              Autorizado por {validatedInvite.invitedByAdminEmail} · Expira em {validatedInvite.expiresAt}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setValidatedInvite(null)}
                          className="text-stone-600 hover:text-stone-900 text-xs underline cursor-pointer"
                        >
                          Trocar Token
                        </button>
                      </div>

                      <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 space-y-2 text-xs">
                        <div>
                          <span className="text-stone-500">E-mail autorizado: </span>
                          <strong className="font-mono text-stone-900">{validatedInvite.email}</strong>
                        </div>
                        <div>
                          <span className="text-stone-500">Instituição: </span>
                          <strong className="text-stone-900">{validatedInvite.institution}</strong>
                        </div>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {validatedInvite.specialties.map((s) => (
                            <span key={s} className="bg-emerald-100 text-emerald-900 font-bold px-2 py-0.5 rounded-full text-[11px]">
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800">Nome Completo do Professor *</label>
                        <input
                          type="text"
                          required
                          placeholder="Ex: Prof. Dr. Patrício Langa"
                          value={activeTeacherName}
                          onChange={(e) => setActiveTeacherName(e.target.value)}
                          className="w-full text-xs p-2.5 border border-stone-300 rounded-lg"
                        />
                      </div>

                      {(!firebaseUser ||
                        (firebaseUser.email || '').trim().toLowerCase() !==
                          validatedInvite.email.trim().toLowerCase()) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-stone-800">Definir Senha Docente *</label>
                            <input
                              type="password"
                              required
                              minLength={6}
                              placeholder="••••••••"
                              value={activeTeacherPassword}
                              onChange={(e) => setActiveTeacherPassword(e.target.value)}
                              className="w-full text-xs p-2.5 border border-stone-300 rounded-lg"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-xs font-bold text-stone-800">Confirmar Senha *</label>
                            <input
                              type="password"
                              required
                              minLength={6}
                              placeholder="••••••••"
                              value={activeTeacherConfirmPassword}
                              onChange={(e) => setActiveTeacherConfirmPassword(e.target.value)}
                              className="w-full text-xs p-2.5 border border-stone-300 rounded-lg"
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-stone-800">Contacto (Opcional)</label>
                          <input
                            type="text"
                            value={activeTeacherPhone}
                            onChange={(e) => setActiveTeacherPhone(e.target.value)}
                            className="w-full text-xs p-2.5 border border-stone-300 rounded-lg font-mono"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-stone-800">Nº Mecanográfico / NUIT</label>
                          <input
                            type="text"
                            placeholder="Opcional"
                            value={activeTeacherStaffId}
                            onChange={(e) => setActiveTeacherStaffId(e.target.value)}
                            className="w-full text-xs p-2.5 border border-stone-300 rounded-lg font-mono"
                          />
                        </div>
                      </div>
                    </form>
                  )}
                </div>

                <div className="shrink-0 bg-white border-t border-stone-200 px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 border border-stone-300 text-stone-700 hover:bg-stone-50 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>

                  {validatedInvite && !teacherAwaitingVerification && (
                    <button
                      type="submit"
                      form="teacher-activation-form"
                      disabled={isSubmittingCloud || isLoggingIn}
                      className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-2 cursor-pointer"
                    >
                      <span>{isSubmittingCloud ? 'A activar...' : 'Ativar Conta Docente'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* VIEW 4: ACESSO EXCLUSIVO DO ADMINISTRADOR */}
            {/* ======================================================== */}
            {mode === 'admin' && (
              <form onSubmit={handleAdminLoginSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
                <div className="bg-slate-900 text-slate-100 rounded-xl p-4 flex items-start space-x-3 text-xs border border-slate-800">
                  <Lock className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-bold block text-white">
                      {needsBootstrap || adminConfigured === false
                        ? 'Configuração Inicial Única do Administrador'
                        : 'Autenticação Exclusiva com Verificação no Servidor'}
                    </span>
                    <span className="text-slate-300 leading-relaxed">
                      {needsBootstrap || adminConfigured === false
                        ? `Defina a senha administrativa inicial para ${AUTHORIZED_ADMIN_EMAIL}. Esta senha será guardada com hash criptográfico no servidor.`
                        : 'Apenas o e-mail administrativo autorizado e a senha validada pelo servidor permitem aceder ao Painel Administrativo.'}
                    </span>
                  </div>
                </div>

                {adminLockSeconds > 0 && (
                  <div className="bg-amber-50 border border-amber-300 text-amber-950 p-3 rounded-xl text-xs font-semibold">
                    Acesso temporariamente bloqueado por segurança ({Math.ceil(adminLockSeconds / 60)} min restantes).
                  </div>
                )}

                {errorMsg && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 p-3 rounded-xl text-xs flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">E-mail Administrativo Autorizado *</label>
                  <input
                    type="email"
                    required
                    autoComplete="username"
                    placeholder="juniormanhate2@gmail.com"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full text-xs p-3 border border-stone-300 rounded-xl font-mono focus:outline-hidden focus:border-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">
                    {needsBootstrap || adminConfigured === false
                      ? 'Nova Senha Administrativa Inicial *'
                      : 'Senha Administrativa *'}
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="••••••"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full text-xs p-3 border border-stone-300 rounded-xl focus:outline-hidden focus:border-slate-900"
                  />
                </div>

                {(needsBootstrap || adminConfigured === false) && (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">
                      Confirmar Senha Inicial *
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="••••••"
                      value={adminBootstrapConfirm}
                      onChange={(e) => setAdminBootstrapConfirm(e.target.value)}
                      className="w-full text-xs p-3 border border-stone-300 rounded-xl focus:outline-hidden focus:border-slate-900"
                    />
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between gap-3 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                      setInfoMsg(null);
                    }}
                    className="text-xs font-semibold text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    ← Voltar ao acesso normal
                  </button>

                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs flex items-center space-x-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-rose-400" />
                    <span>
                      {needsBootstrap || adminConfigured === false
                        ? 'Configurar & Entrar'
                        : 'Autenticar Administrador'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};
