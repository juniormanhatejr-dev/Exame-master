import React, { useState, useEffect } from 'react';
import { 
  UserRole, 
  StudentProfile, 
  TeacherProfile, 
  TeacherInvitation,
  AdminProfile, 
  VisitorProfile, 
  UserAccount,
  AuditLogEntry
} from '../types';
import { 
  UNIVERSITIES, 
  SUBJECTS, 
  MOZ_PROVINCES, 
  INITIAL_REGISTERED_ACCOUNTS, 
  INITIAL_TEACHER_INVITATIONS,
  initialAdminProfile, 
  initialVisitorProfile 
} from '../data/mockData';
import { 
  GraduationCap, 
  BookOpen, 
  ShieldCheck, 
  CheckCircle2, 
  ArrowRight, 
  UserCheck, 
  X, 
  Users, 
  UserPlus, 
  Lock, 
  Award,
  Eye,
  Compass,
  KeyRound,
  Check,
  AlertCircle,
  Building,
  Mail,
  Phone,
  LogOut,
  Cloud
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  acceptTeacherInvitationAtomically,
  fetchInvitedTeacherTokensForEmail,
  logAuditEventToCloud,
  syncStudentProfileToCloud,
} from '../services/firestoreSync';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount;
  onLogin: (account: UserAccount) => void;
  initialRole?: UserRole;
  initialInviteToken?: string;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onLogin,
  initialRole = 'student',
  initialInviteToken
}) => {
  const {
    firebaseUser,
    cloudAccount,
    isLoggingIn,
    authError,
    signInWithGoogle,
    signOutFirebase,
    refreshCloudProfile,
    clearAuthError,
  } = useFirebase();
  const [mode, setMode] = useState<'register' | 'accept_invite' | 'switch'>('register');
  const [isValidatingCloudToken, setIsValidatingCloudToken] = useState(false);
  const [isSubmittingCloud, setIsSubmittingCloud] = useState(false);

  // List of all registered accounts (synced with localStorage)
  const [allAccounts, setAllAccounts] = useState<UserAccount[]>(() => {
    try {
      const saved = localStorage.getItem('em_all_registered_accounts');
      return saved ? JSON.parse(saved) : INITIAL_REGISTERED_ACCOUNTS;
    } catch {
      return INITIAL_REGISTERED_ACCOUNTS;
    }
  });

  // Invitations (synced with localStorage)
  const [invitations, setInvitations] = useState<TeacherInvitation[]>(() => {
    try {
      const saved = localStorage.getItem('em_teacher_invitations');
      return saved ? JSON.parse(saved) : INITIAL_TEACHER_INVITATIONS;
    } catch {
      return INITIAL_TEACHER_INVITATIONS;
    }
  });

  // Form error & success
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // -----------------------------------------------------------------
  // 1. PUBLIC REGISTRATION: STUDENT EXCLUSIVE
  // -----------------------------------------------------------------
  const [studentName, setStudentName] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPhone, setStudentPhone] = useState('+258 ');
  const [studentUniversity, setStudentUniversity] = useState(UNIVERSITIES[0].name);
  const [studentCourse, setStudentCourse] = useState('Engenharia Informática');
  const [studentYear, setStudentYear] = useState<number>(2025);
  const [studentCutoffScore, setStudentCutoffScore] = useState<number>(14.5);
  const [studentSchool, setStudentSchool] = useState('Escola Secundária Josina Machel');
  const [studentProvince, setStudentProvince] = useState(MOZ_PROVINCES[0]);
  const [studentSubjects, setStudentSubjects] = useState<string[]>(['Matemática']);
  const [studentPassword, setStudentPassword] = useState('');
  const [studentConfirmPassword, setStudentConfirmPassword] = useState('');

  // -----------------------------------------------------------------
  // 2. TEACHER INVITATION ACTIVATION (SECTION 2)
  // -----------------------------------------------------------------
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [validatedInvite, setValidatedInvite] = useState<TeacherInvitation | null>(null);
  const [inviteTokenError, setInviteTokenError] = useState<string | null>(null);

  // Fields filled upon valid invitation
  const [activeTeacherName, setActiveTeacherName] = useState('');
  const [activeTeacherPhone, setActiveTeacherPhone] = useState('+258 ');
  const [activeTeacherStaffId, setActiveTeacherStaffId] = useState('');
  const [activeTeacherPassword, setActiveTeacherPassword] = useState('');
  const [activeTeacherConfirmPassword, setActiveTeacherConfirmPassword] = useState('');

  // Auto-switch to invite mode if token passed in props or URL
  useEffect(() => {
    if (initialInviteToken && initialInviteToken.trim()) {
      setMode('accept_invite');
      setInviteTokenInput(initialInviteToken.trim());
      void validateToken(initialInviteToken.trim());
    }
  }, [initialInviteToken, isOpen]);

  // Pre-fill Google account email/name when authenticated
  useEffect(() => {
    if (firebaseUser) {
      if (firebaseUser.displayName && !studentName) {
        setStudentName(firebaseUser.displayName);
      }
      if (firebaseUser.email && !studentEmail) {
        setStudentEmail(firebaseUser.email);
      }
    }
  }, [firebaseUser, isOpen]);

  if (!isOpen) return null;

  const saveAccountToList = (acc: UserAccount) => {
    setAllAccounts(prev => {
      const updated = [acc, ...prev.filter(a => a.id !== acc.id && a.email !== acc.email)];
      try {
        localStorage.setItem('em_all_registered_accounts', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
  };

  const toggleStudentSubject = (sub: string) => {
    if (studentSubjects.includes(sub)) {
      if (studentSubjects.length > 1) {
        setStudentSubjects(studentSubjects.filter(s => s !== sub));
      }
    } else {
      setStudentSubjects([...studentSubjects, sub]);
    }
  };

  // -----------------------------------------------------------------
  // SUBMIT PUBLIC STUDENT REGISTRATION
  // -----------------------------------------------------------------
  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!studentName.trim() || (!firebaseUser && !studentEmail.trim()) || !studentCourse.trim()) {
      setErrorMsg('Por favor preencha o Nome, E-mail e Curso Pretendido.');
      return;
    }

    if (!firebaseUser && studentPassword && studentConfirmPassword && studentPassword !== studentConfirmPassword) {
      setErrorMsg('As palavras-passe introduzidas não coincidem.');
      return;
    }

    const effectiveId = firebaseUser ? firebaseUser.uid : `std-${Date.now()}`;
    const effectiveEmail = firebaseUser?.email
      ? firebaseUser.email.toLowerCase()
      : studentEmail.trim().toLowerCase();

    // Regra: Registo público SEMPRE student
    const newStudent: StudentProfile = {
      role: 'student',
      id: effectiveId,
      name: studentName.trim(),
      email: effectiveEmail,
      phone: studentPhone.trim(),
      targetUniversity: studentUniversity,
      targetCourse: studentCourse.trim(),
      targetYear: Number(studentYear) || 2025,
      targetCutoffScore: Number(studentCutoffScore) || 14.0,
      secondarySchool: studentSchool.trim(),
      province: studentProvince,
      enrolledSubjects: studentSubjects.length > 0 ? studentSubjects : ['Matemática']
    };

    if (firebaseUser) {
      try {
        setIsSubmittingCloud(true);
        await syncStudentProfileToCloud(newStudent);
        await refreshCloudProfile();
      } catch (err) {
        console.error('Erro ao gravar perfil de estudante no Firestore:', err);
        setErrorMsg('Erro ao guardar perfil na nuvem. Verifique a sua ligação e tente novamente.');
        setIsSubmittingCloud(false);
        return;
      } finally {
        setIsSubmittingCloud(false);
      }
    }

    saveAccountToList(newStudent);
    onLogin(newStudent);
    onClose();
  };

  // -----------------------------------------------------------------
  // VALIDATE TEACHER INVITATION TOKEN
  // -----------------------------------------------------------------
  const validateToken = async (tokenToTest: string) => {
    setInviteTokenError(null);
    setValidatedInvite(null);

    const clean = tokenToTest.trim().toUpperCase();
    if (!clean) {
      setInviteTokenError('Por favor introduza o token de convite.');
      return;
    }

    // Fetch fresh invitations from localStorage + Firestore (if signed in)
    let currentInvites = invitations;
    try {
      const saved = localStorage.getItem('em_teacher_invitations');
      if (saved) currentInvites = JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }

    if (firebaseUser?.email) {
      try {
        setIsValidatingCloudToken(true);
        const cloudInvites = await fetchInvitedTeacherTokensForEmail(firebaseUser.email);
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

    const matched = currentInvites.find(i => i.token.trim().toUpperCase() === clean);

    if (!matched) {
      setInviteTokenError(
        firebaseUser
          ? 'Token de convite não encontrado para o e-mail Google autenticado. Verifique o código ou contacte o administrador.'
          : 'Token de convite não encontrado localmente. Se recebeu um convite oficial na nuvem, inicie sessão com Google primeiro.'
      );
      return;
    }

    if (matched.status === 'USED') {
      setInviteTokenError(`Este convite já foi utilizado anteriormente em ${matched.usedAt || 'data anterior'}. Tokens de professor são de utilização única.`);
      return;
    }

    if (matched.status === 'REVOKED') {
      setInviteTokenError('Este convite foi revogado pela administração central do Exame Master.');
      return;
    }

    // Valid invitation!
    setValidatedInvite(matched);
    if (matched.fullName) {
      setActiveTeacherName(matched.fullName);
    }
  };

  // -----------------------------------------------------------------
  // SUBMIT TEACHER ACTIVATION WITH VALIDATED INVITATION
  // -----------------------------------------------------------------
  const handleTeacherActivationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!validatedInvite) {
      setErrorMsg('Por favor valide o token de convite antes de continuar.');
      return;
    }

    if (!activeTeacherName.trim()) {
      setErrorMsg('Por favor introduza o seu Nome Completo.');
      return;
    }

    if (!firebaseUser && activeTeacherPassword && activeTeacherConfirmPassword && activeTeacherPassword !== activeTeacherConfirmPassword) {
      setErrorMsg('As palavras-passe introduzidas não coincidem.');
      return;
    }

    const now = new Date();
    const formattedDate = now.toLocaleDateString('pt-MZ');
    const formattedNow = 'Hoje às ' + now.toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });

    if (firebaseUser) {
      const signedEmail = (firebaseUser.email || '').trim().toLowerCase();
      if (signedEmail !== validatedInvite.email.trim().toLowerCase()) {
        setErrorMsg(
          `Este convite pertence ao e-mail ${validatedInvite.email}, mas está autenticado como ${firebaseUser.email}. Inicie sessão com a conta Google correspondente.`
        );
        return;
      }

      try {
        setIsSubmittingCloud(true);
        const activatedTeacher = await acceptTeacherInvitationAtomically({
          firebaseUser,
          invitation: validatedInvite,
          teacherName: activeTeacherName.trim(),
          phone: activeTeacherPhone.trim(),
          staffId: activeTeacherStaffId.trim() || undefined,
        });

        await logAuditEventToCloud(
          {
            id: `log-${Date.now()}`,
            timestamp: formattedNow,
            action: 'ATIVAÇÃO_CONTA_DOCENTE',
            userEmail: validatedInvite.email,
            adminResponsible: validatedInvite.invitedByAdminEmail,
            affectedUserEmail: validatedInvite.email,
            operationType: 'ATIVAR_DOCENTE_POR_CONVITE',
            previousStatus: 'INVITED',
            newStatus: 'ACTIVE',
            details: `Docente ${activeTeacherName} (${validatedInvite.email}) ativou atomicamente o token ${validatedInvite.token} no Firebase.`,
            status: 'SUCESSO',
          },
          firebaseUser.uid
        );

        await refreshCloudProfile();
        saveAccountToList(activatedTeacher);
        onLogin(activatedTeacher);
        onClose();
        return;
      } catch (err) {
        console.error('Erro na ativação docente Firebase:', err);
        setErrorMsg('Não foi possível concluir a ativação no Firebase. Confirme que o convite ainda está válido para este e-mail.');
        return;
      } finally {
        setIsSubmittingCloud(false);
      }
    }

    // Fallback local (modo demonstração sem sessão Google)
    const newTeacher: TeacherProfile = {
      role: 'teacher',
      id: `tch-${Date.now()}`,
      name: activeTeacherName.trim(),
      email: validatedInvite.email.toLowerCase(),
      phone: activeTeacherPhone.trim(),
      institution: validatedInvite.institution,
      titleOrRank: 'Docente Convidado e Homologado',
      specialties: validatedInvite.specialties,
      nuitOrStaffId: activeTeacherStaffId.trim() || undefined,
      status: 'ACTIVE',
      invitedBy: validatedInvite.invitedByAdminEmail,
      invitedAt: validatedInvite.createdAt,
      activatedAt: formattedDate
    };

    let currentInvites = invitations;
    try {
      const saved = localStorage.getItem('em_teacher_invitations');
      if (saved) currentInvites = JSON.parse(saved);
    } catch {}

    const updatedInvites = currentInvites.map(inv => {
      if (inv.id === validatedInvite.id) {
        return {
          ...inv,
          status: 'USED' as const,
          usedAt: formattedNow
        };
      }
      return inv;
    });

    setInvitations(updatedInvites);
    try {
      localStorage.setItem('em_teacher_invitations', JSON.stringify(updatedInvites));
    } catch (e) {
      console.error(e);
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: formattedNow,
      action: 'ATIVAÇÃO_CONTA_DOCENTE',
      userEmail: validatedInvite.email,
      adminResponsible: validatedInvite.invitedByAdminEmail,
      affectedUserEmail: validatedInvite.email,
      operationType: 'ATIVAR_DOCENTE_POR_CONVITE',
      previousStatus: 'INVITED',
      newStatus: 'ACTIVE',
      details: `Docente ${activeTeacherName} (${validatedInvite.email}) ativou com sucesso o token único ${validatedInvite.token}. Acesso liberado ao Painel do Professor.`,
      status: 'SUCESSO'
    };

    try {
      const savedLogs = localStorage.getItem('em_system_audit_logs');
      const parsedLogs: AuditLogEntry[] = savedLogs ? JSON.parse(savedLogs) : [];
      localStorage.setItem('em_system_audit_logs', JSON.stringify([auditEntry, ...parsedLogs]));
    } catch (e) {
      console.error(e);
    }

    saveAccountToList(newTeacher);
    onLogin(newTeacher);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto font-sans">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-stone-200 shadow-2xl my-auto overflow-hidden animate-fade-in flex flex-col max-h-[92vh]">
        
        {/* Top Header */}
        <div className="bg-emerald-950 text-white p-5 sm:p-6 relative shrink-0">
          <button
            onClick={onClose}
            className="absolute top-5 right-5 text-emerald-300 hover:text-white p-1 rounded-lg hover:bg-emerald-900 transition"
          >
            <X className="w-5 h-5" />
          </button>
          
          <div className="flex items-center space-x-2 text-xs text-amber-300 font-mono tracking-wider uppercase mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Portal Oficial Exame Master · Registo Académico</span>
          </div>

          <h2 className="text-xl sm:text-2xl font-serif font-bold text-white tracking-tight">
            Autenticação & Registo Académico
          </h2>
          <p className="text-xs sm:text-sm text-emerald-200/90 mt-1">
            Registo público exclusivo para estudantes. O acesso docente é rigorosamente gerido por convite administrativo.
          </p>

          {/* Firebase Google Authentication Bar */}
          <div className="mt-4 bg-emerald-900/70 border border-emerald-700/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {firebaseUser ? (
              <>
                <div className="flex items-center space-x-2.5 text-xs">
                  <Cloud className="w-4 h-4 text-emerald-300 shrink-0" />
                  <div>
                    <div className="font-bold text-white">
                      Conectado na Nuvem Firebase: {firebaseUser.displayName || firebaseUser.email}
                    </div>
                    <div className="text-[11px] text-emerald-200 font-mono">
                      {firebaseUser.email} · Perfil: {(cloudAccount?.role || 'student').toUpperCase()}
                    </div>
                  </div>
                </div>
                <div className="flex items-center space-x-2 shrink-0">
                  {cloudAccount && (
                    <button
                      type="button"
                      onClick={() => {
                        onLogin(cloudAccount);
                        onClose();
                      }}
                      className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-lg text-xs font-bold transition cursor-pointer"
                    >
                      Usar Sessão Google
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void signOutFirebase();
                    }}
                    className="px-3 py-1.5 bg-emerald-950/90 hover:bg-rose-900 text-emerald-100 hover:text-white rounded-lg text-xs font-semibold border border-emerald-700 transition flex items-center space-x-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sair</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center space-x-2.5 text-xs">
                  <Cloud className="w-4 h-4 text-amber-300 shrink-0" />
                  <div>
                    <div className="font-bold text-white">Sincronização na Nuvem (Firebase Auth + Firestore)</div>
                    <div className="text-[11px] text-emerald-200">
                      Entre com a sua conta Google para guardar progresso, simulados e acesso oficial em qualquer dispositivo.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isLoggingIn}
                  onClick={async () => {
                    clearAuthError();
                    const resolved = await signInWithGoogle();
                    if (resolved) {
                      onLogin(resolved);
                      onClose();
                    }
                  }}
                  className="px-4 py-2 bg-white hover:bg-stone-100 disabled:opacity-60 text-stone-950 rounded-lg text-xs font-bold transition shadow-xs flex items-center justify-center space-x-2 shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-800" />
                  <span>{isLoggingIn ? 'A autenticar...' : 'Entrar com Google'}</span>
                </button>
              </>
            )}
          </div>
          {authError && (
            <div className="mt-2 bg-rose-950/90 border border-rose-500/60 text-rose-100 px-3 py-2 rounded-lg text-xs">
              {authError}
            </div>
          )}
        </div>

        {/* Mode Switcher Tabs */}
        <div className="flex border-b border-stone-200 bg-stone-50 px-4 sm:px-6 pt-3 text-xs font-semibold shrink-0 gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => { setMode('register'); setErrorMsg(null); }}
            className={`pb-3 px-3 sm:px-4 flex items-center space-x-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'border-emerald-800 text-emerald-900 font-bold'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Novo Cadastro (Aluno)</span>
          </button>

          <button
            type="button"
            onClick={() => { setMode('accept_invite'); setErrorMsg(null); }}
            className={`pb-3 px-3 sm:px-4 flex items-center space-x-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
              mode === 'accept_invite'
                ? 'border-amber-600 text-amber-900 font-bold'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <KeyRound className="w-4 h-4 text-amber-600" />
            <span>Ativar Convite Docente</span>
          </button>

          <button
            type="button"
            onClick={() => { setMode('switch'); setErrorMsg(null); }}
            className={`pb-3 px-3 sm:px-4 flex items-center space-x-2 border-b-2 transition whitespace-nowrap cursor-pointer ${
              mode === 'switch'
                ? 'border-emerald-800 text-emerald-900 font-bold'
                : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Alternar Conta ({allAccounts.length})</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* VIEW 1: ALTERNAR CONTAS CADASTRADAS */}
        {/* ======================================================== */}
        {mode === 'switch' && (
          <div className="p-6 space-y-6 overflow-y-auto flex-1">
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start space-x-3 text-xs text-amber-950">
              <ShieldCheck className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Privacidade e Isolamento Rigoroso de Dados</span>
                <span className="text-amber-900/90">
                  Os professores cadastrados <strong>não têm acesso aos materiais uns dos outros</strong>. Da mesma forma, os alunos <strong>não podem ver as notas nem o desempenho uns dos outros</strong>. Ao alternar de conta, o ambiente é 100% individual.
                </span>
              </div>
            </div>

            {/* Administrator Section */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-800 uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4 text-rose-600" />
                <span>Administração Central da Plataforma</span>
              </div>

              <div className="space-y-2">
                <div
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    currentUser.role === 'admin'
                      ? 'border-rose-400 bg-rose-50/50 ring-1 ring-rose-400/50'
                      : 'border-stone-200 hover:border-slate-700 bg-white'
                  }`}
                >
                  <div className="flex items-start space-x-3">
                    <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center shrink-0 border border-slate-700 text-sm">
                      A
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-serif font-bold text-stone-900 text-sm">{initialAdminProfile.name}</span>
                        <span className="bg-rose-100 text-rose-950 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                          Super Admin
                        </span>
                        {currentUser.role === 'admin' && (
                          <span className="bg-emerald-800 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center space-x-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Conta Ativa</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-600 mt-0.5">
                        {initialAdminProfile.title} · <span className="font-mono text-[11px] text-stone-500">{initialAdminProfile.email}</span>
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 self-end sm:self-auto">
                    {currentUser.role === 'admin' ? (
                      <span className="text-xs text-stone-400 italic font-medium px-3 py-1.5">
                        Sessão Atual
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onLogin(initialAdminProfile);
                          onClose();
                        }}
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold transition shadow-xs flex items-center space-x-1.5 cursor-pointer"
                      >
                        <span>Entrar como Administrador</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Teacher Accounts Section */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2 text-xs font-bold text-stone-700 uppercase tracking-wider">
                <BookOpen className="w-4 h-4 text-emerald-800" />
                <span>Professores Cadastrados (Acesso por Convite)</span>
              </div>

              <div className="space-y-2">
                {allAccounts.filter(a => a.role === 'teacher').map((acc) => {
                  const tch = acc as TeacherProfile;
                  const isCurrent = currentUser.id === tch.id;
                  const status = (tch.status || 'ACTIVE').toUpperCase();
                  const isSuspended = status === 'SUSPENDED';
                  const isRevoked = status === 'REVOKED';

                  return (
                    <div
                      key={tch.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        isCurrent
                          ? 'border-amber-400 bg-amber-50/50 ring-1 ring-amber-400/50'
                          : isSuspended || isRevoked
                          ? 'border-rose-200 bg-rose-50/30'
                          : 'border-stone-200 hover:border-emerald-700 bg-white'
                      }`}
                    >
                      <div className="flex items-start space-x-3">
                        <div className={`w-9 h-9 rounded-xl font-bold flex items-center justify-center shrink-0 border text-sm ${
                          isSuspended || isRevoked
                            ? 'bg-rose-100 text-rose-900 border-rose-300'
                            : 'bg-amber-100 text-amber-900 border-amber-200'
                        }`}>
                          {tch.name.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-serif font-bold text-stone-900 text-sm">{tch.name}</span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              isSuspended
                                ? 'bg-amber-200 text-amber-950'
                                : isRevoked
                                ? 'bg-rose-200 text-rose-950'
                                : 'bg-emerald-100 text-emerald-950'
                            }`}>
                              {status}
                            </span>
                            {isCurrent && (
                              <span className="bg-emerald-800 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center space-x-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Conta Ativa</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-stone-600 mt-0.5">
                            {tch.institution} · <span className="font-mono text-[11px] text-stone-500">{tch.email}</span>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1 text-[10px] text-stone-500">
                            <span>Disciplinas:</span>
                            {tch.specialties.map(s => (
                              <span key={s} className="bg-stone-100 px-1.5 py-0.5 rounded text-stone-700 font-medium">{s}</span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 self-end sm:self-auto">
                        {isCurrent ? (
                          <span className="text-xs text-stone-400 italic font-medium px-3 py-1.5">
                            Sessão Atual
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onLogin(tch);
                              onClose();
                            }}
                            className={`px-4 py-2 rounded-lg text-xs font-bold transition shadow-xs flex items-center space-x-1.5 cursor-pointer ${
                              isSuspended || isRevoked
                                ? 'bg-stone-800 hover:bg-stone-900 text-white'
                                : 'bg-amber-600 hover:bg-amber-700 text-white'
                            }`}
                          >
                            <span>Entrar como Professor</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Student Accounts Section */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2 text-xs font-bold text-stone-700 uppercase tracking-wider">
                <GraduationCap className="w-4 h-4 text-emerald-800" />
                <span>Estudantes Cadastrados</span>
              </div>

              <div className="space-y-2">
                {allAccounts.filter(a => a.role === 'student').map((acc) => {
                  const std = acc as StudentProfile;
                  const isCurrent = currentUser.id === std.id;
                  return (
                    <div
                      key={std.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                        isCurrent
                          ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600/50'
                          : 'border-stone-200 hover:border-emerald-700 bg-white'
                      }`}
                    >
                      <div className="flex items-start space-x-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-900 font-bold flex items-center justify-center shrink-0 border border-emerald-200 text-sm">
                          {std.name.charAt(0)}
                        </div>
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-serif font-bold text-stone-900 text-sm">{std.name}</span>
                            <span className="bg-emerald-100 text-emerald-950 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                              Aluno
                            </span>
                            {isCurrent && (
                              <span className="bg-emerald-800 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center space-x-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Conta Ativa</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-stone-600 mt-0.5">
                            Foco: <strong>{std.targetCourse}</strong> ({std.targetUniversity}) · Corte Meta: <strong>{std.targetCutoffScore} valores</strong>
                          </div>
                          <div className="text-[11px] text-stone-500 font-mono mt-0.5">
                            {std.email}
                          </div>
                          <div className="flex items-center space-x-1.5 mt-1 text-[11px]">
                            <span className="text-stone-500 font-medium">Disciplinas:</span>
                            <span className="bg-emerald-100/70 text-emerald-950 font-semibold px-2 py-0.5 rounded border border-emerald-200">
                              {(std.enrolledSubjects || ['Matemática']).join(', ')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 self-end sm:self-auto">
                        {isCurrent ? (
                          <span className="text-xs text-stone-400 italic font-medium px-3 py-1.5">
                            Sessão Atual
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              onLogin(std);
                              onClose();
                            }}
                            className="px-4 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-lg text-xs font-bold transition shadow-xs flex items-center space-x-1.5 cursor-pointer"
                          >
                            <span>Entrar como Aluno</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Visitor / Demo Section */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2 text-xs font-bold text-sky-800 uppercase tracking-wider">
                <Eye className="w-4 h-4 text-sky-700" />
                <span>Modo Visitante (Acesso Demonstrativo)</span>
              </div>

              <div className="space-y-2">
                <div
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    currentUser.role === 'visitor'
                      ? 'border-sky-400 bg-sky-50/50 ring-1 ring-sky-400/50'
                      : 'border-stone-200 hover:border-sky-600 bg-white'
                  }`}
                >
                  <div className="flex items-start space-x-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-800 font-bold flex items-center justify-center shrink-0 border border-sky-200 text-sm">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-serif font-bold text-stone-900 text-sm">{initialVisitorProfile.name}</span>
                        <span className="bg-sky-100 text-sky-950 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase">
                          Visitante
                        </span>
                        {currentUser.role === 'visitor' && (
                          <span className="bg-sky-800 text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center space-x-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Modo Ativo</span>
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-600 mt-0.5">
                        Exploração de Universidades Moçambicanas e Matrizes Curriculares sem registo obrigatório prévio.
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 self-end sm:self-auto">
                    {currentUser.role === 'visitor' ? (
                      <span className="text-xs text-stone-400 italic font-medium px-3 py-1.5">
                        Sessão Atual
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onLogin(initialVisitorProfile);
                          onClose();
                        }}
                        className="px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-xs font-bold transition shadow-xs flex items-center space-x-1.5 cursor-pointer"
                      >
                        <span>Explorar como Visitante</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Actions in Switch Mode */}
            <div className="pt-4 border-t border-stone-200 flex justify-between items-center">
              <button
                type="button"
                onClick={() => setMode('register')}
                className="px-4 py-2 border border-emerald-800 text-emerald-900 hover:bg-emerald-50 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ Novo Registo de Aluno</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-stone-300 text-stone-700 hover:bg-stone-50 rounded-lg text-xs font-medium cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 2: REGISTO PÚBLICO — EXCLUSIVO PARA ESTUDANTES */}
        {/* ======================================================== */}
        {mode === 'register' && (
          <form onSubmit={handleStudentSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              
              {/* Mandatory Policy Banner */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-start space-x-3 text-xs text-emerald-950">
                <GraduationCap className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Registo Público Oficial de Alunos</span>
                  <span className="text-emerald-900/90 leading-relaxed">
                    O registo público do Exame Master destina-se <strong>exclusivamente a estudantes e candidatos</strong>.
                    Caso seja um docente convidado por um administrador, active a sua conta através da aba <strong className="text-amber-800 cursor-pointer underline" onClick={() => setMode('accept_invite')}>Ativar Convite Docente</strong>.
                  </span>
                </div>
              </div>

              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Student Personal Data */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">Identificação do Estudante</div>
                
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
                    <label className="text-xs font-bold text-stone-800">Endereço de E-mail *</label>
                    <input
                      type="email"
                      required
                      readOnly={Boolean(firebaseUser?.email)}
                      placeholder="seu.email@exemplo.com"
                      value={firebaseUser?.email || studentEmail}
                      onChange={(e) => setStudentEmail(e.target.value)}
                      className={`w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800 font-mono ${
                        firebaseUser?.email ? 'bg-stone-100 text-stone-600' : ''
                      }`}
                    />
                  </div>
                </div>

                {!firebaseUser && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Palavra-passe de Acesso *</label>
                      <input
                        type="password"
                        required
                        placeholder="••••••••"
                        value={studentPassword}
                        onChange={(e) => setStudentPassword(e.target.value)}
                        className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Confirmar Palavra-passe *</label>
                      <input
                        type="password"
                        required
                        placeholder="••••••••"
                        value={studentConfirmPassword}
                        onChange={(e) => setStudentConfirmPassword(e.target.value)}
                        className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Contacto Móvel (Opcional)</label>
                    <input
                      type="text"
                      placeholder="+258 84 000 0000"
                      value={studentPhone}
                      onChange={(e) => setStudentPhone(e.target.value)}
                      className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Província de Candidatura</label>
                    <select
                      value={studentProvince}
                      onChange={(e) => setStudentProvince(e.target.value)}
                      className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800 bg-white"
                    >
                      {MOZ_PROVINCES.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Student Academic Target */}
              <div className="space-y-3 pt-2 border-t border-stone-200">
                <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">Metas Universitárias & Admissão</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Universidade Pretendida *</label>
                    <select
                      value={studentUniversity}
                      onChange={(e) => setStudentUniversity(e.target.value)}
                      className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800 bg-white"
                    >
                      {UNIVERSITIES.map(u => (
                        <option key={u.code} value={u.name}>{u.name} ({u.code})</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Curso Pretendido *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Engenharia Informática, Medicina, Direito"
                      value={studentCourse}
                      onChange={(e) => setStudentCourse(e.target.value)}
                      className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Ano de Candidatura</label>
                    <input
                      type="number"
                      value={studentYear}
                      onChange={(e) => setStudentYear(Number(e.target.value))}
                      className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800 font-mono"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Nota de Corte Meta (Valores)</label>
                    <input
                      type="number"
                      step="0.5"
                      min="10"
                      max="20"
                      value={studentCutoffScore}
                      onChange={(e) => setStudentCutoffScore(Number(e.target.value))}
                      className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800 font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">Disciplinas de Estudo (selecione as do seu exame):</label>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {SUBJECTS.map(sub => {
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

            {/* STICKY ACTION FOOTER: ALWAYS VISIBLE AND HIGH CONTRAST */}
            <div className="shrink-0 bg-white border-t border-stone-200 px-5 sm:px-6 py-4 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3 z-20">
              <div className="text-xs text-stone-600 text-center sm:text-left flex items-center space-x-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Perfil de Aluno oficial ativado com armazenamento local.</span>
              </div>

              <div className="flex items-center space-x-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-none px-4 py-2.5 border border-stone-300 text-stone-800 hover:bg-stone-100 rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Cancelar
                </button>
                
                <button
                  type="submit"
                  className="flex-1 sm:flex-none px-7 py-3 bg-emerald-800 hover:bg-emerald-900 active:scale-[0.98] text-white rounded-xl text-sm font-bold shadow-md ring-2 ring-emerald-600/30 flex items-center justify-center space-x-2 transition cursor-pointer"
                >
                  <span className="text-white font-bold text-sm tracking-wide">
                    Concluir Cadastro (Aluno)
                  </span>
                  <ArrowRight className="w-4 h-4 text-white stroke-[2.5]" />
                </button>
              </div>
            </div>
          </form>
        )}

        {/* ======================================================== */}
        {/* VIEW 3: ATIVAR CONVITE DOCENTE (PROCESSO DE CONVITE SEÇÃO 2) */}
        {/* ======================================================== */}
        {mode === 'accept_invite' && (
          <div className="flex flex-col flex-1 overflow-hidden">
            <div className="p-6 space-y-5 overflow-y-auto flex-1">
              
              {/* Process of Invitation Banner */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start space-x-3 text-xs text-amber-950">
                <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold text-sm block">Ativação Controlada de Professores</span>
                  <p className="leading-relaxed text-amber-900/90">
                    O acesso ao Painel Docente é reservado exclusivamente a professores autorizados pela administração central do Exame Master.
                    Introduza abaixo o <strong>Token de Utilização Única</strong> que recebeu por convite institucional.
                  </p>
                </div>
              </div>

              {inviteTokenError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{inviteTokenError}</span>
                </div>
              )}

              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Step 1: Input & Validate Token */}
              {!validatedInvite ? (
                <div className="space-y-4 bg-stone-50 p-5 rounded-2xl border border-stone-200">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800 block">
                      Token de Convite Administrativo *
                    </label>
                    <div className="flex items-center space-x-2">
                      <input
                        type="text"
                        placeholder="Ex: MZ-PROF-LANGA-8821"
                        value={inviteTokenInput}
                        onChange={(e) => setInviteTokenInput(e.target.value.toUpperCase())}
                        className="flex-1 text-sm p-3 border border-stone-300 rounded-xl font-mono uppercase font-bold text-slate-900 focus:outline-hidden focus:border-amber-600"
                      />
                      <button
                        type="button"
                        disabled={isValidatingCloudToken}
                        onClick={() => {
                          void validateToken(inviteTokenInput);
                        }}
                        className="px-5 py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer flex items-center space-x-1.5 shrink-0"
                      >
                        <ShieldCheck className="w-4 h-4 text-emerald-400" />
                        <span>{isValidatingCloudToken ? 'A validar...' : 'Validar Token'}</span>
                      </button>
                    </div>
                  </div>

                  {!firebaseUser && (
                    <div className="p-3 bg-white border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <span className="text-stone-700">
                        Para validar convites oficiais emitidos no Firebase, entre primeiro com o seu Google institucional:
                      </span>
                      <button
                        type="button"
                        disabled={isLoggingIn}
                        onClick={() => {
                          void signInWithGoogle();
                        }}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-bold text-xs shrink-0 cursor-pointer"
                      >
                        {isLoggingIn ? 'A autenticar...' : 'Entrar com Google'}
                      </button>
                    </div>
                  )}

                  <div className="text-[11px] text-stone-500 leading-relaxed">
                    Exemplos de tokens simulados ativos no sistema:
                    <span className="font-mono bg-white px-2 py-0.5 rounded border border-stone-200 ml-1 font-bold text-stone-700">MZ-PROF-LANGA-8821</span> ou 
                    <span className="font-mono bg-white px-2 py-0.5 rounded border border-stone-200 ml-1 font-bold text-stone-700">MZ-PROF-LURIO-4319</span>.
                  </div>
                </div>
              ) : (
                /* Step 2: Fill Account Credentials with Pre-Authorized Invitation */
                <form id="teacher-activation-form" onSubmit={handleTeacherActivationSubmit} className="space-y-4 animate-fade-in">
                  
                  {/* Validated Banner */}
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex items-center justify-between text-xs text-emerald-950">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                      <div>
                        <span className="font-bold block">Token Válido & Homologado</span>
                        <span className="text-emerald-800">Convidado por {validatedInvite.invitedByAdminEmail}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setValidatedInvite(null)}
                      className="text-stone-500 hover:text-stone-800 text-xs underline cursor-pointer"
                    >
                      Trocar Token
                    </button>
                  </div>

                  <div className="space-y-3 bg-stone-50/70 p-4 rounded-xl border border-stone-200">
                    <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                      Dados Pré-Autorizados pela Administração
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-stone-500 block mb-0.5">E-mail Institucional Autorizado:</span>
                        <span className="font-mono font-bold text-stone-900 bg-white p-2 rounded-lg border border-stone-200 block truncate">
                          {validatedInvite.email}
                        </span>
                      </div>

                      <div>
                        <span className="text-stone-500 block mb-0.5">Instituição Homologada:</span>
                        <span className="font-semibold text-stone-900 bg-white p-2 rounded-lg border border-stone-200 block truncate">
                          {validatedInvite.institution}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-stone-500 text-xs block mb-1">Disciplinas Autorizadas:</span>
                      <div className="flex flex-wrap gap-1">
                        {validatedInvite.specialties.map(s => (
                          <span key={s} className="bg-emerald-100 text-emerald-900 font-bold px-2.5 py-0.5 rounded-full text-xs border border-emerald-300">
                            ✓ {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Fill Personal Credentials */}
                  <div className="space-y-3">
                    <div className="text-xs font-bold text-stone-500 uppercase tracking-wider">
                      Definição de Credenciais do Docente
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-stone-800">Nome Completo do Professor *</label>
                      <input
                        type="text"
                        required
                        placeholder="Ex: Prof. Dr. Patrício Langa"
                        value={activeTeacherName}
                        onChange={(e) => setActiveTeacherName(e.target.value)}
                        className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                      />
                    </div>

                    {!firebaseUser && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-xs font-bold text-stone-800">Palavra-passe Docente *</label>
                          <input
                            type="password"
                            required
                            placeholder="••••••••"
                            value={activeTeacherPassword}
                            onChange={(e) => setActiveTeacherPassword(e.target.value)}
                            className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-xs font-bold text-stone-800">Confirmar Palavra-passe *</label>
                          <input
                            type="password"
                            required
                            placeholder="••••••••"
                            value={activeTeacherConfirmPassword}
                            onChange={(e) => setActiveTeacherConfirmPassword(e.target.value)}
                            className="w-full text-xs p-2.5 border border-stone-300 rounded-lg focus:outline-hidden focus:border-emerald-800"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800">Contacto Directo (WhatsApp / Chamada)</label>
                        <input
                          type="text"
                          placeholder="+258 84 000 0000"
                          value={activeTeacherPhone}
                          onChange={(e) => setActiveTeacherPhone(e.target.value)}
                          className="w-full text-xs p-2.5 border border-stone-300 rounded-lg font-mono"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-xs font-bold text-stone-800">NUIT ou Nº Mecanográfico / Registro</label>
                        <input
                          type="text"
                          placeholder="Ex: 304918274"
                          value={activeTeacherStaffId}
                          onChange={(e) => setActiveTeacherStaffId(e.target.value)}
                          className="w-full text-xs p-2.5 border border-stone-300 rounded-lg font-mono"
                        />
                      </div>
                    </div>
                  </div>

                </form>
              )}

            </div>

            {/* Sticky Action Footer for Teacher Activation */}
            <div className="shrink-0 bg-white border-t border-stone-200 px-5 sm:px-6 py-4 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3 z-20">
              <div className="text-xs text-stone-600 text-center sm:text-left flex items-center space-x-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Atribuição exclusiva do perfil teacher com estado ACTIVE.</span>
              </div>

              <div className="flex items-center space-x-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 sm:flex-none px-4 py-2.5 border border-stone-300 text-stone-800 hover:bg-stone-100 rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Cancelar
                </button>
                
                {validatedInvite && (
                  <button
                    type="submit"
                    form="teacher-activation-form"
                    disabled={isSubmittingCloud}
                    className="flex-1 sm:flex-none px-7 py-3 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 active:scale-[0.98] text-white rounded-xl text-sm font-bold shadow-md ring-2 ring-amber-500/30 flex items-center justify-center space-x-2 transition cursor-pointer"
                  >
                    <span className="text-white font-bold text-sm tracking-wide">
                      {isSubmittingCloud ? 'A ativar no Firebase...' : 'Concluir Cadastro & Ativar Painel'}
                    </span>
                    <ArrowRight className="w-4 h-4 text-white stroke-[2.5]" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
