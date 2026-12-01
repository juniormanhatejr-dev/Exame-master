import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Users, 
  BookOpen, 
  FileText, 
  Building, 
  CheckCircle2, 
  TrendingUp, 
  Search, 
  PlusCircle, 
  Award, 
  Trash2, 
  AlertTriangle,
  RefreshCw,
  Check,
  Copy,
  Send,
  UserCheck,
  Ban,
  UserX,
  Edit,
  KeyRound,
  LogOut,
  Lock,
  Cloud,
  X
} from 'lucide-react';
import { 
  AdminProfile, 
  UserAccount, 
  TeacherProfile, 
  StudentProfile, 
  TeacherInvitation,
  TeacherAccountStatus,
  Exam, 
  Question,
  StudyManual, 
  VideoLesson, 
  AuditLogEntry,
  SubjectDefinition
} from '../types';
import {
  UNIVERSITIES,
  SUBJECTS,
  INITIAL_AUDIT_LOGS,
  INITIAL_TEACHER_INVITATIONS,
  INITIAL_SUBJECT_DEFINITIONS
} from '../data/mockData';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  createInvitationInCloud,
  updateInvitationInCloud,
  updateTeacherInCloud,
  updateStudentStatusInCloud,
  logAuditEventToCloud,
} from '../services/firestoreSync';
import {
  DEFAULT_TEACHER_PERMISSIONS,
  TEACHER_PERMISSION_LABELS,
  generateSecureTeacherToken,
  normalizeTeacherStatus,
} from '../services/rbac';

interface AdminPanelProps {
  admin: AdminProfile;
  allAccounts: UserAccount[];
  onUpdateAccounts: (accounts: UserAccount[]) => void;
  examsList: Exam[];
  onDeleteExam: (examId: string) => void;
  onAddExam: (exam: Exam) => void;
  onUpdateExam?: (exam: Exam) => void;
  onAddQuestionToExam?: (examId: string, question: Question) => void;
  subjectsList?: SubjectDefinition[];
  onUpdateSubjects?: (subjects: SubjectDefinition[]) => void;
  studyManualsList: StudyManual[];
  videoLessonsList: VideoLesson[];
  onOpenSwitchRole: () => void;
  onLogout?: () => void;
  invitations?: TeacherInvitation[];
  onUpdateInvitations?: (invites: TeacherInvitation[]) => void;
  auditLogs?: AuditLogEntry[];
  onUpdateAuditLogs?: (logs: AuditLogEntry[]) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  admin,
  allAccounts,
  onUpdateAccounts,
  examsList,
  onDeleteExam,
  onAddExam,
  onUpdateExam,
  onAddQuestionToExam,
  subjectsList: externalSubjects,
  onUpdateSubjects,
  onOpenSwitchRole,
  onLogout,
  invitations: externalInvitations,
  onUpdateInvitations,
  auditLogs: externalAuditLogs,
  onUpdateAuditLogs
}) => {
  const {
    firebaseUser,
    cloudAccount,
    adminSession,
    changeAdminPassword,
    signInWithGoogle,
    isLoggingIn,
    authError,
    clearAuthError,
  } = useFirebase();
  const isCloudAdmin = Boolean(firebaseUser && cloudAccount?.role === 'admin');
  const [activeTab, setActiveTab] = useState<'teachers' | 'overview' | 'students' | 'academic' | 'audit' | 'security'>('teachers');
  
  // Teacher Management Sub-Filter
  const [teacherSubFilter, setTeacherSubFilter] = useState<'ALL' | 'ACTIVE' | 'INVITED' | 'SUSPENDED' | 'REVOKED' | 'AUDIT'>('ALL');

  // Invitations State (synced with localStorage & Firestore)
  const [invitations, setInvitations] = useState<TeacherInvitation[]>(() => {
    if (externalInvitations) return externalInvitations;
    try {
      const saved = localStorage.getItem('em_teacher_invitations');
      return saved ? JSON.parse(saved) : INITIAL_TEACHER_INVITATIONS;
    } catch {
      return INITIAL_TEACHER_INVITATIONS;
    }
  });

  // Audit Logs State (synced with localStorage & Firestore)
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => {
    if (externalAuditLogs) return externalAuditLogs;
    try {
      const saved = localStorage.getItem('em_system_audit_logs');
      return saved ? JSON.parse(saved) : INITIAL_AUDIT_LOGS;
    } catch {
      return INITIAL_AUDIT_LOGS;
    }
  });

  useEffect(() => {
    if (externalInvitations) {
      setInvitations(externalInvitations);
    }
  }, [externalInvitations]);

  useEffect(() => {
    if (externalAuditLogs) {
      setAuditLogs(externalAuditLogs);
    }
  }, [externalAuditLogs]);

  const [searchTerm, setSearchTerm] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Academic Management: Universities, Subjects, Exams & Questions
  const [newUniName, setNewUniName] = useState('');
  const [newUniCode, setNewUniCode] = useState('');
  const [newUniLocation, setNewUniLocation] = useState('');
  const [universitiesList, setUniversitiesList] = useState(UNIVERSITIES);

  const [subjectsState, setSubjectsState] = useState<SubjectDefinition[]>(
    externalSubjects || INITIAL_SUBJECT_DEFINITIONS
  );
  useEffect(() => {
    if (externalSubjects) setSubjectsState(externalSubjects);
  }, [externalSubjects]);
  const [newSubjectName, setNewSubjectName] = useState('');

  // New Exam form in Admin Academic Tab
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamUniCode, setNewExamUniCode] = useState<'UEM' | 'UP' | 'UniZambeze' | 'UJC' | 'UniLúrio' | 'ISRI'>('UEM');
  const [newExamSubject, setNewExamSubject] = useState('Matemática');
  const [newExamYear, setNewExamYear] = useState(2025);
  const [newExamDuration, setNewExamDuration] = useState(120);

  // Question Management in Admin Academic Tab
  const [adminQExamId, setAdminQExamId] = useState<string>(() => examsList[0]?.id || '');
  const [adminQTopic, setAdminQTopic] = useState('');
  const [adminQDifficulty, setAdminQDifficulty] = useState<'Fácil' | 'Médio' | 'Difícil'>('Médio');
  const [adminQStatement, setAdminQStatement] = useState('');
  const [adminQOptA, setAdminQOptA] = useState('');
  const [adminQOptB, setAdminQOptB] = useState('');
  const [adminQOptC, setAdminQOptC] = useState('');
  const [adminQOptD, setAdminQOptD] = useState('');
  const [adminQCorrect, setAdminQCorrect] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [adminQExplanation, setAdminQExplanation] = useState('');

  // Admin Security & Password Change
  const [currAdminPwd, setCurrAdminPwd] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');
  const [confirmAdminPwd, setConfirmAdminPwd] = useState('');
  const [pwdFeedback, setPwdFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Modal 1: Register and Invite Teacher
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [newTeacherEmail, setNewTeacherEmail] = useState('');
  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherInstitution, setNewTeacherInstitution] = useState('Universidade Eduardo Mondlane (UEM)');
  const [newTeacherSpecialties, setNewTeacherSpecialties] = useState<string[]>(['Matemática']);
  const [newTeacherPermissions, setNewTeacherPermissions] = useState<string[]>([...DEFAULT_TEACHER_PERMISSIONS]);
  const [inviteValidityDays, setInviteValidityDays] = useState(7);

  // Modal 2: Dispatched Invite Success View
  const [lastDispatchedInvite, setLastDispatchedInvite] = useState<TeacherInvitation | null>(null);
  const [emailDispatchNote, setEmailDispatchNote] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Modal 3: Edit Teacher Profile
  const [editingTeacher, setEditingTeacher] = useState<TeacherProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editInstitution, setEditInstitution] = useState('');
  const [editSpecialties, setEditSpecialties] = useState<string[]>([]);
  const [editPermissions, setEditPermissions] = useState<string[]>([...DEFAULT_TEACHER_PERMISSIONS]);
  const [editPhone, setEditPhone] = useState('');

  // Modal 4: Suspend Teacher Account
  const [suspendingTeacher, setSuspendingTeacher] = useState<TeacherProfile | null>(null);
  const [suspensionReason, setSuspensionReason] = useState('');

  // Modal 5: Revoke Teacher Authorization
  const [revokingTeacher, setRevokingTeacher] = useState<TeacherProfile | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const saveAuditLog = (entry: AuditLogEntry) => {
    const updated = [entry, ...auditLogs];
    setAuditLogs(updated);
    try {
      localStorage.setItem('em_system_audit_logs', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
    if (onUpdateAuditLogs) {
      onUpdateAuditLogs(updated);
    }
    if (isCloudAdmin && firebaseUser) {
      void logAuditEventToCloud(entry, firebaseUser.uid);
    }
  };

  const saveInvitations = (updated: TeacherInvitation[]) => {
    setInvitations(updated);
    try {
      localStorage.setItem('em_teacher_invitations', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
    if (onUpdateInvitations) {
      onUpdateInvitations(updated);
    }
  };

  const teachers = allAccounts.filter(a => a.role === 'teacher') as TeacherProfile[];
  const students = allAccounts.filter(a => a.role === 'student') as StudentProfile[];

  // Helper to standardize status
  const getNormalizedStatus = (t: TeacherProfile): 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'PENDING' | 'INVITED' => {
    return normalizeTeacherStatus(t.status);
  };

  // -----------------------------------------------------------------
  // 1. REGISTAR E ENVIAR CONVITE SEGURO AO PROFESSOR
  // -----------------------------------------------------------------
  const handleSendTeacherInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeacherEmail.trim()) {
      showToast('O e-mail institucional do professor é obrigatório.');
      return;
    }

    const emailNorm = newTeacherEmail.trim().toLowerCase();
    const existingTeacher = teachers.find(t => t.email.toLowerCase() === emailNorm);
    if (existingTeacher) {
      showToast(`O docente ${existingTeacher.name} já se encontra registado com este e-mail.`);
      return;
    }

    const token = generateSecureTeacherToken();

    const now = new Date();
    const expiryDate = new Date();
    expiryDate.setDate(now.getDate() + inviteValidityDays);
    expiryDate.setHours(23, 59, 59, 999);

    const formattedNow = 'Hoje às ' + now.toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const formattedExpiry = expiryDate.toLocaleDateString('pt-MZ') + ' às 23:59';

    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://examemaster.co.mz';
    const inviteLink = `${origin}/?invite_token=${token}`;

    const newInvite: TeacherInvitation = {
      id: `inv-${Date.now()}`,
      email: emailNorm,
      fullName: newTeacherName.trim() || undefined,
      institution: newTeacherInstitution,
      specialties: newTeacherSpecialties.length > 0 ? newTeacherSpecialties : ['Matemática'],
      permissions: newTeacherPermissions.length > 0 ? newTeacherPermissions : [...DEFAULT_TEACHER_PERMISSIONS],
      token,
      status: 'INVITED',
      invitedByAdminEmail: admin.email,
      invitedByAdminName: admin.name,
      createdAt: formattedNow,
      expiresAt: formattedExpiry,
      expiresAtIso: expiryDate.toISOString(),
      inviteLink
    };

    const updatedInvites = [newInvite, ...invitations.filter(i => i.email !== emailNorm)];
    saveInvitations(updatedInvites);

    if (isCloudAdmin && firebaseUser) {
      void createInvitationInCloud(newInvite, firebaseUser.uid);
    }

    setEmailDispatchNote(null);
    if (adminSession?.token) {
      try {
        const res = await fetch('/api/invitations/send-email', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminSession.token}`,
          },
          body: JSON.stringify({
            email: emailNorm,
            inviteLink,
            token,
          }),
        });
        const data = await res.json();
        if (data.message) setEmailDispatchNote(data.message);
      } catch {
        setEmailDispatchNote('Partilhe o link seguro ou o token único com o docente.');
      }
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: formattedNow,
      action: 'EMISSÃO_CONVITE_DOCENTE',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: emailNorm,
      operationType: 'ENVIAR_CONVITE',
      previousStatus: 'NENHUM',
      newStatus: 'INVITED',
      details: `Convite administrativo emitido para ${emailNorm} (${newTeacherInstitution}) com token único ${token}. Validade: ${inviteValidityDays} dias.`,
      status: 'SUCESSO'
    };
    saveAuditLog(auditEntry);

    setInviteModalOpen(false);
    setLastDispatchedInvite(newInvite);
    setNewTeacherEmail('');
    setNewTeacherName('');
    showToast(`Convite gerado para ${emailNorm}!`);
  };

  // -----------------------------------------------------------------
  // 2. REENVIAR CONVITE (Renovação de Validade)
  // -----------------------------------------------------------------
  const handleResendInvitation = (inv: TeacherInvitation) => {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 7);
    expiryDate.setHours(23, 59, 59, 999);
    const formattedExpiry = expiryDate.toLocaleDateString('pt-MZ') + ' às 23:59';
    const expiresAtIso = expiryDate.toISOString();
    const nowTime = 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });

    const updated = invitations.map(item => {
      if (item.id === inv.id) {
        return {
          ...item,
          status: 'INVITED' as const,
          expiresAt: formattedExpiry,
          expiresAtIso,
          createdAt: nowTime
        };
      }
      return item;
    });

    saveInvitations(updated);
    if (isCloudAdmin) {
      void updateInvitationInCloud(inv.id, { status: 'INVITED', expiresAt: formattedExpiry, expiresAtIso });
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: nowTime,
      action: 'REENVIO_CONVITE_DOCENTE',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: inv.email,
      operationType: 'REENVIAR_CONVITE',
      previousStatus: inv.status,
      newStatus: 'INVITED',
      details: `Convite renovado e reenviado para ${inv.email}. Nova validade: ${formattedExpiry}.`,
      status: 'SUCESSO'
    };
    saveAuditLog(auditEntry);

    showToast(`Validade do convite renovada para ${inv.email}!`);
  };

  // -----------------------------------------------------------------
  // 3. REVOGAR CONVITE PENDENTE
  // -----------------------------------------------------------------
  const handleRevokeInvitation = (inv: TeacherInvitation) => {
    const nowTime = 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const updated = invitations.map(item => {
      if (item.id === inv.id) {
        return { ...item, status: 'REVOKED' as const };
      }
      return item;
    });
    saveInvitations(updated);
    if (isCloudAdmin) {
      void updateInvitationInCloud(inv.id, { status: 'REVOKED' });
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: nowTime,
      action: 'CANCELAMENTO_CONVITE_DOCENTE',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: inv.email,
      operationType: 'REVOGAR_CONVITE',
      previousStatus: inv.status,
      newStatus: 'REVOKED',
      details: `Convite para ${inv.email} revogado e token ${inv.token} invalidado.`,
      status: 'AVISO'
    };
    saveAuditLog(auditEntry);

    showToast(`Convite de ${inv.email} revogado com sucesso!`);
  };

  // -----------------------------------------------------------------
  // 4. SUSPENDER CONTA DE PROFESSOR
  // -----------------------------------------------------------------
  const handleConfirmSuspension = () => {
    if (!suspendingTeacher) return;
    const nowTime = 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const prevStatus = getNormalizedStatus(suspendingTeacher);

    const updatedAccounts = allAccounts.map(acc => {
      if (acc.id === suspendingTeacher.id && acc.role === 'teacher') {
        return {
          ...acc,
          status: 'SUSPENDED' as TeacherAccountStatus,
          suspendedAt: nowTime,
          suspensionReason: suspensionReason.trim() || 'Suspensão administrativa para validação de credenciais pedagógicas.'
        };
      }
      return acc;
    });

    onUpdateAccounts(updatedAccounts);
    if (isCloudAdmin) {
      void updateTeacherInCloud(suspendingTeacher.id, {
        status: 'SUSPENDED',
        suspensionReason: suspensionReason.trim() || 'Suspensão administrativa para validação de credenciais pedagógicas.',
      });
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: nowTime,
      action: 'SUSPENSÃO_DOCENTE',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: suspendingTeacher.email,
      operationType: 'SUSPENDER_CONTA',
      previousStatus: prevStatus,
      newStatus: 'SUSPENDED',
      details: `Conta docente de ${suspendingTeacher.name} (${suspendingTeacher.email}) suspensa. Motivo: ${suspensionReason.trim() || 'Decisão administrativa'}`,
      status: 'AVISO'
    };
    saveAuditLog(auditEntry);

    setSuspendingTeacher(null);
    setSuspensionReason('');
    showToast(`Conta de ${suspendingTeacher.name} suspensa com sucesso!`);
  };

  // -----------------------------------------------------------------
  // 5. REATIVAR CONTA DE PROFESSOR
  // -----------------------------------------------------------------
  const handleReactivateTeacher = (teacher: TeacherProfile) => {
    const nowTime = 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const prevStatus = getNormalizedStatus(teacher);

    const updatedAccounts = allAccounts.map(acc => {
      if (acc.id === teacher.id && acc.role === 'teacher') {
        return {
          ...acc,
          status: 'ACTIVE' as TeacherAccountStatus,
          activatedAt: nowTime,
          suspensionReason: undefined
        };
      }
      return acc;
    });

    onUpdateAccounts(updatedAccounts);
    if (isCloudAdmin) {
      void updateTeacherInCloud(teacher.id, {
        status: 'ACTIVE',
        suspensionReason: '',
      });
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: nowTime,
      action: 'REATIVAÇÃO_DOCENTE',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: teacher.email,
      operationType: 'REATIVAR_CONTA',
      previousStatus: prevStatus,
      newStatus: 'ACTIVE',
      details: `Acesso e privilégios pedagógicos de ${teacher.name} (${teacher.email}) reativados com sucesso.`,
      status: 'SUCESSO'
    };
    saveAuditLog(auditEntry);

    showToast(`Conta de ${teacher.name} reativada!`);
  };

  // -----------------------------------------------------------------
  // 6. REVOGAR AUTORIZAÇÃO DEFINITIVAMENTE
  // -----------------------------------------------------------------
  const handleConfirmRevocation = () => {
    if (!revokingTeacher) return;
    const nowTime = 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const prevStatus = getNormalizedStatus(revokingTeacher);

    const updatedAccounts = allAccounts.map(acc => {
      if (acc.id === revokingTeacher.id && acc.role === 'teacher') {
        return {
          ...acc,
          status: 'REVOKED' as TeacherAccountStatus,
          revokedAt: nowTime
        };
      }
      return acc;
    });

    onUpdateAccounts(updatedAccounts);
    if (isCloudAdmin) {
      void updateTeacherInCloud(revokingTeacher.id, { status: 'REVOKED' });
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: nowTime,
      action: 'REVOGAÇÃO_AUTORIZAÇÃO_DOCENTE',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: revokingTeacher.email,
      operationType: 'REVOGAR_AUTORIZACAO',
      previousStatus: prevStatus,
      newStatus: 'REVOKED',
      details: `Autorização pedagógica de ${revokingTeacher.name} (${revokingTeacher.email}) revogada definitivamente. Acesso bloqueado.`,
      status: 'SEGURANÇA'
    };
    saveAuditLog(auditEntry);

    setRevokingTeacher(null);
    showToast(`Autorização de ${revokingTeacher.name} revogada!`);
  };

  // -----------------------------------------------------------------
  // 7. EDITAR INFORMAÇÕES DO PROFESSOR
  // -----------------------------------------------------------------
  const handleOpenEditTeacher = (t: TeacherProfile) => {
    setEditingTeacher(t);
    setEditName(t.name);
    setEditInstitution(t.institution);
    setEditSpecialties([...t.specialties]);
    setEditPermissions(
      Array.isArray(t.permissions) && t.permissions.length > 0
        ? [...t.permissions]
        : [...DEFAULT_TEACHER_PERMISSIONS]
    );
    setEditPhone(t.phone || '+258 ');
  };

  const handleSaveEditTeacher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTeacher) return;
    const nowTime = 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });
    const nextPermissions = editPermissions;

    const updatedAccounts = allAccounts.map(acc => {
      if (acc.id === editingTeacher.id && acc.role === 'teacher') {
        return {
          ...acc,
          name: editName.trim() || editingTeacher.name,
          institution: editInstitution.trim() || editingTeacher.institution,
          specialties: editSpecialties.length > 0 ? editSpecialties : editingTeacher.specialties,
          permissions: nextPermissions,
          phone: editPhone.trim() || editingTeacher.phone
        };
      }
      return acc;
    });

    onUpdateAccounts(updatedAccounts);
    if (isCloudAdmin) {
      void updateTeacherInCloud(editingTeacher.id, {
        name: editName.trim() || editingTeacher.name,
        institution: editInstitution.trim() || editingTeacher.institution,
        specialties: editSpecialties.length > 0 ? editSpecialties : editingTeacher.specialties,
        permissions: nextPermissions,
        phone: editPhone.trim() || editingTeacher.phone,
      });
    }

    const auditEntry: AuditLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: nowTime,
      action: 'EDIÇÃO_DADOS_DOCENTE',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: editingTeacher.email,
      operationType: 'EDITAR_DADOS_E_PERMISSÕES',
      details: `Dados e permissões (${nextPermissions.length}) de ${editingTeacher.email} actualizados pelo Administrador.`,
      status: 'SUCESSO'
    };
    saveAuditLog(auditEntry);

    setEditingTeacher(null);
    showToast('Dados e permissões do docente actualizados com sucesso!');
  };

  // -----------------------------------------------------------------
  // 8. SUSPENDER / REATIVAR CONTA DE ALUNO
  // -----------------------------------------------------------------
  const handleToggleStudentStatus = (student: StudentProfile) => {
    const currentlySuspended = student.accountStatus === 'SUSPENDED';
    const nextStatus: 'ACTIVE' | 'SUSPENDED' = currentlySuspended ? 'ACTIVE' : 'SUSPENDED';
    const nowTime = 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' });

    const updated = allAccounts.map(acc => {
      if (acc.id === student.id && acc.role === 'student') {
        return {
          ...acc,
          accountStatus: nextStatus,
          suspensionReason: nextStatus === 'SUSPENDED' ? 'Suspenso pela administração' : undefined,
        };
      }
      return acc;
    });
    onUpdateAccounts(updated);
    if (isCloudAdmin) {
      void updateStudentStatusInCloud(
        student.id,
        nextStatus,
        nextStatus === 'SUSPENDED' ? 'Suspenso pela administração' : ''
      );
    }

    saveAuditLog({
      id: `log-${Date.now()}`,
      timestamp: nowTime,
      action: nextStatus === 'SUSPENDED' ? 'SUSPENSÃO_ALUNO' : 'REATIVAÇÃO_ALUNO',
      userEmail: admin.email,
      adminResponsible: admin.email,
      affectedUserEmail: student.email,
      operationType: nextStatus === 'SUSPENDED' ? 'SUSPENDER_ALUNO' : 'REATIVAR_ALUNO',
      previousStatus: currentlySuspended ? 'SUSPENDED' : 'ACTIVE',
      newStatus: nextStatus,
      details: `Estado da conta do aluno ${student.name} (${student.email}) alterado para ${nextStatus}.`,
      status: nextStatus === 'SUSPENDED' ? 'AVISO' : 'SUCESSO',
    });

    showToast(
      nextStatus === 'SUSPENDED'
        ? `Conta de ${student.name} suspensa.`
        : `Conta de ${student.name} reativada.`
    );
  };

  // Filtered teachers list
  const filteredTeachers = teachers.filter(tch => {
    const status = getNormalizedStatus(tch);
    const matchesFilter = 
      teacherSubFilter === 'ALL' ||
      (teacherSubFilter === 'ACTIVE' && status === 'ACTIVE') ||
      (teacherSubFilter === 'SUSPENDED' && status === 'SUSPENDED') ||
      (teacherSubFilter === 'REVOKED' && status === 'REVOKED') ||
      (teacherSubFilter === 'INVITED' && (status === 'INVITED' || status === 'PENDING'));

    const matchesSearch = searchTerm.trim() === '' ||
      tch.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tch.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tch.institution.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tch.specialties.some(s => s.toLowerCase().includes(searchTerm.toLowerCase()));

    return matchesFilter && matchesSearch;
  });

  const activeTeachersCount = teachers.filter(t => getNormalizedStatus(t) === 'ACTIVE').length;
  const suspendedTeachersCount = teachers.filter(t => getNormalizedStatus(t) === 'SUSPENDED').length;
  const revokedTeachersCount = teachers.filter(t => getNormalizedStatus(t) === 'REVOKED').length;
  const pendingInvitesCount = invitations.filter(i => i.status === 'INVITED' || i.status === 'PENDING').length;

  // Filtered teacher audit logs
  const teacherAuditLogs = auditLogs.filter(log => 
    log.action.includes('DOCENTE') || 
    log.operationType ||
    log.affectedUserEmail
  );

  return (
    <div className="space-y-6 text-stone-900 animate-fade-in">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="bg-emerald-850 text-white px-4 py-3 rounded-xl border border-emerald-700 shadow-sm flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="flex items-center space-x-2.5">
            <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-medium">{toastMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-emerald-200 hover:text-white p-1 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin Executive Header */}
      <div className="bg-rose-950 text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-rose-900">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center space-x-1.5 bg-amber-400/20 text-amber-300 border border-amber-400/30 font-semibold px-3 py-1 rounded-full uppercase tracking-wider text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                <span>Administração Central</span>
              </span>
              <span className="text-rose-200 font-mono text-[11px]">{admin.email}</span>
            </div>

            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {admin.name}
            </h1>

            <p className="text-rose-100/90 text-xs sm:text-sm leading-relaxed">
              Controlo de professores por convite administrativo, gestão de estudantes, catálogo oficial de exames e auditoria de segurança.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setInviteModalOpen(true)}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-stone-900 rounded-xl text-xs font-bold transition shadow-sm flex items-center space-x-1.5 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Convidar Professor</span>
            </button>

            <button
              type="button"
              onClick={onLogout || onOpenSwitchRole}
              className="px-3.5 py-2.5 bg-rose-900/70 hover:bg-rose-800 text-white border border-rose-700 rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Terminar Sessão</span>
            </button>
          </div>
        </div>
      </div>

      {/* Navigation Pill Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-stone-200 shadow-2xs overflow-x-auto no-scrollbar">
        <nav className="flex items-center space-x-1 text-xs font-semibold min-w-max">
          {[
            { id: 'teachers', label: `Professores (${teachers.length})`, icon: Award },
            { id: 'students', label: `Alunos (${students.length})`, icon: Users },
            { id: 'academic', label: `Catálogo Académico (${examsList.length})`, icon: Building },
            { id: 'overview', label: 'Visão Geral', icon: TrendingUp },
            { id: 'audit', label: `Auditoria (${auditLogs.length})`, icon: ShieldCheck },
            { id: 'security', label: 'Segurança & Nuvem', icon: Lock },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2.5 rounded-xl flex items-center space-x-2 transition whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-emerald-850 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-300' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: GESTÃO DE PROFESSORES */}
      {/* ======================================================== */}
      {activeTab === 'teachers' && (
        <div className="space-y-5">
          {/* Segmented KPI Filter Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { id: 'ALL', label: 'Total Professores', count: teachers.length, sub: 'Registados' },
              { id: 'ACTIVE', label: 'Activos', count: activeTeachersCount, sub: 'Autorizados' },
              { id: 'INVITED', label: 'Convites', count: pendingInvitesCount, sub: 'Pendentes' },
              { id: 'SUSPENDED', label: 'Suspensos', count: suspendedTeachersCount, sub: 'Bloqueados' },
              { id: 'REVOKED', label: 'Revogados', count: revokedTeachersCount, sub: 'Cancelados' },
            ].map((item) => {
              const selected = teacherSubFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTeacherSubFilter(item.id as any)}
                  className={`p-4 rounded-2xl border text-left transition cursor-pointer ${
                    selected
                      ? 'bg-emerald-850 text-white border-emerald-900 shadow-sm'
                      : 'bg-white text-stone-900 border-stone-200 hover:border-emerald-700'
                  }`}
                >
                  <div
                    className={`text-[11px] font-bold uppercase tracking-wider ${
                      selected ? 'text-amber-300' : 'text-stone-500'
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums mt-1">{item.count}</div>
                  <div className={`text-[11px] mt-0.5 ${selected ? 'text-emerald-200' : 'text-stone-500'}`}>
                    {item.sub}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Action & Filter Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: 'Todos' },
                { id: 'ACTIVE', label: `Activos (${activeTeachersCount})` },
                { id: 'INVITED', label: `Convites (${pendingInvitesCount})` },
                { id: 'SUSPENDED', label: `Suspensos (${suspendedTeachersCount})` },
                { id: 'REVOKED', label: `Revogados (${revokedTeachersCount})` },
                { id: 'AUDIT', label: 'Histórico' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTeacherSubFilter(f.id as any)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    teacherSubFilter === f.id
                      ? 'bg-emerald-850 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center space-x-2.5">
              <div className="relative flex-1 sm:flex-none">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Pesquisar docente, e-mail..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 pr-3 py-2 text-xs border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-700 w-full sm:w-60 text-stone-900"
                />
              </div>

              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                className="px-4 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 cursor-pointer shrink-0"
              >
                <PlusCircle className="w-4 h-4 text-amber-300" />
                <span>Convidar</span>
              </button>
            </div>
          </div>

          {/* VIEW A: HISTÓRICO DE AUDITORIA DE PROFESSORES */}
          {teacherSubFilter === 'AUDIT' ? (
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200 pb-3">
                <div>
                  <h3 className="font-serif font-bold text-lg text-stone-900">
                    Histórico de Alterações de Professores
                  </h3>
                  <p className="text-xs text-stone-500">
                    Registo de convites, ativações, suspensões e revogações.
                  </p>
                </div>
                <span className="text-xs bg-stone-100 border border-stone-200 px-3 py-1 rounded-full font-mono text-stone-700 self-start sm:self-auto">
                  {teacherAuditLogs.length} registos
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 text-stone-600 uppercase font-bold border-b border-stone-200">
                    <tr>
                      <th className="px-3.5 py-3">Data</th>
                      <th className="px-3.5 py-3">Responsável</th>
                      <th className="px-3.5 py-3">Docente</th>
                      <th className="px-3.5 py-3">Operação</th>
                      <th className="px-3.5 py-3">Anterior</th>
                      <th className="px-3.5 py-3">Novo Estado</th>
                      <th className="px-3.5 py-3">Detalhes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {teacherAuditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-stone-50">
                        <td className="px-3.5 py-3 font-mono text-[11px] whitespace-nowrap text-stone-500 tabular-nums">
                          {log.timestamp}
                        </td>
                        <td className="px-3.5 py-3 font-medium text-stone-900">
                          {log.adminResponsible || log.userEmail}
                        </td>
                        <td className="px-3.5 py-3 font-mono text-[11px] text-stone-700">
                          {log.affectedUserEmail || '-'}
                        </td>
                        <td className="px-3.5 py-3">
                          <span className="font-semibold bg-stone-100 text-stone-800 px-2 py-0.5 rounded-full text-[10px] uppercase">
                            {log.operationType || log.action}
                          </span>
                        </td>
                        <td className="px-3.5 py-3">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                            {log.previousStatus || '-'}
                          </span>
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                              log.newStatus === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : log.newStatus === 'SUSPENDED'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : log.newStatus === 'REVOKED'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-stone-100 text-stone-700 border-stone-200'
                            }`}
                          >
                            {log.newStatus || log.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-stone-600 max-w-xs truncate" title={log.details}>
                          {log.details}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : teacherSubFilter === 'INVITED' ? (
            /* VIEW B: CONVITES PENDENTES */
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <div>
                  <h3 className="font-serif font-bold text-lg text-stone-900">Convites Administrativos Emitidos</h3>
                  <p className="text-xs text-stone-500">
                    Tokens temporários de utilização única aguardando ativação pelo docente.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(true)}
                  className="px-3.5 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold transition flex items-center space-x-1 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-amber-300" />
                  <span>Novo Convite</span>
                </button>
              </div>

              {invitations.length === 0 ? (
                <div className="text-center py-8 text-stone-500 text-xs">
                  Nenhum convite pendente no momento.
                </div>
              ) : (
                <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl overflow-hidden">
                  {invitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-4 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-stone-50 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-serif font-bold text-base text-stone-900">
                            {inv.fullName || 'Docente Convidado'}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase border ${
                              inv.status === 'INVITED'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : inv.status === 'USED'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                : inv.status === 'REVOKED'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-stone-100 text-stone-700 border-stone-200'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </div>
                        <div className="text-xs text-stone-600">
                          <span className="font-mono font-semibold text-stone-800">{inv.email}</span> ·{' '}
                          {inv.institution} · {inv.specialties.join(', ')}
                        </div>
                        <div className="text-[11px] text-stone-500 font-mono pt-0.5">
                          Token:{' '}
                          <strong className="text-stone-900 bg-stone-100 px-2 py-0.5 rounded border border-stone-200 select-all">
                            {inv.token}
                          </strong>
                          <span className="text-stone-400 ml-2">Expira: {inv.expiresAt}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {inv.status === 'INVITED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(inv.token);
                                showToast(`Token ${inv.token} copiado!`);
                              }}
                              className="px-3 py-1.5 border border-stone-300 hover:bg-stone-100 rounded-xl text-xs font-semibold text-stone-700 flex items-center space-x-1 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleResendInvitation(inv)}
                              className="px-3 py-1.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold transition flex items-center space-x-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Renovar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRevokeInvitation(inv)}
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition flex items-center space-x-1 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Revogar</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            /* VIEW C: LISTA PRINCIPAL DE PROFESSORES */
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200 pb-3">
                <div>
                  <h3 className="font-serif font-bold text-lg text-stone-900">Corpo Docente e Permissões</h3>
                  <p className="text-xs text-stone-500">
                    Apenas docentes com estado <strong>ACTIVE</strong> acedem ao painel de publicação.
                  </p>
                </div>
                <div className="text-xs text-stone-500 font-mono">
                  {filteredTeachers.length} docentes
                </div>
              </div>

              {filteredTeachers.length === 0 ? (
                <div className="text-center py-8 text-stone-500 text-xs">
                  Nenhum docente encontrado para os critérios seleccionados.
                </div>
              ) : (
                <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl overflow-hidden">
                  {filteredTeachers.map((tch) => {
                    const status = getNormalizedStatus(tch);
                    return (
                      <div
                        key={tch.id}
                        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white hover:bg-stone-50 transition"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-serif font-bold text-base text-stone-900">{tch.name}</span>
                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase border ${
                                status === 'ACTIVE'
                                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                  : status === 'SUSPENDED'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : status === 'REVOKED'
                                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                                  : 'bg-stone-100 text-stone-700 border-stone-200'
                              }`}
                            >
                              {status}
                            </span>
                            {tch.invitedBy && (
                              <span className="text-[10px] text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full font-mono">
                                Por convite
                              </span>
                            )}
                          </div>

                          <div className="text-xs text-stone-600">
                            {tch.institution} · <span className="font-mono text-stone-700">{tch.email}</span>
                            {tch.phone && <span className="text-stone-500 ml-2">· {tch.phone}</span>}
                          </div>

                          <div className="text-xs text-stone-600 flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-stone-700">Disciplinas:</span>
                            {tch.specialties.map((s) => (
                              <span
                                key={s}
                                className="bg-stone-100 text-stone-800 px-2.5 py-0.5 rounded-full text-[11px] font-medium border border-stone-200"
                              >
                                {s}
                              </span>
                            ))}
                            {tch.nuitOrStaffId && (
                              <span className="text-stone-500 font-mono text-[11px] ml-1">
                                (ID: {tch.nuitOrStaffId})
                              </span>
                            )}
                          </div>

                          {status === 'SUSPENDED' && tch.suspensionReason && (
                            <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 mt-1">
                              <strong>Motivo:</strong> {tch.suspensionReason}
                            </div>
                          )}
                        </div>

                        {/* Administrative Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleOpenEditTeacher(tch)}
                            className="px-3 py-1.5 border border-stone-300 hover:bg-stone-100 text-stone-700 rounded-xl text-xs font-semibold transition flex items-center space-x-1 cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>

                          {status === 'ACTIVE' ? (
                            <button
                              type="button"
                              onClick={() => setSuspendingTeacher(tch)}
                              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold transition flex items-center space-x-1 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Suspender</span>
                            </button>
                          ) : status === 'SUSPENDED' ? (
                            <button
                              type="button"
                              onClick={() => handleReactivateTeacher(tch)}
                              className="px-3 py-1.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold transition flex items-center space-x-1 cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Reativar</span>
                            </button>
                          ) : null}

                          {status !== 'REVOKED' && (
                            <button
                              type="button"
                              onClick={() => setRevokingTeacher(tch)}
                              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition flex items-center space-x-1 cursor-pointer"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              <span>Revogar</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: OVERVIEW METRICS (REAL DATA ONLY) */}
      {/* ======================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-1">
              <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider block">
                Estudantes Registados
              </span>
              <div className="text-2xl font-mono font-bold text-emerald-950 tabular-nums">
                {students.length}
              </div>
              <span className="text-[11px] text-stone-500 block">Contas activas na plataforma</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-1">
              <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider block">
                Corpo Docente Activo
              </span>
              <div className="text-2xl font-mono font-bold text-emerald-950 tabular-nums">
                {activeTeachersCount}
              </div>
              <span className="text-[11px] text-emerald-800 font-semibold block">
                Validados por convite
              </span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-1">
              <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider block">
                Exames Homologados
              </span>
              <div className="text-2xl font-mono font-bold text-emerald-950 tabular-nums">
                {examsList.length}
              </div>
              <span className="text-[11px] text-stone-500 block">Catálogo disponível</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-2xs space-y-1">
              <span className="text-[11px] text-stone-500 font-bold uppercase tracking-wider block">
                Instituições
              </span>
              <div className="text-2xl font-mono font-bold text-emerald-950 tabular-nums">
                {universitiesList.length}
              </div>
              <span className="text-[11px] text-stone-500 block">Ensino Superior</span>
            </div>
          </div>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-lg text-stone-900">Políticas de Segurança RBAC</h3>
              <span className="bg-emerald-50 text-emerald-900 border border-emerald-200 font-bold px-3 py-1 rounded-full text-xs">
                Controlo Activo
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                <span className="font-bold text-stone-900 block">
                  Registo Público Exclusivo para Estudantes
                </span>
                <span className="text-stone-600 leading-relaxed">
                  O registo público atribui apenas o perfil student. Docentes requerem convite administrativo.
                </span>
              </div>
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                <span className="font-bold text-stone-900 block">Tokens de Utilização Única</span>
                <span className="text-stone-600 leading-relaxed">
                  Cada convite gera um token temporário vinculado ao e-mail institucional do docente.
                </span>
              </div>
              <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 space-y-1">
                <span className="font-bold text-stone-900 block">Suspensão e Revogação Imediata</span>
                <span className="text-stone-600 leading-relaxed">
                  Contas suspensas ou revogadas perdem de imediato acesso ao painel e às turmas.
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 3: STUDENTS MANAGEMENT */}
      {/* ======================================================== */}
      {activeTab === 'students' && (
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 pb-3">
            <div>
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Gestão de Alunos ({students.length})
              </h3>
              <p className="text-xs text-stone-500">
                Estudantes registados através da inscrição pública.
              </p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                placeholder="Pesquisar aluno por nome ou e-mail..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="pl-9 pr-3 py-2 text-xs border border-stone-300 rounded-xl w-full sm:w-64 text-stone-900 focus:outline-hidden focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl overflow-hidden">
            {students
              .filter(
                (std) =>
                  studentSearch.trim() === '' ||
                  std.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
                  std.email.toLowerCase().includes(studentSearch.toLowerCase())
              )
              .map((std) => {
                const suspended = std.accountStatus === 'SUSPENDED';
                return (
                  <div
                    key={std.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white hover:bg-stone-50"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-serif font-bold text-base text-stone-900">{std.name}</span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase border ${
                            suspended
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          }`}
                        >
                          {suspended ? 'SUSPENSO' : 'ACTIVO'}
                        </span>
                      </div>
                      <div className="text-xs text-stone-600">
                        Curso: <strong className="text-stone-800">{std.targetCourse}</strong> ({std.targetUniversity}) · Meta:{' '}
                        <span className="font-mono font-semibold">{std.targetCutoffScore}</span> valores
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono">
                        {std.email} {std.phone ? `· ${std.phone}` : ''} ·{' '}
                        {(std.enrolledSubjects || ['Matemática']).join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleStudentStatus(std)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          suspended
                            ? 'bg-emerald-850 hover:bg-emerald-950 text-white'
                            : 'bg-amber-600 hover:bg-amber-700 text-white'
                        }`}
                      >
                        {suspended ? 'Reativar Aluno' : 'Suspender Aluno'}
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 4: ACADEMIC INSTITUTIONS, EXAMS, QUESTIONS & SUBJECTS */}
      {/* ======================================================== */}
      {activeTab === 'academic' && (
        <div className="space-y-6">
          {/* 4A. Create & Manage Exams */}
          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
            <div className="border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Gestão de Exames ({examsList.length})
              </h3>
              <p className="text-xs text-stone-500">
                Crie, publique, mova para rascunho ou elimine exames no catálogo oficial.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newExamTitle.trim()) return;
                const uniObj =
                  universitiesList.find((u) => u.code === newExamUniCode) || universitiesList[0];
                const created: Exam = {
                  id: `exam-adm-${Date.now()}`,
                  title: newExamTitle.trim(),
                  university: uniObj.name,
                  universityCode: newExamUniCode,
                  subject: newExamSubject,
                  year: Number(newExamYear) || 2025,
                  durationMinutes: Number(newExamDuration) || 120,
                  totalQuestions: 0,
                  passingScoreSuggestion: 14.0,
                  description: `Exame oficial criado pela administração central (${uniObj.code}).`,
                  questions: [],
                  authorId: admin.id,
                  authorName: admin.name,
                  authorInstitution: 'Administração Central Exame Master',
                  authorEmail: admin.email,
                  isPublished: true,
                };
                onAddExam(created);
                setAdminQExamId(created.id);
                setNewExamTitle('');
                showToast(`Exame "${created.title}" adicionado!`);
              }}
              className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 bg-stone-50 p-4 rounded-xl border border-stone-200"
            >
              <input
                type="text"
                required
                placeholder="Título do Exame *"
                value={newExamTitle}
                onChange={(e) => setNewExamTitle(e.target.value)}
                className="sm:col-span-2 text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
              />
              <select
                value={newExamUniCode}
                onChange={(e) => setNewExamUniCode(e.target.value as any)}
                className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
              >
                {universitiesList.map((u) => (
                  <option key={u.code} value={u.code}>
                    {u.code}
                  </option>
                ))}
              </select>
              <select
                value={newExamSubject}
                onChange={(e) => setNewExamSubject(e.target.value)}
                className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
              >
                {subjectsState
                  .filter((s) => s.active)
                  .map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
              </select>
              <div className="flex space-x-1.5">
                <input
                  type="number"
                  value={newExamYear}
                  onChange={(e) => setNewExamYear(Number(e.target.value))}
                  className="w-20 text-xs px-2.5 py-2 border border-stone-300 rounded-xl bg-white font-mono text-stone-900"
                />
                <button
                  type="submit"
                  className="flex-1 px-3 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Criar
                </button>
              </div>
            </form>

            <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl overflow-hidden">
              {examsList.map((ex) => {
                const published = ex.isPublished !== false;
                return (
                  <div
                    key={ex.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-stone-50 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-stone-900">{ex.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            published
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-stone-100 text-stone-700 border-stone-200'
                          }`}
                        >
                          {published ? 'Publicado' : 'Rascunho'}
                        </span>
                      </div>
                      <div className="text-stone-500 mt-0.5">
                        {ex.universityCode} · {ex.subject} ·{' '}
                        <span className="font-mono tabular-nums">{ex.year}</span> ·{' '}
                        <span className="font-mono tabular-nums">{ex.questions.length}</span> questões
                      </div>
                    </div>
                    <div className="flex items-center space-x-2 shrink-0">
                      {onUpdateExam && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateExam({ ...ex, isPublished: !published });
                            showToast(
                              published
                                ? 'Exame movido para rascunho.'
                                : 'Exame publicado para os alunos.'
                            );
                          }}
                          className="px-3 py-1.5 border border-stone-300 hover:bg-stone-100 rounded-xl font-semibold text-stone-700 cursor-pointer"
                        >
                          {published ? 'Despublicar' : 'Publicar'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteExam(ex.id);
                          showToast(`Exame "${ex.title}" eliminado.`);
                        }}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-semibold cursor-pointer"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4B. Admin Question Management */}
          {onAddQuestionToExam && examsList.length > 0 && (
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
              <div className="border-b border-stone-200 pb-3">
                <h3 className="font-serif font-bold text-lg text-stone-900">
                  Gestão de Perguntas de Exames
                </h3>
                <p className="text-xs text-stone-500">
                  Adicione questões interactivas a qualquer exame do catálogo.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const targetExam = examsList.find((ex) => ex.id === adminQExamId) || examsList[0];
                  if (!targetExam || !adminQStatement.trim()) return;
                  const newQ: Question = {
                    id: `q-adm-${Date.now()}`,
                    examId: targetExam.id,
                    university: targetExam.university,
                    subject: targetExam.subject,
                    year: targetExam.year,
                    topic: adminQTopic.trim() || 'Geral',
                    difficulty: adminQDifficulty,
                    statement: adminQStatement.trim(),
                    options: [
                      { key: 'A', text: adminQOptA.trim() },
                      { key: 'B', text: adminQOptB.trim() },
                      { key: 'C', text: adminQOptC.trim() },
                      { key: 'D', text: adminQOptD.trim() },
                    ],
                    correctOption: adminQCorrect,
                    explanation: {
                      summary: adminQExplanation.trim() || 'Resolução oficial Exame Master.',
                      steps: adminQExplanation.trim()
                        ? [adminQExplanation.trim()]
                        : ['Resolução oficial Exame Master.'],
                    },
                  };
                  onAddQuestionToExam(targetExam.id, newQ);
                  setAdminQStatement('');
                  setAdminQOptA('');
                  setAdminQOptB('');
                  setAdminQOptC('');
                  setAdminQOptD('');
                  setAdminQExplanation('');
                  showToast('Questão adicionada ao exame!');
                }}
                className="space-y-3 bg-stone-50 p-4 rounded-xl border border-stone-200"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={adminQExamId || examsList[0]?.id}
                    onChange={(e) => setAdminQExamId(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  >
                    {examsList.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} ({ex.subject})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    placeholder="Tópico *"
                    value={adminQTopic}
                    onChange={(e) => setAdminQTopic(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  />
                  <select
                    value={adminQDifficulty}
                    onChange={(e) => setAdminQDifficulty(e.target.value as any)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  >
                    <option value="Fácil">Fácil</option>
                    <option value="Médio">Médio</option>
                    <option value="Difícil">Difícil</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  placeholder="Enunciado da questão *"
                  value={adminQStatement}
                  onChange={(e) => setAdminQStatement(e.target.value)}
                  className="w-full text-xs p-3 border border-stone-300 rounded-xl bg-white resize-none text-stone-900 font-serif"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Opção A"
                    value={adminQOptA}
                    onChange={(e) => setAdminQOptA(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Opção B"
                    value={adminQOptB}
                    onChange={(e) => setAdminQOptB(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Opção C"
                    value={adminQOptC}
                    onChange={(e) => setAdminQOptC(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Opção D"
                    value={adminQOptD}
                    onChange={(e) => setAdminQOptD(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={adminQCorrect}
                    onChange={(e) => setAdminQCorrect(e.target.value as any)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white font-semibold text-stone-900"
                  >
                    <option value="A">Correcta: A</option>
                    <option value="B">Correcta: B</option>
                    <option value="C">Correcta: C</option>
                    <option value="D">Correcta: D</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Explicação / Resolução"
                    value={adminQExplanation}
                    onChange={(e) => setAdminQExplanation(e.target.value)}
                    className="flex-1 text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Adicionar Questão
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4C. Subjects & Universities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
              <div className="border-b border-stone-200 pb-3">
                <h3 className="font-serif font-bold text-lg text-stone-900">
                  Disciplinas ({subjectsState.length})
                </h3>
                <p className="text-xs text-stone-500">
                  Disciplinas disponíveis para exames e inscrição dos alunos.
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newSubjectName.trim()) return;
                  const next: SubjectDefinition[] = [
                    ...subjectsState,
                    { id: `sub-${Date.now()}`, name: newSubjectName.trim(), active: true },
                  ];
                  setSubjectsState(next);
                  onUpdateSubjects?.(next);
                  setNewSubjectName('');
                  showToast('Disciplina adicionada!');
                }}
                className="flex space-x-2"
              >
                <input
                  type="text"
                  placeholder="Nova disciplina (ex: Filosofia)"
                  value={newSubjectName}
                  onChange={(e) => setNewSubjectName(e.target.value)}
                  className="flex-1 text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Adicionar
                </button>
              </form>
              <div className="flex flex-wrap gap-2">
                {subjectsState.map((sub) => (
                  <div
                    key={sub.id}
                    className={`px-3 py-1.5 rounded-xl border text-xs flex items-center space-x-2 ${
                      sub.active
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-stone-100 border-stone-200 text-stone-500'
                    }`}
                  >
                    <span className="font-semibold">{sub.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = subjectsState.map((s) =>
                          s.id === sub.id ? { ...s, active: !s.active } : s
                        );
                        setSubjectsState(next);
                        onUpdateSubjects?.(next);
                      }}
                      className="text-[11px] underline cursor-pointer"
                    >
                      {sub.active ? 'Desactivar' : 'Activar'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
              <div className="border-b border-stone-200 pb-3">
                <h3 className="font-serif font-bold text-lg text-stone-900">
                  Universidades ({universitiesList.length})
                </h3>
                <p className="text-xs text-stone-500">Instituições contempladas no catálogo oficial.</p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newUniName.trim() || !newUniCode.trim()) return;
                  setUniversitiesList((prev) => [
                    ...prev,
                    {
                      code: newUniCode.trim().toUpperCase(),
                      name: newUniName.trim(),
                      location: newUniLocation.trim() || 'Moçambique',
                    } as any,
                  ]);
                  setNewUniName('');
                  setNewUniCode('');
                  setNewUniLocation('');
                  showToast('Instituição registada!');
                }}
                className="grid grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  placeholder="Sigla (ex: USTM)"
                  value={newUniCode}
                  onChange={(e) => setNewUniCode(e.target.value)}
                  className="text-xs px-2.5 py-2 border border-stone-300 rounded-xl text-stone-900"
                />
                <input
                  type="text"
                  placeholder="Nome da Instituição"
                  value={newUniName}
                  onChange={(e) => setNewUniName(e.target.value)}
                  className="text-xs px-2.5 py-2 border border-stone-300 rounded-xl text-stone-900"
                />
                <div className="flex space-x-1">
                  <input
                    type="text"
                    placeholder="Cidade"
                    value={newUniLocation}
                    onChange={(e) => setNewUniLocation(e.target.value)}
                    className="w-full text-xs px-2.5 py-2 border border-stone-300 rounded-xl text-stone-900"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 bg-emerald-850 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </form>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto">
                {universitiesList.map((uni) => (
                  <div
                    key={uni.code}
                    className="p-3 rounded-xl border border-stone-200 bg-stone-50 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-stone-900">{uni.name}</span>
                      <span className="font-mono text-[10px] font-bold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        {uni.code}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500">{uni.location}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 5: AUDITORIA GLOBAL DO SISTEMA */}
      {/* ======================================================== */}
      {activeTab === 'audit' && (
        <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
          <div className="border-b border-stone-200 pb-3">
            <h3 className="font-serif font-bold text-lg text-stone-900">
              Auditoria de Segurança e Logs
            </h3>
            <p className="text-xs text-stone-500">
              Registo cronológico das operações administrativas na plataforma.
            </p>
          </div>

          <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl overflow-hidden">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 bg-white hover:bg-stone-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-stone-900 font-mono">{log.action}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                        log.status === 'SUCESSO'
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : log.status === 'AVISO'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      {log.status}
                    </span>
                  </div>
                  <p className="text-stone-600">{log.details}</p>
                </div>
                <div className="sm:text-right shrink-0">
                  <span className="text-stone-400 font-mono text-[11px] block tabular-nums">
                    {log.timestamp}
                  </span>
                  <span className="text-stone-500 font-mono text-[10px]">
                    {log.adminResponsible || log.userEmail}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 6: SEGURANÇA, ALTERAÇÃO DE SENHA ADMIN & CLOUD SYNC */}
      {/* ======================================================== */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setPwdFeedback(null);
              if (newAdminPwd.length < 6) {
                setPwdFeedback({
                  ok: false,
                  text: 'A nova senha deve ter pelo menos 6 caracteres.',
                });
                return;
              }
              if (newAdminPwd !== confirmAdminPwd) {
                setPwdFeedback({
                  ok: false,
                  text: 'A confirmação da nova senha não coincide.',
                });
                return;
              }
              const res = await changeAdminPassword(currAdminPwd, newAdminPwd);
              setPwdFeedback({ ok: res.ok, text: res.message });
              if (res.ok) {
                setCurrAdminPwd('');
                setNewAdminPwd('');
                setConfirmAdminPwd('');
                saveAuditLog({
                  id: `log-${Date.now()}`,
                  timestamp:
                    'Hoje às ' +
                    new Date().toLocaleTimeString('pt-MZ', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  action: 'ALTERAÇÃO_SENHA_ADMINISTRADOR',
                  userEmail: admin.email,
                  adminResponsible: admin.email,
                  details: 'Senha exclusiva do administrador alterada com sucesso no servidor.',
                  status: 'SEGURANÇA',
                });
              }
            }}
            className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4"
          >
            <div className="border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Alterar Senha do Administrador
              </h3>
              <p className="text-xs text-stone-500">
                A nova senha é encriptada no servidor e substitui a senha actual imediatamente.
              </p>
            </div>

            {pwdFeedback && (
              <div
                className={`p-3 rounded-xl text-xs border ${
                  pwdFeedback.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {pwdFeedback.text}
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-800">Senha Actual *</label>
              <input
                type="password"
                required
                value={currAdminPwd}
                onChange={(e) => setCurrAdminPwd(e.target.value)}
                className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl text-stone-900"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-800">
                Nova Senha * (mín. 6 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newAdminPwd}
                onChange={(e) => setNewAdminPwd(e.target.value)}
                className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl text-stone-900"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-800">Confirmar Nova Senha *</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmAdminPwd}
                onChange={(e) => setConfirmAdminPwd(e.target.value)}
                className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl text-stone-900"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              Guardar Nova Senha Administrativa
            </button>
          </form>

          <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
            <div className="border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Sincronização Firestore (Nuvem)
              </h3>
              <p className="text-xs text-stone-500">
                Ligue a sessão Google de {admin.email} para sincronizar convites, docentes e auditoria no Firestore.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 text-xs space-y-2">
              <div>
                <span className="text-stone-500">Sessão Servidor (Bearer): </span>
                <strong className="text-emerald-800">
                  {adminSession ? 'Activa em Memória' : 'Inactiva'}
                </strong>
              </div>
              <div>
                <span className="text-stone-500">Sessão Firebase Firestore: </span>
                <strong className={isCloudAdmin ? 'text-emerald-800' : 'text-amber-700'}>
                  {isCloudAdmin
                    ? `Sincronizado (${firebaseUser?.email})`
                    : 'Apenas sessão local/servidor'}
                </strong>
              </div>
            </div>

            {!isCloudAdmin && authError && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {authError}
              </div>
            )}

            {!isCloudAdmin && (
              <button
                type="button"
                disabled={isLoggingIn}
                onClick={() => {
                  clearAuthError();
                  void signInWithGoogle();
                }}
                className="w-full py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold flex items-center justify-center space-x-2 cursor-pointer"
              >
                <Cloud className="w-4 h-4 text-amber-300" />
                <span>
                  {isLoggingIn ? 'A conectar...' : 'Ligar Conta Google Admin ao Firestore'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 1: REGISTAR E ENVIAR CONVITE SEGURO AO PROFESSOR */}
      {/* ======================================================== */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-850 text-amber-300 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-lg text-stone-900">Convidar Professor Oficial</h3>
                  <span className="text-xs text-stone-500">Autorização Administrativa Controlada</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-0.5">
              <strong className="block">Controlo Restrito de Acesso</strong>
              <span>
                O docente receberá um token único e temporário vinculado ao e-mail informado.
              </span>
            </div>

            <form onSubmit={handleSendTeacherInvitation} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  E-mail Institucional do Professor *
                </label>
                <input
                  type="email"
                  required
                  placeholder="ex: professor.silva@uem.ac.mz"
                  value={newTeacherEmail}
                  onChange={(e) => setNewTeacherEmail(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-700 font-mono text-stone-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  Nome Completo (Opcional no Convite)
                </label>
                <input
                  type="text"
                  placeholder="ex: Prof. Dr. Armando Nhantumbo"
                  value={newTeacherName}
                  onChange={(e) => setNewTeacherName(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-700 text-stone-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  Instituição de Ensino Superior *
                </label>
                <select
                  value={newTeacherInstitution}
                  onChange={(e) => setNewTeacherInstitution(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl bg-white text-stone-900"
                >
                  <option value="Universidade Eduardo Mondlane (UEM)">Universidade Eduardo Mondlane (UEM)</option>
                  <option value="Universidade Pedagógica (UP)">Universidade Pedagógica (UP)</option>
                  <option value="Universidade Lúrio (UniLúrio)">Universidade Lúrio (UniLúrio)</option>
                  <option value="Universidade Zambeze (UniZambeze)">Universidade Zambeze (UniZambeze)</option>
                  <option value="Universidade Púnguè (UniPúnguè)">Universidade Púnguè (UniPúnguè)</option>
                  <option value="Universidade Rovuma (UniRovuma)">Universidade Rovuma (UniRovuma)</option>
                  <option value="Universidade Joaquim Chissano (UJC)">Universidade Joaquim Chissano (UJC)</option>
                  <option value="Instituto Superior de Relações Internacionais (ISRI)">ISRI</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  Disciplinas Autorizadas *
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {SUBJECTS.map((sub) => {
                    const checked = newTeacherSpecialties.includes(sub);
                    return (
                      <label
                        key={sub}
                        className="flex items-center space-x-2 p-2 border border-stone-200 rounded-xl cursor-pointer hover:bg-stone-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              if (newTeacherSpecialties.length > 1) {
                                setNewTeacherSpecialties(
                                  newTeacherSpecialties.filter((s) => s !== sub)
                                );
                              }
                            } else {
                              setNewTeacherSpecialties([...newTeacherSpecialties, sub]);
                            }
                          }}
                          className="rounded text-emerald-700"
                        />
                        <span className="text-stone-800">{sub}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  Permissões Pedagógicas
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {(
                    Object.keys(TEACHER_PERMISSION_LABELS) as Array<
                      keyof typeof TEACHER_PERMISSION_LABELS
                    >
                  ).map((permKey) => {
                    const checked = newTeacherPermissions.includes(permKey);
                    return (
                      <label
                        key={permKey}
                        className="flex items-center space-x-2 p-2 border border-stone-200 rounded-xl cursor-pointer hover:bg-stone-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              setNewTeacherPermissions(
                                newTeacherPermissions.filter((p) => p !== permKey)
                              );
                            } else {
                              setNewTeacherPermissions([...newTeacherPermissions, permKey]);
                            }
                          }}
                          className="rounded text-emerald-700"
                        />
                        <span className="text-stone-800">{TEACHER_PERMISSION_LABELS[permKey]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">Prazo de Validade</label>
                <select
                  value={inviteValidityDays}
                  onChange={(e) => setInviteValidityDays(Number(e.target.value))}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl bg-white text-stone-900"
                >
                  <option value={7}>7 dias (Padrão)</option>
                  <option value={14}>14 dias</option>
                  <option value={30}>30 dias</option>
                </select>
              </div>

              <div className="flex space-x-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setInviteModalOpen(false)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold transition flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-amber-300" />
                  <span>Gerar & Expedir Convite</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: CONFIRMAÇÃO DE CONVITE EXPEDIDO */}
      {/* ======================================================== */}
      {lastDispatchedInvite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-serif font-bold text-xl text-stone-900">Convite Administrativo Despachado</h3>
              <p className="text-xs text-stone-600">
                Token único gerado e associado ao e-mail:
              </p>
              <div className="font-mono text-xs font-bold text-emerald-900 bg-emerald-50 py-1.5 px-3 rounded-xl border border-emerald-200 inline-block">
                {lastDispatchedInvite.email}
              </div>
            </div>

            <div className="bg-stone-50 rounded-xl p-4 border border-stone-200 space-y-3 text-xs">
              <div>
                <span className="text-stone-600 font-semibold block mb-1">
                  Token de Utilização Única:
                </span>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    readOnly
                    value={lastDispatchedInvite.token}
                    className="flex-1 font-mono font-bold text-sm p-2 bg-white border border-stone-300 rounded-xl text-stone-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(lastDispatchedInvite.token);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 2000);
                    }}
                    className="px-3.5 py-2 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    {copiedToken ? (
                      <Check className="w-4 h-4 text-amber-300" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>{copiedToken ? 'Copiado' : 'Copiar'}</span>
                  </button>
                </div>
              </div>

              <div>
                <span className="text-stone-600 font-semibold block mb-1">
                  Link de Ativação Direta:
                </span>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    readOnly
                    value={lastDispatchedInvite.inviteLink}
                    className="flex-1 font-mono text-[11px] p-2 bg-white border border-stone-300 rounded-xl text-stone-700 truncate"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(lastDispatchedInvite.inviteLink);
                      setCopiedLink(true);
                      setTimeout(() => setCopiedLink(false), 2000);
                    }}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold flex items-center space-x-1 cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>{copiedLink ? 'Copiado' : 'Link'}</span>
                  </button>
                </div>
              </div>

              <div className="text-[11px] text-stone-500">
                Válido até: <strong>{lastDispatchedInvite.expiresAt}</strong>.
              </div>

              {emailDispatchNote && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900">
                  {emailDispatchNote}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setLastDispatchedInvite(null)}
              className="w-full py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
            >
              Concluir
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 3: EDITAR PROFESSOR */}
      {/* ======================================================== */}
      {editingTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-stone-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Editar Informações do Professor
              </h3>
              <button
                type="button"
                onClick={() => setEditingTeacher(null)}
                className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditTeacher} className="space-y-3.5">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  E-mail Institucional (Imutável)
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={editingTeacher.email}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-200 bg-stone-100 rounded-xl font-mono text-stone-600 cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">Nome Completo</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl text-stone-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">Instituição</label>
                <input
                  type="text"
                  value={editInstitution}
                  onChange={(e) => setEditInstitution(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl text-stone-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">Telefone</label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl text-stone-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  Disciplinas de Atuação
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {SUBJECTS.map((sub) => {
                    const checked = editSpecialties.includes(sub);
                    return (
                      <label
                        key={sub}
                        className="flex items-center space-x-2 p-2 border border-stone-200 rounded-xl cursor-pointer hover:bg-stone-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              if (editSpecialties.length > 1) {
                                setEditSpecialties(editSpecialties.filter((s) => s !== sub));
                              }
                            } else {
                              setEditSpecialties([...editSpecialties, sub]);
                            }
                          }}
                          className="rounded text-emerald-700"
                        />
                        <span className="text-stone-800">{sub}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  Permissões Activas
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {(
                    Object.keys(TEACHER_PERMISSION_LABELS) as Array<
                      keyof typeof TEACHER_PERMISSION_LABELS
                    >
                  ).map((permKey) => {
                    const checked = editPermissions.includes(permKey);
                    return (
                      <label
                        key={permKey}
                        className="flex items-center space-x-2 p-2 border border-stone-200 rounded-xl cursor-pointer hover:bg-stone-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            if (checked) {
                              setEditPermissions(editPermissions.filter((p) => p !== permKey));
                            } else {
                              setEditPermissions([...editPermissions, permKey]);
                            }
                          }}
                          className="rounded text-emerald-700"
                        />
                        <span className="text-stone-800">{TEACHER_PERMISSION_LABELS[permKey]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex space-x-2 pt-2 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setEditingTeacher(null)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Salvar Alterações
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 4: SUSPENDER CONTA DO PROFESSOR */}
      {/* ======================================================== */}
      {suspendingTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto">
              <Ban className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Suspender Acesso do Professor
              </h3>
              <p className="text-xs text-stone-600">
                Tem a certeza que deseja suspender a conta de <strong>{suspendingTeacher.name}</strong> ({suspendingTeacher.email})?
              </p>
              <div className="text-[11px] text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-200 text-left">
                Esta ação bloqueará de imediato o acesso ao Painel Docente e às avaliações.
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-800">
                Motivo da Suspensão (Obrigatório) *
              </label>
              <textarea
                rows={3}
                required
                placeholder="Indique a justificação da suspensão..."
                value={suspensionReason}
                onChange={(e) => setSuspensionReason(e.target.value)}
                className="w-full text-xs p-3 border border-stone-300 rounded-xl focus:outline-hidden focus:border-amber-600 resize-none text-stone-900"
              />
            </div>

            <div className="flex space-x-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSuspendingTeacher(null);
                  setSuspensionReason('');
                }}
                className="flex-1 py-2.5 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!suspensionReason.trim()}
                onClick={handleConfirmSuspension}
                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Confirmar Suspensão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 5: REVOGAR AUTORIZAÇÃO DOCENTE */}
      {/* ======================================================== */}
      {revokingTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Revogar Autorização Pedagógica
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Esta ação revogará definitivamente as permissões de docência de{' '}
                <strong>{revokingTeacher.name}</strong> ({revokingTeacher.email}).
              </p>
              <p className="text-[11px] text-rose-800 font-medium bg-rose-50 p-2.5 rounded-xl border border-rose-200">
                O acesso ao painel docente e às turmas será cancelado permanentemente e registado na auditoria.
              </p>
            </div>

            <div className="flex space-x-2 pt-1">
              <button
                type="button"
                onClick={() => setRevokingTeacher(null)}
                className="flex-1 py-2.5 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmRevocation}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Revogar em Definitivo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
