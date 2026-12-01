import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Clock,
  GraduationCap,
  CheckCircle2,
  XCircle,
  FileText,
  Play,
  Pause,
  Award,
  User,
  ChevronRight,
  ArrowLeft,
  RotateCcw,
  Search,
  Bookmark,
  BookmarkCheck,
  AlertTriangle,
  BarChart3,
  SlidersHorizontal,
  Compass,
  Check,
  HelpCircle,
  TrendingUp,
  Calculator,
  Volume2,
  Calendar,
  ExternalLink,
  Share2,
  Trash2,
  PlusCircle,
  Download,
  File,
  Film,
  UploadCloud,
  ShieldCheck,
  MessageSquare,
  Send,
  X,
  Cloud,
  LogOut,
  Lock,
  LogIn,
  UserPlus,
  KeyRound,
  Ban
} from 'lucide-react';

import {
  Exam,
  Question,
  StudyManual,
  VideoLesson,
  UserTarget,
  ExamAttemptRecord,
  UserAccount,
  StudentProfile,
  TeacherProfile,
  AdminProfile,
  TeacherEvaluation,
  AcademicContactMessage,
  TeacherInvitation,
  AuditLogEntry,
  SubjectDefinition,
  StudyPlan
} from './types';
import { useFirebase } from './contexts/FirebaseContext';
import {
  subscribePublicContent,
  subscribeStudentAttempts,
  subscribeEvaluations,
  subscribeAcademicMessages,
  subscribeStudentEnrollmentsForStaff,
  subscribeAdminManagementData,
  saveExamToCloud,
  deleteExamFromCloud,
  saveManualToCloud,
  deleteManualFromCloud,
  saveVideoToCloud,
  deleteVideoFromCloud,
  saveAttemptToCloud,
  clearStudentAttemptsInCloud,
  saveEvaluationToCloud,
  deleteEvaluationFromCloud,
  sendAcademicMessageToCloud,
  syncStudentProfileToCloud,
  syncBookmarksToCloud,
  getUserBookmarksFromCloud,
} from './services/firestoreSync';
import {
  AUTHORIZED_ADMIN_EMAIL,
  AppRoute,
  canAccessRoute,
  getDefaultRouteForAccount,
  hasPermission,
  isStudentSuspended,
  isTeacherActive,
  sanitizeSafeUrl,
} from './services/rbac';

import {
  initialUserTarget,
  initialVisitorProfile,
  UNIVERSITIES,
  SUBJECTS,
  INITIAL_SUBJECT_DEFINITIONS,
  EXAMS_LIST,
  STUDY_MANUALS,
  VIDEO_LESSONS,
  INITIAL_ATTEMPTS,
  INITIAL_REGISTERED_ACCOUNTS,
  INITIAL_EVALUATIONS,
  INITIAL_ACADEMIC_MESSAGES,
  INITIAL_STUDY_PLAN
} from './data/mockData';

import { AuthModal, AuthModalMode } from './components/AuthModal';
import { TeacherDashboard } from './components/TeacherDashboard';
import { AdminPanel } from './components/AdminPanel';
import { StudyPlanModal, StudyPlanPanel } from './components/StudyPlanModal';

export default function App() {
  const {
    firebaseUser,
    authReady,
    cloudAccount,
    pendingVerificationEmail,
    adminSession,
    logoutAdminPortal,
    sendPasswordReset,
    signOutFirebase,
  } = useFirebase();

  // Active authenticated account (defaults strictly to Visitor; never trusting privileged roles from localStorage)
  const [currentUser, setCurrentUser] = useState<UserAccount>(initialVisitorProfile);

  const [cloudInvitations, setCloudInvitations] = useState<TeacherInvitation[] | undefined>(undefined);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<AuditLogEntry[] | undefined>(undefined);
  const isCloudSession = Boolean(firebaseUser && currentUser.id === firebaseUser.uid);

  // Modal for Login, Student Registration, Teacher Invite Activation, and Admin Portal
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [authInviteToken, setAuthInviteToken] = useState<string | undefined>(undefined);

  const openAuthModal = (mode: AuthModalMode = 'login', inviteToken?: string) => {
    setAuthModalMode(mode);
    if (inviteToken !== undefined) {
      setAuthInviteToken(inviteToken);
    }
    setAuthModalOpen(true);
  };

  // Study Plan State & Modal
  const [studyPlanOpen, setStudyPlanOpen] = useState<boolean>(false);
  const [studyPlan, setStudyPlan] = useState<StudyPlan>(() => {
    try {
      const saved = localStorage.getItem('em_user_study_plan');
      return saved ? JSON.parse(saved) : INITIAL_STUDY_PLAN;
    } catch {
      return INITIAL_STUDY_PLAN;
    }
  });

  const handleSaveStudyPlan = (updated: StudyPlan) => {
    setStudyPlan(updated);
    try {
      localStorage.setItem('em_user_study_plan', JSON.stringify(updated));
    } catch (e) {
      console.error(e);
    }
  };

  // Navigation tabs
  const [activeNav, setActiveNav] = useState<AppRoute>('dashboard');
  const [materialsSubTab, setMaterialsSubTab] = useState<'videos' | 'manuals'>('videos');

  // Dynamic Subjects managed by Admin
  const [subjectsList, setSubjectsList] = useState<SubjectDefinition[]>(() => {
    try {
      const saved = localStorage.getItem('em_subjects_definitions');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return INITIAL_SUBJECT_DEFINITIONS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('em_subjects_definitions', JSON.stringify(subjectsList));
    } catch (e) {
      console.error(e);
    }
  }, [subjectsList]);

  const activeSubjectNames = useMemo(() => {
    const names = subjectsList.filter(s => s.active).map(s => s.name);
    return names.length > 0 ? names : SUBJECTS;
  }, [subjectsList]);

  // Dynamic Exams List (allows teachers to add questions/exams dynamically)
  const [examsList, setExamsList] = useState<Exam[]>(() => {
    try {
      const saved = localStorage.getItem('em_custom_exams');
      if (saved) {
        const parsed: Exam[] = JSON.parse(saved);
        const parsedIds = new Set(parsed.map(e => e.id));
        const missing = EXAMS_LIST.filter(e => !parsedIds.has(e.id));
        return [...parsed, ...missing];
      }
      return EXAMS_LIST;
    } catch {
      return EXAMS_LIST;
    }
  });

  // Dynamic Study Manuals (allows teachers to publish study manuals)
  const [studyManualsList, setStudyManualsList] = useState<StudyManual[]>(() => {
    try {
      const saved = localStorage.getItem('em_custom_manuals');
      if (saved) {
        const parsed: StudyManual[] = JSON.parse(saved).filter(
          (m: StudyManual) => m.id !== 'man-mat-01' && m.title !== 'Guia Fundamental: Funções Reais, Logaritmos e Exponenciais'
        );
        const parsedIds = new Set(parsed.map(m => m.id));
        const missing = STUDY_MANUALS.filter(m => !parsedIds.has(m.id));
        return [...parsed, ...missing];
      }
      return STUDY_MANUALS;
    } catch {
      return STUDY_MANUALS;
    }
  });

  // Dynamic Video Lessons (allows teachers to publish and delete video lessons)
  const [videoLessonsList, setVideoLessonsList] = useState<VideoLesson[]>(() => {
    try {
      const saved = localStorage.getItem('em_custom_videos');
      if (saved) {
        const parsed: VideoLesson[] = JSON.parse(saved);
        const parsedIds = new Set(parsed.map(v => v.id));
        const missing = VIDEO_LESSONS.filter(v => !parsedIds.has(v.id));
        return [...parsed, ...missing];
      }
      return VIDEO_LESSONS;
    } catch {
      return VIDEO_LESSONS;
    }
  });

  // User target & Profile state (synced with student profile or fallback)
  const [userTarget, setUserTarget] = useState<UserTarget>(() => {
    try {
      const saved = localStorage.getItem('em_user_target');
      return saved ? JSON.parse(saved) : initialUserTarget;
    } catch {
      return initialUserTarget;
    }
  });

  // Sync student target when student profile changes (never persist privileged account state to localStorage)
  useEffect(() => {
    if (currentUser.role === 'student') {
      setUserTarget({
        name: currentUser.name,
        email: currentUser.email,
        targetUniversity: currentUser.targetUniversity,
        targetCourse: currentUser.targetCourse,
        targetYear: currentUser.targetYear,
        targetCutoffScore: currentUser.targetCutoffScore
      });
    }
  }, [currentUser]);

  // Save exams & manuals
  useEffect(() => {
    try {
      localStorage.setItem('em_custom_exams', JSON.stringify(examsList));
    } catch (e) {
      console.error(e);
    }
  }, [examsList]);

  useEffect(() => {
    try {
      localStorage.setItem('em_custom_manuals', JSON.stringify(studyManualsList));
    } catch (e) {
      console.error(e);
    }
  }, [studyManualsList]);

  useEffect(() => {
    try {
      localStorage.setItem('em_custom_videos', JSON.stringify(videoLessonsList));
    } catch (e) {
      console.error(e);
    }
  }, [videoLessonsList]);

  // Sync authenticated Firebase user profile into active app state and route by role
  useEffect(() => {
    if (!authReady) return;
    if (cloudAccount) {
      setCurrentUser(cloudAccount);
      setAllAccounts(prev => {
        const filtered = prev.filter(a => a.id !== cloudAccount.id && a.email !== cloudAccount.email);
        return [cloudAccount, ...filtered];
      });
      setActiveNav(prev => {
        if (cloudAccount.role === 'admin' && adminSession) return 'admin_panel';
        if (cloudAccount.role === 'teacher' && isTeacherActive(cloudAccount)) return 'teacher_panel';
        if (prev === 'admin_panel' || prev === 'teacher_panel') return 'dashboard';
        return prev;
      });
    } else if (!firebaseUser && !adminSession) {
      setCurrentUser(prev => (prev.role === 'visitor' ? prev : initialVisitorProfile));
    }
  }, [authReady, cloudAccount, firebaseUser, adminSession]);

  // Educational Content Firestore Real-Time Listeners (Exams, Manuals, VideoLessons)
  useEffect(() => {
    if (!authReady || !firebaseUser || !cloudAccount) return;
    const unsubPublic = subscribePublicContent({
      onExams: (cloudExams) => {
        const cloudIds = new Set(cloudExams.map(e => e.id));
        setExamsList([...cloudExams, ...EXAMS_LIST.filter(e => !cloudIds.has(e.id))]);
      },
      onManuals: (cloudManuals) => {
        const cloudIds = new Set(cloudManuals.map(m => m.id));
        setStudyManualsList([...cloudManuals, ...STUDY_MANUALS.filter(m => !cloudIds.has(m.id))]);
      },
      onVideos: (cloudVideos) => {
        const cloudIds = new Set(cloudVideos.map(v => v.id));
        setVideoLessonsList([...cloudVideos, ...VIDEO_LESSONS.filter(v => !cloudIds.has(v.id))]);
      },
    });
    return () => unsubPublic();
  }, [authReady, firebaseUser, cloudAccount]);

  // Private Authenticated Firestore Listeners (Gated by authReady & active Firebase session)
  useEffect(() => {
    if (!authReady || !firebaseUser || !cloudAccount) {
      setCloudInvitations(undefined);
      setCloudAuditLogs(undefined);
      return;
    }

    const uid = firebaseUser.uid;
    const role = cloudAccount.role === 'admin' ? 'admin' : cloudAccount.role === 'teacher' ? 'teacher' : 'student';

    const unsubs: (() => void)[] = [];

    // Attempts (isolated to student or full for admin)
    unsubs.push(
      subscribeStudentAttempts(uid, role === 'admin', (cloudAttempts) => {
        setAttempts(cloudAttempts);
      })
    );

    // Teacher evaluations (isolated by studentId/teacherId or full for admin)
    unsubs.push(
      subscribeEvaluations(uid, role, (cloudEvals) => {
        setEvaluations(cloudEvals);
      })
    );

    // Academic Q&A messages
    unsubs.push(
      subscribeAcademicMessages(uid, role, (cloudMsgs) => {
        setAcademicMessages(cloudMsgs);
      })
    );

    // Bookmarks for student
    if (role === 'student') {
      void getUserBookmarksFromCloud(uid).then((cloudBookmarks) => {
        if (cloudBookmarks) {
          setBookmarkedIds(cloudBookmarks);
        }
      });
    }

    // Non-PII student enrollments for active teachers
    if (role === 'teacher' && (cloudAccount as TeacherProfile).status === 'ACTIVE') {
      unsubs.push(
        subscribeStudentEnrollmentsForStaff((enrolledStudents) => {
          setAllAccounts(prev => {
            const nonStudents = prev.filter(a => a.role !== 'student');
            const studentIds = new Set(enrolledStudents.map(s => s.id));
            const fallbackStudents = INITIAL_REGISTERED_ACCOUNTS.filter(
              a => a.role === 'student' && !studentIds.has(a.id)
            );
            return [...nonStudents, ...enrolledStudents, ...fallbackStudents];
          });
        })
      );
    }

    // Admin management collections (teachers, invitations, audit logs, users)
    if (role === 'admin') {
      unsubs.push(
        subscribeAdminManagementData({
          onTeachers: (cloudTeachers) => {
            setAllAccounts(prev => {
              const nonTeachers = prev.filter(a => a.role !== 'teacher');
              const cloudIds = new Set(cloudTeachers.map(t => t.id));
              const seedTeachers = INITIAL_REGISTERED_ACCOUNTS.filter(
                a => a.role === 'teacher' && !cloudIds.has(a.id)
              );
              return [...nonTeachers, ...cloudTeachers, ...seedTeachers];
            });
          },
          onInvitations: (invites) => setCloudInvitations(invites),
          onAuditLogs: (logs) => setCloudAuditLogs(logs),
          onUsers: (cloudStudents) => {
            setAllAccounts(prev => {
              const nonStudents = prev.filter(a => a.role !== 'student');
              const cloudIds = new Set(cloudStudents.map(s => s.id));
              const seedStudents = INITIAL_REGISTERED_ACCOUNTS.filter(
                a => a.role === 'student' && !cloudIds.has(a.id)
              );
              return [...nonStudents, ...cloudStudents, ...seedStudents];
            });
          },
        })
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, cloudAccount]);

  // Check URL query parameters for invite_token (e.g. ?invite_token=MZ-PROF-XXXX)
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('invite_token') || params.get('token');
        if (token && token.trim()) {
          setAuthInviteToken(token.trim());
          setAuthModalMode('accept_invite');
          setAuthModalOpen(true);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  // Attempt History (persisted and isolated per student)
  const [attempts, setAttempts] = useState<ExamAttemptRecord[]>(() => {
    try {
      const saved = localStorage.getItem('em_attempts');
      return saved ? JSON.parse(saved) : INITIAL_ATTEMPTS;
    } catch {
      return INITIAL_ATTEMPTS;
    }
  });

  // Bookmarked questions IDs (isolated per user)
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`em_bookmarks_${currentUser.id}`);
      return saved ? JSON.parse(saved) : ['uem-mat-2024-q1', 'uem-mat-2024-q4'];
    } catch {
      return [];
    }
  });

  // Reload bookmarks when user switches
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`em_bookmarks_${currentUser.id}`);
      setBookmarkedIds(saved ? JSON.parse(saved) : []);
    } catch {
      setBookmarkedIds([]);
    }
  }, [currentUser.id]);

  // Save to localStorage on change
  useEffect(() => {
    try {
      localStorage.setItem('em_user_target', JSON.stringify(userTarget));
    } catch (e) {
      console.error(e);
    }
  }, [userTarget]);

  useEffect(() => {
    try {
      localStorage.setItem('em_attempts', JSON.stringify(attempts));
    } catch (e) {
      console.error(e);
    }
  }, [attempts]);

  useEffect(() => {
    try {
      localStorage.setItem(`em_bookmarks_${currentUser.id}`, JSON.stringify(bookmarkedIds));
    } catch (e) {
      console.error(e);
    }
  }, [bookmarkedIds, currentUser.id]);

  // List of all registered accounts (synced with localStorage)
  const [allAccounts, setAllAccounts] = useState<UserAccount[]>(() => {
    try {
      const saved = localStorage.getItem('em_all_registered_accounts');
      if (saved) {
        const parsed: UserAccount[] = JSON.parse(saved);
        const parsedIds = new Set(parsed.map(a => a.id));
        const missing = INITIAL_REGISTERED_ACCOUNTS.filter(a => !parsedIds.has(a.id));
        return [...parsed, ...missing];
      }
      return INITIAL_REGISTERED_ACCOUNTS;
    } catch {
      return INITIAL_REGISTERED_ACCOUNTS;
    }
  });

  const allRegisteredStudents = useMemo(() => {
    return allAccounts.filter(acc => acc.role === 'student') as StudentProfile[];
  }, [allAccounts]);

  const allRegisteredTeachers = useMemo(() => {
    return allAccounts.filter(acc => acc.role === 'teacher') as TeacherProfile[];
  }, [allAccounts]);

  // Teacher Evaluations (Official pedagogical feedback & grades)
  const [evaluations, setEvaluations] = useState<TeacherEvaluation[]>(() => {
    try {
      const saved = localStorage.getItem('em_teacher_evaluations');
      return saved ? JSON.parse(saved) : INITIAL_EVALUATIONS;
    } catch {
      return INITIAL_EVALUATIONS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('em_teacher_evaluations', JSON.stringify(evaluations));
    } catch (e) {
      console.error(e);
    }
  }, [evaluations]);

  const handleAddEvaluation = (ev: TeacherEvaluation) => {
    setEvaluations(prev => [ev, ...prev]);
    if (isCloudSession) {
      void saveEvaluationToCloud(ev);
    }
  };

  const handleDeleteEvaluation = (evalId: string) => {
    setEvaluations(prev => prev.filter(e => e.id !== evalId));
    if (isCloudSession) {
      void deleteEvaluationFromCloud(evalId);
    }
  };

  // Academic Contact Messages (Tira-dúvidas docente-aluno)
  const [academicMessages, setAcademicMessages] = useState<AcademicContactMessage[]>(() => {
    try {
      const saved = localStorage.getItem('em_academic_messages');
      return saved ? JSON.parse(saved) : INITIAL_ACADEMIC_MESSAGES;
    } catch {
      return INITIAL_ACADEMIC_MESSAGES;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('em_academic_messages', JSON.stringify(academicMessages));
    } catch (e) {
      console.error(e);
    }
  }, [academicMessages]);

  const handleSendMessage = (msg: AcademicContactMessage) => {
    setAcademicMessages(prev => [...prev, msg]);
    if (isCloudSession) {
      void sendAcademicMessageToCloud(msg);
    }
  };

  // Student-specific evaluations (only for the active student)
  const myStudentEvaluations = useMemo(() => {
    if (currentUser.role !== 'student') return [];
    return evaluations.filter(ev => ev.studentId === currentUser.id);
  }, [evaluations, currentUser.id, currentUser.role]);

  // Teachers of the current student's enrolled subjects
  const myEnrolledSubjects = useMemo(() => {
    if (currentUser.role !== 'student') return [];
    return (currentUser as StudentProfile).enrolledSubjects || ['Matemática'];
  }, [currentUser]);

  const mySubjectTeachers = useMemo(() => {
    if (currentUser.role !== 'student') return [];
    return allRegisteredTeachers.filter(tch =>
      tch.specialties.some(spec => myEnrolledSubjects.includes(spec))
    );
  }, [allRegisteredTeachers, myEnrolledSubjects, currentUser.role]);

  // Modal for student to ask question directly to their discipline's teacher
  const [studentQuestionModalTeacher, setStudentQuestionModalTeacher] = useState<{
    teacher: TeacherProfile;
    subject: string;
  } | null>(null);
  const [studentQuestionText, setStudentQuestionText] = useState<string>('');

  const handleSendStudentQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentQuestionModalTeacher || !studentQuestionText.trim()) return;

    const newMsg: AcademicContactMessage = {
      id: `msg-${Date.now()}`,
      subject: studentQuestionModalTeacher.subject,
      studentId: currentUser.id,
      studentName: currentUser.name,
      teacherId: studentQuestionModalTeacher.teacher.id,
      teacherName: studentQuestionModalTeacher.teacher.name,
      senderId: currentUser.id,
      senderRole: 'student',
      message: studentQuestionText.trim(),
      timestamp: 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
    };

    handleSendMessage(newMsg);
    setStudentQuestionText('');
    setStudentQuestionModalTeacher(null);
  };

  const handleToggleStudentSubject = (sub: string) => {
    if (currentUser.role !== 'student') return;
    const currentSubs = (currentUser as StudentProfile).enrolledSubjects || ['Matemática'];
    let updatedSubs: string[];
    if (currentSubs.includes(sub)) {
      if (currentSubs.length <= 1) return; // Mínimo de 1 disciplina
      updatedSubs = currentSubs.filter(s => s !== sub);
    } else {
      updatedSubs = [...currentSubs, sub];
    }

    const updatedUser: StudentProfile = {
      ...(currentUser as StudentProfile),
      enrolledSubjects: updatedSubs
    };

    setCurrentUser(updatedUser);
    setAllAccounts(prev => prev.map(acc => acc.id === updatedUser.id ? updatedUser : acc));
    if (isCloudSession) {
      void syncStudentProfileToCloud(updatedUser, bookmarkedIds);
    }
    try {
      localStorage.setItem('em_all_registered_accounts', JSON.stringify(
        allAccounts.map(acc => acc.id === updatedUser.id ? updatedUser : acc)
      ));
    } catch (e) {
      console.error(e);
    }
  };

  // Published exams only for students and visitors (drafts remain visible only to teachers & admins)
  const publicPublishedExams = useMemo(() => {
    return examsList.filter(exam => exam.isPublished !== false);
  }, [examsList]);

  // Filtered collections allowed for the active user
  const studentAllowedExams = useMemo(() => {
    if (currentUser.role === 'student') {
      return publicPublishedExams.filter(exam => myEnrolledSubjects.includes(exam.subject));
    }
    if (currentUser.role === 'visitor') {
      return publicPublishedExams;
    }
    return examsList;
  }, [examsList, publicPublishedExams, currentUser.role, myEnrolledSubjects]);

  const studentAllowedManuals = useMemo(() => {
    if (currentUser.role === 'student') {
      return studyManualsList.filter(manual => myEnrolledSubjects.includes(manual.subject));
    }
    return studyManualsList;
  }, [studyManualsList, currentUser.role, myEnrolledSubjects]);

  const studentAllowedVideos = useMemo(() => {
    if (currentUser.role === 'student') {
      return videoLessonsList.filter(v => myEnrolledSubjects.includes(v.subject));
    }
    return videoLessonsList;
  }, [videoLessonsList, currentUser.role, myEnrolledSubjects]);

  const availableSubjectOptions = useMemo(() => {
    if (currentUser.role === 'student') {
      return myEnrolledSubjects;
    }
    return activeSubjectNames;
  }, [currentUser.role, myEnrolledSubjects, activeSubjectNames]);

  // Selected Exam for active study or simulation
  const [selectedExamId, setSelectedExamId] = useState<string>('uem-mat-2024');
  const currentExam = useMemo(() => {
    const list = currentUser.role === 'student' || currentUser.role === 'visitor' ? studentAllowedExams : examsList;
    return list.find(e => e.id === selectedExamId) || list[0] || examsList[0];
  }, [currentUser.role, selectedExamId, studentAllowedExams, examsList]);

  // Exams Filter State
  const [selectedUniversityFilter, setSelectedUniversityFilter] = useState<string>('TODAS');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>('TODAS');
  const [selectedYearFilter, setSelectedYearFilter] = useState<string>('TODAS');
  const [selectedExamTypeFilter, setSelectedExamTypeFilter] = useState<'TODOS' | 'INTERACTIVO' | 'ANEXO'>('TODOS');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Interactive Study Mode State
  const [studyQuestionIndex, setStudyQuestionIndex] = useState<number>(0);
  const [studySelectedOption, setStudySelectedOption] = useState<'A' | 'B' | 'C' | 'D' | null>(null);
  const [studySubmitted, setStudySubmitted] = useState<boolean>(false);
  const [studyShowScratchpad, setStudyShowScratchpad] = useState<boolean>(false);
  const [scratchpadNote, setScratchpadNote] = useState<string>('');

  // Timed Simulation State
  const [timedSecondsLeft, setTimedSecondsLeft] = useState<number>(currentExam.durationMinutes * 60);
  const [timedIsRunning, setTimedIsRunning] = useState<boolean>(false);
  const [timedCurrentIdx, setTimedCurrentIdx] = useState<number>(0);
  const [timedAnswers, setTimedAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [timedFlagged, setTimedFlagged] = useState<Record<string, boolean>>({});
  const [timedResult, setTimedResult] = useState<ExamAttemptRecord | null>(null);
  const [showSubmitConfirmModal, setShowSubmitConfirmModal] = useState<boolean>(false);

  // Manual Reader State
  const [selectedManualId, setSelectedManualId] = useState<string>(() => STUDY_MANUALS[0]?.id || 'man-fis-01');
  const currentManual = useMemo(() => {
    const list = currentUser.role === 'student' ? studentAllowedManuals : studyManualsList;
    return list.find(m => m.id === selectedManualId) || list[0] || studyManualsList[0];
  }, [currentUser.role, selectedManualId, studentAllowedManuals, studyManualsList]);
  const [manualChapterIdx, setManualChapterIdx] = useState<number>(0);

  // Confirmation modal for deletions across pages
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{
    type: 'exam' | 'manual' | 'video';
    id: string;
    title: string;
  } | null>(null);

  // In-app toast notification & clear history confirmation modal
  const [appToast, setAppToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState<boolean>(false);

  const showAppToast = (text: string, type: 'success' | 'error' = 'success') => {
    setAppToast({ text, type });
    window.setTimeout(() => {
      setAppToast(prev => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleLogout = async () => {
    await logoutAdminPortal();
    await signOutFirebase();
    setCurrentUser(initialVisitorProfile);
    setActiveNav('dashboard');
    try {
      localStorage.removeItem('em_user_account');
    } catch {
      // ignore
    }
    showAppToast('Sessão terminada com segurança.', 'success');
  };

  // Handlers for Teacher & Admin content management (Exams, Manuals, Videos, Questions)
  const handleAddExam = (exam: Exam) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'publish_exams', Boolean(adminSession))) {
      showAppToast('Sem permissão para publicar novos exames.', 'error');
      return;
    }
    setExamsList(prev => [exam, ...prev]);
    setSelectedExamId(exam.id);
    if (isCloudSession && firebaseUser) {
      void saveExamToCloud(exam, firebaseUser.uid);
    }
  };

  const handleUpdateExam = (updatedExam: Exam) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'publish_exams', Boolean(adminSession))) {
      showAppToast('Sem permissão para atualizar exames.', 'error');
      return;
    }
    setExamsList(prev => prev.map(ex => (ex.id === updatedExam.id ? updatedExam : ex)));
    if (isCloudSession && firebaseUser) {
      void saveExamToCloud(updatedExam, firebaseUser.uid);
    }
  };

  const handleDeleteExam = (examId: string) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'publish_exams', Boolean(adminSession))) {
      showAppToast('Sem permissão para eliminar exames.', 'error');
      return;
    }
    const target = examsList.find(ex => ex.id === examId);
    if (target && target.authorId && currentUser.role === 'teacher' && target.authorId !== currentUser.id) {
      showAppToast('Acesso restrito: Você só pode eliminar exames criados pelo seu próprio perfil docente.', 'error');
      return;
    }
    setExamsList(prev => {
      const updated = prev.filter(ex => ex.id !== examId);
      if (selectedExamId === examId && updated.length > 0) {
        setSelectedExamId(updated[0].id);
      }
      return updated;
    });
    if (isCloudSession) {
      void deleteExamFromCloud(examId);
    }
  };

  const handleAddQuestionToExam = (examId: string, question: Question) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'manage_questions', Boolean(adminSession))) {
      showAppToast('Sem permissão para adicionar questões.', 'error');
      return;
    }
    setExamsList(prev => prev.map(ex => {
      if (ex.id === examId) {
        const updatedExam: Exam = {
          ...ex,
          totalQuestions: ex.questions.length + 1,
          questions: [question, ...ex.questions]
        };
        if (isCloudSession && firebaseUser) {
          void saveExamToCloud(updatedExam, firebaseUser.uid);
        }
        return updatedExam;
      }
      return ex;
    }));
  };

  const handleAddStudyManual = (manual: StudyManual) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'publish_manuals', Boolean(adminSession))) {
      showAppToast('Sem permissão para publicar manuais.', 'error');
      return;
    }
    setStudyManualsList(prev => [manual, ...prev]);
    setSelectedManualId(manual.id);
    setManualChapterIdx(0);
    if (isCloudSession && firebaseUser) {
      void saveManualToCloud(manual, firebaseUser.uid);
    }
  };

  const handleDeleteStudyManual = (manualId: string) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'publish_manuals', Boolean(adminSession))) {
      showAppToast('Sem permissão para eliminar manuais.', 'error');
      return;
    }
    const target = studyManualsList.find(m => m.id === manualId);
    if (target && target.authorId && currentUser.role === 'teacher' && target.authorId !== currentUser.id) {
      showAppToast('Acesso restrito: Você só pode eliminar manuais criados pelo seu próprio perfil docente.', 'error');
      return;
    }
    setStudyManualsList(prev => {
      const updated = prev.filter(m => m.id !== manualId);
      if (selectedManualId === manualId && updated.length > 0) {
        setSelectedManualId(updated[0].id);
        setManualChapterIdx(0);
      }
      return updated;
    });
    if (isCloudSession) {
      void deleteManualFromCloud(manualId);
    }
  };

  const handleAddVideoLesson = (video: VideoLesson) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'publish_videos', Boolean(adminSession))) {
      showAppToast('Sem permissão para publicar vídeo aulas.', 'error');
      return;
    }
    setVideoLessonsList(prev => [video, ...prev]);
    setSelectedVideoId(video.id);
    if (isCloudSession && firebaseUser) {
      void saveVideoToCloud(video, firebaseUser.uid);
    }
  };

  const handleDeleteVideoLesson = (videoId: string) => {
    if (currentUser.role !== 'admin' && !hasPermission(currentUser, 'publish_videos', Boolean(adminSession))) {
      showAppToast('Sem permissão para eliminar vídeo aulas.', 'error');
      return;
    }
    const target = videoLessonsList.find(v => v.id === videoId);
    if (target && target.authorId && currentUser.role === 'teacher' && target.authorId !== currentUser.id) {
      showAppToast('Acesso restrito: Você só pode eliminar vídeo aulas criadas pelo seu próprio perfil docente.', 'error');
      return;
    }
    setVideoLessonsList(prev => {
      const updated = prev.filter(v => v.id !== videoId);
      if (selectedVideoId === videoId && updated.length > 0) {
        setSelectedVideoId(updated[0].id);
      }
      return updated;
    });
    if (isCloudSession) {
      void deleteVideoFromCloud(videoId);
    }
  };

  // Video Lesson State
  const [selectedVideoId, setSelectedVideoId] = useState<string>('video-mat-01');
  const currentVideo = useMemo(() => {
    const list = currentUser.role === 'student' ? studentAllowedVideos : videoLessonsList;
    return list.find(v => v.id === selectedVideoId) || list[0] || videoLessonsList[0];
  }, [currentUser.role, selectedVideoId, studentAllowedVideos, videoLessonsList]);
  const [videoIsPlaying, setVideoIsPlaying] = useState<boolean>(false);
  const [videoPlaybackRate, setVideoPlaybackRate] = useState<number>(1);

  // Synchronize active selections if student's enrolled subjects change
  useEffect(() => {
    if (currentUser.role === 'student') {
      if (selectedSubjectFilter !== 'TODAS' && !myEnrolledSubjects.includes(selectedSubjectFilter)) {
        setSelectedSubjectFilter('TODAS');
      }
      if (studentAllowedExams.length > 0 && !studentAllowedExams.some(e => e.id === selectedExamId)) {
        setSelectedExamId(studentAllowedExams[0].id);
      }
      if (studentAllowedManuals.length > 0 && !studentAllowedManuals.some(m => m.id === selectedManualId)) {
        setSelectedManualId(studentAllowedManuals[0].id);
        setManualChapterIdx(0);
      }
      if (studentAllowedVideos.length > 0 && !studentAllowedVideos.some(v => v.id === selectedVideoId)) {
        setSelectedVideoId(studentAllowedVideos[0].id);
      }
    }
  }, [currentUser.role, myEnrolledSubjects, studentAllowedExams, studentAllowedManuals, studentAllowedVideos, selectedSubjectFilter, selectedExamId, selectedManualId, selectedVideoId]);

  // Timer countdown hook for timed exam
  useEffect(() => {
    if (activeNav !== 'timed_quiz' || !timedIsRunning || timedSecondsLeft <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setTimedSecondsLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [activeNav, timedIsRunning]);

  // Auto-submit when countdown reaches zero
  useEffect(() => {
    if (activeNav === 'timed_quiz' && timedIsRunning && timedSecondsLeft === 0) {
      finishTimedExam();
    }
  }, [activeNav, timedIsRunning, timedSecondsLeft]);

  // Formatter for time display (MM:SS or HH:MM:SS)
  const formatTime = (totalSecs: number) => {
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    if (hours > 0) {
      return `${hours}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Bookmark toggle
  const toggleBookmark = (qId: string) => {
    const nextBookmarks = bookmarkedIds.includes(qId)
      ? bookmarkedIds.filter(id => id !== qId)
      : [...bookmarkedIds, qId];
    setBookmarkedIds(nextBookmarks);
    if (isCloudSession && firebaseUser) {
      void syncBookmarksToCloud(firebaseUser.uid, nextBookmarks);
    }
  };

  // Launch Study Mode (protected: requires active authenticated account)
  const startStudyExam = (exam: Exam) => {
    if (currentUser.role === 'visitor') {
      showAppToast('Entre ou crie a sua conta de aluno para realizar treinos com gabarito.', 'error');
      openAuthModal('login');
      return;
    }
    if (isStudentSuspended(currentUser)) {
      showAppToast('A sua conta encontra-se suspensa. Contacte a administração.', 'error');
      return;
    }
    if (currentUser.role === 'student' && !myEnrolledSubjects.includes(exam.subject)) {
      showAppToast('Esta prova pertence a uma disciplina fora da sua inscrição atual.', 'error');
      return;
    }
    setSelectedExamId(exam.id);
    setStudyQuestionIndex(0);
    setStudySelectedOption(null);
    setStudySubmitted(false);
    setActiveNav('study_quiz');
  };

  // Launch Timed Exam (protected: requires active authenticated account)
  const startTimedExam = (exam: Exam) => {
    if (currentUser.role === 'visitor') {
      showAppToast('Entre ou crie a sua conta de aluno para iniciar simulados cronometrados.', 'error');
      openAuthModal('login');
      return;
    }
    if (isStudentSuspended(currentUser)) {
      showAppToast('A sua conta encontra-se suspensa. Contacte a administração.', 'error');
      return;
    }
    if (currentUser.role === 'student' && !myEnrolledSubjects.includes(exam.subject)) {
      showAppToast('Esta prova pertence a uma disciplina fora da sua inscrição atual.', 'error');
      return;
    }
    setSelectedExamId(exam.id);
    setTimedSecondsLeft(exam.durationMinutes * 60);
    setTimedAnswers({});
    setTimedFlagged({});
    setTimedCurrentIdx(0);
    setTimedResult(null);
    setTimedIsRunning(true);
    setActiveNav('timed_quiz');
  };

  // Finish and compute exam score
  const finishTimedExam = () => {
    setTimedIsRunning(false);
    setShowSubmitConfirmModal(false);

    let correct = 0;
    let wrong = 0;
    let unanswered = 0;

    currentExam.questions.forEach(q => {
      const ans = timedAnswers[q.id];
      if (!ans) {
        unanswered++;
      } else if (ans === q.correctOption) {
        correct++;
      } else {
        wrong++;
      }
    });

    const total = currentExam.questions.length;
    const percentage = total > 0 ? (correct / total) * 100 : 0;
    // Mozambican academic grading scale: 0 to 20 valores
    const scoreValores = Number(((correct / total) * 20).toFixed(1));
    const timeSpent = currentExam.durationMinutes * 60 - timedSecondsLeft;

    const newAttempt: ExamAttemptRecord = {
      id: `attempt-${Date.now()}`,
      studentId: currentUser.id,
      studentName: currentUser.name,
      studentEmail: currentUser.email,
      examId: currentExam.id,
      examTitle: currentExam.title,
      university: currentExam.university,
      subject: currentExam.subject,
      date: new Date().toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' }),
      score: scoreValores,
      percentage: Number(percentage.toFixed(1)),
      correctCount: correct,
      wrongCount: wrong,
      unansweredCount: unanswered,
      totalQuestions: total,
      timeSpentSeconds: timeSpent,
      answers: timedAnswers
    };

    setTimedResult(newAttempt);
    setAttempts(prev => [newAttempt, ...prev]);
    if (isCloudSession && firebaseUser) {
      void saveAttemptToCloud(newAttempt, firebaseUser.uid);
    }
  };

  // Student-specific isolated attempts (students cannot see each other's grades or performance, strictly for enrolled subjects)
  const studentAttempts = useMemo(() => {
    if (currentUser.role !== 'student') return [];
    return attempts.filter(att => att.studentId === currentUser.id && myEnrolledSubjects.includes(att.subject));
  }, [attempts, currentUser.id, currentUser.role, myEnrolledSubjects]);

  // Computed summary metrics (strictly using active student's records)
  const totalCompletedAttempts = studentAttempts.length;
  const averageScore = totalCompletedAttempts > 0
    ? (studentAttempts.reduce((acc, curr) => acc + curr.score, 0) / totalCompletedAttempts).toFixed(1)
    : '0.0';
  const averagePercentage = totalCompletedAttempts > 0
    ? (studentAttempts.reduce((acc, curr) => acc + curr.percentage, 0) / totalCompletedAttempts).toFixed(0)
    : '0';

  // Available years & filtered exams catalogue (students & visitors only see published exams; students filtered to enrolled subjects)
  const availableYears = useMemo(() => {
    const baseList =
      currentUser.role === 'student' || currentUser.role === 'visitor'
        ? studentAllowedExams
        : examsList;
    return Array.from(new Set(baseList.map(e => String(e.year)))).sort((a, b) => Number(b) - Number(a));
  }, [currentUser.role, studentAllowedExams, examsList]);

  const filteredExams = useMemo(() => {
    const baseList =
      currentUser.role === 'student' || currentUser.role === 'visitor'
        ? studentAllowedExams
        : examsList;
    return baseList.filter(exam => {
      const matchUni = selectedUniversityFilter === 'TODAS' || exam.universityCode === selectedUniversityFilter;
      const matchSub = selectedSubjectFilter === 'TODAS' || exam.subject.toLowerCase() === selectedSubjectFilter.toLowerCase();
      const matchYear = selectedYearFilter === 'TODAS' || String(exam.year) === selectedYearFilter;
      const matchType =
        selectedExamTypeFilter === 'TODOS' ||
        (selectedExamTypeFilter === 'INTERACTIVO' && exam.questions.length > 0) ||
        (selectedExamTypeFilter === 'ANEXO' && exam.questions.length === 0);
      const matchSearch = searchQuery.trim() === '' ||
        exam.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exam.university.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exam.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(exam.year).includes(searchQuery.trim());
      return matchUni && matchSub && matchYear && matchType && matchSearch;
    });
  }, [currentUser.role, studentAllowedExams, examsList, selectedUniversityFilter, selectedSubjectFilter, selectedYearFilter, selectedExamTypeFilter, searchQuery]);

  const isFocusedQuiz = activeNav === 'study_quiz' || activeNav === 'timed_quiz';

  const primaryNavItems = useMemo(() => [
    ...(currentUser.role === 'admin' && adminSession
      ? [{ id: 'admin_panel', label: 'Painel de Gestão', icon: ShieldCheck }]
      : [{ id: 'dashboard', label: 'Início', icon: Compass }]),
    { id: 'exams', label: 'Provas Oficiais', icon: BookOpen },
    { id: 'materials', label: 'Aulas & Manuais', icon: Film },
    ...(currentUser.role === 'student' || (currentUser.role === 'teacher' && isTeacherActive(currentUser))
      ? [{ id: 'analytics', label: 'Desempenho', icon: BarChart3 }]
      : []),
    ...(currentUser.role === 'teacher' && isTeacherActive(currentUser)
      ? [{ id: 'teacher_panel', label: 'Painel Docente', icon: Award }]
      : []),
  ], [currentUser, adminSession]);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-stone-50 font-sans text-stone-900 selection:bg-emerald-100 selection:text-emerald-950">

      {/* ============================================================ */}
      {/* 1. BARRA DE NAVEGAÇÃO SUPERIOR HORIZONTAL (ESTILO ORIGINAL) */}
      {/* ============================================================ */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200 shadow-2xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Left: Brand Identity */}
          <button
            type="button"
            onClick={() => setActiveNav(currentUser.role === 'admin' && adminSession ? 'admin_panel' : 'dashboard')}
            className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-850 text-amber-300 font-serif font-bold text-sm flex items-center justify-center shadow-xs shrink-0">
              EM
            </div>
            <div className="min-w-0">
              <div className="font-serif font-bold text-base sm:text-lg text-stone-900 tracking-tight leading-none">
                Exame Master
              </div>
              <div className="text-[10px] text-stone-500 mt-0.5 hidden sm:block">
                Moçambique · Preparação Académica
              </div>
            </div>
          </button>

          {/* Center: Desktop Pill Navigation */}
          {!isFocusedQuiz ? (
            <nav aria-label="Navegação Principal" className="hidden md:flex items-center gap-1">
              {primaryNavItems.map(item => {
                const Icon = item.icon;
                const isActive = activeNav === item.id || (item.id === 'materials' && (activeNav === 'manuals' || activeNav === 'videos'));
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id as AppRoute)}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-emerald-850 text-white shadow-xs'
                        : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          ) : (
            <div className="hidden md:flex items-center gap-2 text-xs font-semibold text-stone-600">
              <span className="px-3 py-1 rounded-full bg-stone-100 border border-stone-200 text-stone-700">
                {activeNav === 'timed_quiz' ? 'Simulado Cronometrado em Curso' : 'Modo de Treino com Gabarito'}
              </span>
            </div>
          )}

          {/* Right: Study Plan + Auth / User Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {isFocusedQuiz && (
              <button
                type="button"
                onClick={() => setActiveNav('exams')}
                className="px-3 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Sair para Provas</span>
              </button>
            )}

            {!isFocusedQuiz && currentUser.role === 'student' && !isStudentSuspended(currentUser) && (
              <button
                type="button"
                onClick={() => setStudyPlanOpen(true)}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-emerald-50 hover:border-emerald-200 text-stone-800 text-xs font-semibold transition cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                <span>Plano de Estudos</span>
              </button>
            )}

            {currentUser.role === 'visitor' ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="px-3 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 transition cursor-pointer"
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('register')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-850 hover:bg-emerald-900 text-white text-xs font-semibold shadow-xs transition cursor-pointer"
                >
                  Criar Conta
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('admin')}
                  className="p-2 rounded-xl text-stone-400 hover:text-rose-800 hover:bg-rose-50 transition cursor-pointer"
                  title="Acesso Administrativo"
                >
                  <Lock className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (currentUser.role === 'admin' && adminSession) {
                      setActiveNav('admin_panel');
                    } else if (currentUser.role === 'teacher') {
                      setActiveNav('teacher_panel');
                    } else {
                      setActiveNav('profile');
                    }
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-800 transition cursor-pointer"
                >
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0 ${
                    currentUser.role === 'admin' ? 'bg-rose-950 text-amber-300' : 'bg-emerald-850 text-amber-300'
                  }`}>
                    {currentUser.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="truncate max-w-[96px] hidden sm:inline">{currentUser.name.split(' ')[0]}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-xl border border-stone-200 text-stone-500 hover:text-rose-700 hover:bg-rose-50 hover:border-rose-200 transition cursor-pointer"
                  title="Terminar Sessão"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ============================================================ */}
      {/* 2. MAIN APPLICATION CONTENT AREA */}
      {/* ============================================================ */}
      <main className={`flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 ${isFocusedQuiz ? 'pb-10' : 'pb-24 md:py-8'} overflow-x-hidden`}>

        {/* Pending Email Verification Notice */}
        {pendingVerificationEmail && currentUser.role === 'visitor' && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 shadow-2xs">
            <div className="text-xs space-y-0.5">
              <div className="font-semibold">Confirmação de e-mail pendente ({pendingVerificationEmail})</div>
              <p className="text-amber-900">Abra a ligação enviada para o seu e-mail e conclua a verificação para activar a sua conta de estudante.</p>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="min-h-[38px] px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold transition shrink-0 cursor-pointer"
            >
              Verificar E-mail
            </button>
          </div>
        )}

        {/* Suspended Student Banner */}
        {isStudentSuspended(currentUser) && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-rose-950 flex items-start gap-3 mb-5 shadow-2xs">
            <Ban className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-semibold text-sm">Conta temporariamente suspensa</div>
              <p className="text-rose-900">
                {(currentUser as StudentProfile).suspensionReason || 'A sua conta encontra-se suspensa pela administração. Os simulados e o painel de desempenho estão temporariamente bloqueados.'}
              </p>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* BANNER DE BOAS-VINDAS: MODO VISITANTE */}
        {/* ------------------------------------------------------------ */}
        {currentUser.role === 'visitor' && (
          <div className="bg-emerald-850 border border-emerald-900 rounded-2xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 shadow-md">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 uppercase tracking-wider">
                <span>Portal Académico · Acesso Público</span>
              </div>
              <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed max-w-2xl">
                Consulte provas oficiais e materiais teóricos das universidades moçambicanas. Crie a sua conta de estudante para realizar simulados cronometrados e guardar o seu progresso real.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="min-h-[40px] px-4 py-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Entrar</span>
              </button>
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="min-h-[40px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold text-xs rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <span>Criar Conta</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW A: DASHBOARD PRINCIPAL (INÍCIO — CARD BOAS-VINDAS EM CENTRALIZADO) */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'dashboard' && (
          <div className="space-y-6 animate-fade-in">

            {/* Original Emerald Welcome Card with centered EM (no UEM) & no removed stats/Tutor IA */}
            <div className="bg-emerald-850 text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-emerald-900">
              <div className="flex flex-col items-center text-center space-y-4 max-w-2xl mx-auto">
                <div className="w-14 h-14 rounded-2xl bg-emerald-900/90 border border-emerald-700/60 flex items-center justify-center font-serif font-bold text-2xl text-amber-300 shadow-sm">
                  EM
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-amber-300">
                    {currentUser.role === 'teacher'
                      ? `Corpo Docente · ${(currentUser as TeacherProfile).institution}`
                      : currentUser.role === 'admin'
                      ? 'Administração Central · Exame Master'
                      : `Candidatura Universitária · Admissão ${userTarget.targetYear}`}
                  </div>
                  <h1 className="font-serif font-bold text-2xl sm:text-3xl text-white tracking-tight">
                    Bem-vindo, {currentUser.name.split(' ')[0]}
                  </h1>
                  <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
                    {currentUser.role === 'teacher'
                      ? 'Gira os seus exames oficiais, manuais teóricos e acompanhe os estudantes inscritos.'
                      : currentUser.role === 'admin'
                      ? 'Supervisiona utilizadores, disciplinas, provas oficiais e auditoria do sistema.'
                      : 'Prepare-se com provas oficiais anteriores, manuais teóricos e simulados cronometrados.'}
                  </p>
                </div>

                {(currentUser.role === 'teacher' || currentUser.role === 'admin') && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setActiveNav(currentUser.role === 'admin' ? 'admin_panel' : 'teacher_panel')}
                      className="min-h-[40px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold rounded-xl text-xs flex items-center gap-2 transition shadow-xs cursor-pointer"
                    >
                      {currentUser.role === 'admin' ? <ShieldCheck className="w-4 h-4" /> : <Award className="w-4 h-4" />}
                      <span>{currentUser.role === 'admin' ? 'Abrir Painel Administrativo' : 'Abrir Painel Docente'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveNav('exams')}
                      className="min-h-[40px] px-4 py-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 font-semibold rounded-xl text-xs transition cursor-pointer"
                    >
                      Ver Banco de Provas
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Student's Enrolled Subjects & Teacher Evaluations / Contact */}
            {currentUser.role === 'student' && (
              <div className="bg-white rounded-2xl border border-stone-200 shadow-xs p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-4">
                  <div>
                    <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">
                      Corpo Docente & Acompanhamento
                    </div>
                    <h2 className="font-serif font-bold text-lg text-stone-900">
                      Minhas Disciplinas & Professores Responsáveis
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveNav('profile')}
                    className="min-h-[38px] px-3.5 py-1.5 bg-stone-50 hover:bg-stone-100 text-stone-800 rounded-xl text-xs font-semibold transition border border-stone-300 shrink-0 cursor-pointer"
                  >
                    Gerir Disciplinas ({myEnrolledSubjects.length})
                  </button>
                </div>

                {/* Teachers of student's subjects */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {mySubjectTeachers.length === 0 ? (
                    <div className="col-span-full p-6 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-dashed border-stone-300">
                      Nenhum docente atribuído às suas disciplinas inscritas neste momento.
                    </div>
                  ) : (
                    mySubjectTeachers.map(tch => {
                      const matchingDisciplines = tch.specialties.filter(s => myEnrolledSubjects.includes(s));
                      const teacherEvals = myStudentEvaluations.filter(e => e.teacherId === tch.id);
                      const latestEval = teacherEvals[0];

                      return (
                        <div key={tch.id} className="p-4 rounded-2xl border border-stone-200 bg-stone-50/70 space-y-3 flex flex-col justify-between">
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-xl bg-emerald-850 text-amber-300 font-serif font-bold flex items-center justify-center text-xs shrink-0">
                                  {tch.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0">
                                  <h4 className="font-semibold text-xs text-stone-900 truncate">{tch.name}</h4>
                                  <span className="text-[11px] text-stone-500 block truncate">{tch.institution}</span>
                                </div>
                              </div>
                            </div>
                            <div className="text-[11px] font-medium text-stone-700">
                              Disciplina: <span className="font-semibold text-stone-900">{matchingDisciplines.join(', ')}</span>
                            </div>

                            {latestEval ? (
                              <div className="p-2.5 bg-white rounded-xl border border-stone-200 space-y-1 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-mono font-bold text-stone-900">{latestEval.scoreValores}/20</span>
                                  <span className="text-[11px] text-emerald-700 font-semibold">{latestEval.qualitativeAssessment}</span>
                                </div>
                                <p className="text-stone-600 line-clamp-2 text-[11px]">"{latestEval.feedbackComment}"</p>
                              </div>
                            ) : (
                              <div className="p-2.5 bg-white rounded-xl border border-stone-200 text-[11px] text-stone-500">
                                Sem parecer docente registado até ao momento.
                              </div>
                            )}
                          </div>

                          <div className="pt-2.5 border-t border-stone-200/80 flex items-center justify-between">
                            <span className="text-[11px] text-stone-500">Dúvidas da disciplina</span>
                            <button
                              type="button"
                              onClick={() => setStudentQuestionModalTeacher({
                                teacher: tch,
                                subject: matchingDisciplines[0]
                              })}
                              className="min-h-[36px] px-3 py-1.5 bg-emerald-850 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>Contactar Docente</span>
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Evaluations detail list if any */}
                {myStudentEvaluations.length > 0 && (
                  <div className="pt-2 space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-emerald-700" />
                      <span>Pareceres e Avaliações Recebidas ({myStudentEvaluations.length})</span>
                    </h4>

                    <div className="divide-y divide-stone-200 border border-stone-200 rounded-2xl overflow-hidden bg-white">
                      {myStudentEvaluations.map(ev => (
                        <div key={ev.id} className="p-4 space-y-1.5 text-xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-semibold text-stone-900">{ev.teacherName}</span>
                              <span className="text-stone-400">·</span>
                              <span className="text-stone-600">{ev.teacherInstitution}</span>
                              <span className="text-stone-400">·</span>
                              <span className="font-semibold text-emerald-800">{ev.subject}</span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-mono font-bold text-stone-900 text-sm">{ev.scoreValores} / 20</span>
                              <span className="text-[11px] text-stone-500">{ev.date}</span>
                            </div>
                          </div>
                          <p className="text-stone-700 leading-relaxed">{ev.feedbackComment}</p>
                          {ev.suggestedAction && (
                            <div className="text-[11px] text-stone-700">
                              <strong className="text-stone-900">Orientação:</strong> {ev.suggestedAction}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW B: CATÁLOGO DE PROVAS E EXAMES OFICIAIS */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'exams' && (
          <div className="space-y-6 animate-fade-in">

            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Repositório Oficial</div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">Banco de Exames de Admissão</h1>
                <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
                  Provas anteriores com gabarito comentado, resolução passo a passo e simulados cronometrados.
                </p>
              </div>
              <div className="text-xs font-mono text-stone-600 shrink-0">
                {filteredExams.length} {filteredExams.length === 1 ? 'prova encontrada' : 'provas encontradas'}
              </div>
            </div>

            {/* Teacher Fast Action Banner */}
            {currentUser.role === 'teacher' && (
              <div className="bg-emerald-850 text-white p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center gap-3">
                  <Award className="w-5 h-5 text-amber-300 shrink-0" />
                  <div>
                    <strong className="text-xs sm:text-sm font-semibold">Publicação Docente</strong>
                    <p className="text-[11px] text-emerald-100">Adicione novos exames oficiais ou edite as suas provas existentes.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNav('teacher_panel')}
                  className="min-h-[38px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 font-bold text-xs rounded-xl transition shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Introduzir Novo Exame</span>
                </button>
              </div>
            )}

            {/* Search & Filters Toolbar (Institution, Subject, Year, Exam Type) */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Pesquisar por título, disciplina, instituição ou ano..."
                  className="w-full min-h-[42px] pl-10 pr-3 py-2 text-xs sm:text-sm border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-700 bg-stone-50 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 block">Instituição</label>
                  <select
                    value={selectedUniversityFilter}
                    onChange={(e) => setSelectedUniversityFilter(e.target.value)}
                    className="w-full min-h-[40px] text-xs border border-stone-300 rounded-xl px-3 py-2 bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700"
                  >
                    <option value="TODAS">Todas as Universidades</option>
                    {UNIVERSITIES.map(u => (
                      <option key={u.code} value={u.code}>{u.code} — {u.name}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 block">Disciplina</label>
                  <select
                    value={selectedSubjectFilter}
                    onChange={(e) => setSelectedSubjectFilter(e.target.value)}
                    className="w-full min-h-[40px] text-xs border border-stone-300 rounded-xl px-3 py-2 bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700"
                  >
                    <option value="TODAS">
                      {currentUser.role === 'student' ? 'Minhas Disciplinas' : 'Todas as Disciplinas'}
                    </option>
                    {availableSubjectOptions.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 block">Ano</label>
                  <select
                    value={selectedYearFilter}
                    onChange={(e) => setSelectedYearFilter(e.target.value)}
                    className="w-full min-h-[40px] text-xs border border-stone-300 rounded-xl px-3 py-2 bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700"
                  >
                    <option value="TODAS">Todos os Anos</option>
                    {availableYears.map(yr => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-stone-600 block">Tipo de Exame</label>
                  <select
                    value={selectedExamTypeFilter}
                    onChange={(e) => setSelectedExamTypeFilter(e.target.value as 'TODOS' | 'INTERACTIVO' | 'ANEXO')}
                    className="w-full min-h-[40px] text-xs border border-stone-300 rounded-xl px-3 py-2 bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700"
                  >
                    <option value="TODOS">Todos os Formatos</option>
                    <option value="INTERACTIVO">Simulado Interactivo</option>
                    <option value="ANEXO">Documento Anexo (PDF/Arquivo)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Empty State when no exams match */}
            {filteredExams.length === 0 ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-3 shadow-xs">
                <BookOpen className="w-8 h-8 text-stone-400 mx-auto" />
                <div className="space-y-1">
                  <h3 className="font-serif text-base font-bold text-stone-900">Nenhum exame encontrado com estes filtros</h3>
                  <p className="text-xs text-stone-500">Ajuste a pesquisa ou limpe os filtros activos para ver as provas disponíveis.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedUniversityFilter('TODAS');
                    setSelectedSubjectFilter('TODAS');
                    setSelectedYearFilter('TODAS');
                    setSelectedExamTypeFilter('TODOS');
                  }}
                  className="min-h-[38px] px-4 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 rounded-xl text-xs font-semibold transition cursor-pointer"
                >
                  Limpar Filtros
                </button>
              </div>
            ) : (
              /* Exams Cards Grid */
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredExams.map(exam => (
                  <div
                    key={exam.id}
                    className="bg-white p-5 rounded-2xl border border-stone-200 hover:border-emerald-300 shadow-xs transition flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs text-stone-500">
                        <span className="font-semibold text-emerald-900">{exam.university} ({exam.universityCode})</span>
                        <span className="font-mono font-semibold text-stone-600">{exam.year}</span>
                      </div>

                      <h3 className="font-serif font-bold text-base sm:text-lg text-stone-900 leading-snug">{exam.title}</h3>
                      <p className="text-xs text-stone-600 line-clamp-2 leading-relaxed">{exam.description}</p>

                      <div className="pt-1 text-xs text-stone-600 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-medium text-stone-900">{exam.subject}</span>
                        <span className="text-stone-300">·</span>
                        <span className="font-mono tabular-nums">{exam.durationMinutes} min</span>
                        <span className="text-stone-300">·</span>
                        <span>{exam.questions.length > 0 ? `${exam.questions.length} questões` : 'Documento anexo'}</span>
                        <span className="text-stone-300">·</span>
                        <span className="font-mono tabular-nums">Corte: {exam.passingScoreSuggestion}/20</span>
                      </div>

                      {exam.fileMeta && (
                        <div className="mt-2 p-2.5 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <File className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span className="font-medium text-stone-800 truncate">{exam.fileMeta.name}</span>
                            <span className="text-stone-500 shrink-0 font-mono text-[11px]">({exam.fileMeta.size})</span>
                          </div>
                          {sanitizeSafeUrl(exam.fileMeta.url) && (
                            <a
                              href={sanitizeSafeUrl(exam.fileMeta.url)}
                              download={exam.fileMeta.name}
                              rel="noopener noreferrer"
                              className="text-emerald-700 font-semibold hover:underline shrink-0 flex items-center gap-1"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Baixar</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 pt-4 border-t border-stone-100 flex flex-wrap items-center justify-end gap-2">
                      {currentUser.role === 'teacher' && exam.authorId === currentUser.id && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteModal({ type: 'exam', id: exam.id, title: exam.title })}
                          className="min-h-[38px] px-3 py-2 text-rose-700 hover:bg-rose-50 rounded-xl border border-rose-200 text-xs font-semibold transition flex items-center gap-1.5 mr-auto cursor-pointer"
                          title="Eliminar exame publicado"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      )}

                      {sanitizeSafeUrl(exam.fileMeta?.url) && exam.questions.length === 0 ? (
                        <a
                          href={sanitizeSafeUrl(exam.fileMeta?.url)}
                          download={exam.fileMeta?.name}
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Baixar Prova</span>
                        </a>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startStudyExam(exam)}
                            className="min-h-[40px] px-3.5 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold rounded-xl transition cursor-pointer"
                          >
                            Treino com Gabarito
                          </button>
                          <button
                            type="button"
                            onClick={() => startTimedExam(exam)}
                            className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Simulado Cronometrado</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW C: MODO ESTUDO / RESOLUÇÃO INTERACTIVA COM FEEDBACK */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'study_quiz' && !canAccessRoute(currentUser, 'study_quiz', Boolean(adminSession)).allowed && (
          <div className="bg-white rounded-2xl p-8 border border-stone-200 max-w-lg mx-auto text-center space-y-5 my-8 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-serif text-xl font-bold text-stone-900">Autenticação Necessária</h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                {canAccessRoute(currentUser, 'study_quiz', Boolean(adminSession)).reason}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => openAuthModal('login')} className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold cursor-pointer">
                Entrar
              </button>
              <button type="button" onClick={() => openAuthModal('register')} className="min-h-[40px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-xl text-xs font-bold cursor-pointer">
                Criar Conta de Aluno
              </button>
              <button type="button" onClick={() => setActiveNav('exams')} className="min-h-[40px] px-4 py-2 border border-stone-300 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer">
                Voltar às Provas
              </button>
            </div>
          </div>
        )}
        {activeNav === 'study_quiz' && canAccessRoute(currentUser, 'study_quiz', Boolean(adminSession)).allowed && (
          <div className="max-w-3xl mx-auto space-y-5 animate-fade-in">

            {/* Top Focused Toolbar */}
            <div className="flex items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-stone-200 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveNav('exams')}
                  className="min-h-[38px] min-w-[38px] p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition cursor-pointer flex items-center justify-center shrink-0"
                  title="Voltar às provas"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0">
                  <div className="text-[11px] text-stone-500 truncate">
                    {currentExam.universityCode} · {currentExam.subject} ({currentExam.year})
                  </div>
                  <h2 className="font-serif font-bold text-base text-stone-900 truncate">
                    Questão <span className="font-mono tabular-nums">{studyQuestionIndex + 1}</span> de <span className="font-mono tabular-nums">{currentExam.questions.length}</span>
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setStudyShowScratchpad(prev => !prev)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition cursor-pointer ${
                    studyShowScratchpad ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                  }`}
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Rascunho</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleBookmark(currentExam.questions[studyQuestionIndex].id)}
                  className={`min-h-[38px] min-w-[38px] p-2 rounded-xl border transition flex items-center justify-center cursor-pointer ${
                    bookmarkedIds.includes(currentExam.questions[studyQuestionIndex].id)
                      ? 'bg-amber-50 text-amber-600 border-amber-300'
                      : 'bg-white text-stone-400 border-stone-300 hover:text-stone-700'
                  }`}
                  title="Guardar para revisão"
                >
                  <Bookmark className="w-4 h-4 fill-current" />
                </button>
              </div>
            </div>

            {/* Study Progress Bar */}
            <div className="w-full bg-stone-200 h-2 rounded-full overflow-hidden">
              <div
                className="bg-emerald-700 h-full transition-all"
                style={{ width: `${Math.round(((studyQuestionIndex + 1) / Math.max(1, currentExam.questions.length)) * 100)}%` }}
              />
            </div>

            {/* Optional Scratchpad Drawer */}
            {studyShowScratchpad && (
              <div className="bg-white border border-stone-200 rounded-2xl p-4 space-y-2 shadow-xs">
                <div className="flex justify-between items-center text-xs font-semibold text-stone-800">
                  <span>Bloco de Rascunho</span>
                  <button type="button" onClick={() => setScratchpadNote('')} className="text-stone-500 hover:text-stone-800 text-[11px] font-normal cursor-pointer">
                    Limpar
                  </button>
                </div>
                <textarea
                  value={scratchpadNote}
                  onChange={(e) => setScratchpadNote(e.target.value)}
                  placeholder="Escreva aqui cálculos, deduções ou fórmulas auxiliares..."
                  rows={3}
                  className="w-full text-xs font-mono p-2.5 rounded-xl border border-stone-300 bg-stone-50 focus:bg-white focus:outline-hidden focus:border-emerald-700"
                />
              </div>
            )}

            {/* Question Card */}
            {(() => {
              const q = currentExam.questions[studyQuestionIndex];
              const isCorrect = studySelectedOption === q.correctOption;

              return (
                <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">

                  {/* Topic & Metadata */}
                  <div className="bg-stone-50 px-5 sm:px-6 py-3 border-b border-stone-200 flex items-center justify-between text-xs text-stone-600">
                    <span className="font-semibold text-stone-800">Tópico: {q.topic}</span>
                    <span>Dificuldade: <strong className="text-stone-900">{q.difficulty}</strong></span>
                  </div>

                  {/* Statement */}
                  <div className="p-5 sm:p-8 space-y-6">
                    <div className="font-serif text-base sm:text-lg text-stone-900 leading-relaxed">
                      {q.statement}
                    </div>

                    {/* Options A, B, C, D */}
                    <div className="space-y-2.5">
                      {q.options.map(opt => {
                        const isChosen = studySelectedOption === opt.key;
                        const isTargetCorrect = opt.key === q.correctOption;

                        let borderClass = 'border-stone-200 hover:border-stone-400 bg-white';
                        let badgeClass = 'bg-stone-100 text-stone-700';

                        if (studySubmitted) {
                          if (isTargetCorrect) {
                            borderClass = 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600';
                            badgeClass = 'bg-emerald-700 text-white font-semibold';
                          } else if (isChosen && !isTargetCorrect) {
                            borderClass = 'border-rose-500 bg-rose-50/70 ring-1 ring-rose-500';
                            badgeClass = 'bg-rose-600 text-white font-semibold';
                          } else {
                            borderClass = 'border-stone-200 opacity-60 bg-white';
                          }
                        } else if (isChosen) {
                          borderClass = 'border-emerald-700 bg-emerald-50/60 ring-1 ring-emerald-700';
                          badgeClass = 'bg-emerald-850 text-amber-300 font-semibold';
                        }

                        return (
                          <button
                            key={opt.key}
                            type="button"
                            disabled={studySubmitted}
                            onClick={() => {
                              if (!studySubmitted) {
                                setStudySelectedOption(opt.key);
                              }
                            }}
                            className={`w-full text-left min-h-[52px] p-4 rounded-xl border transition cursor-pointer flex items-start gap-3.5 ${borderClass}`}
                          >
                            <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono shrink-0 ${badgeClass}`}>
                              {opt.key}
                            </span>
                            <span className="text-sm sm:text-base text-stone-800 leading-snug pt-0.5">
                              {opt.text}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Action button */}
                    <div className="pt-4 flex items-center justify-between border-t border-stone-100">
                      <button
                        type="button"
                        onClick={() => {
                          if (studyQuestionIndex > 0) {
                            setStudyQuestionIndex(prev => prev - 1);
                            setStudySelectedOption(null);
                            setStudySubmitted(false);
                          }
                        }}
                        disabled={studyQuestionIndex === 0}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-stone-600 disabled:opacity-40 hover:bg-stone-100 rounded-xl transition cursor-pointer"
                      >
                        Questão Anterior
                      </button>

                      {!studySubmitted ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (studySelectedOption) {
                              setStudySubmitted(true);
                            }
                          }}
                          disabled={!studySelectedOption}
                          className="min-h-[40px] px-5 py-2 bg-emerald-850 hover:bg-emerald-900 disabled:opacity-40 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                        >
                          Confirmar Resposta
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (studyQuestionIndex < currentExam.questions.length - 1) {
                              setStudyQuestionIndex(prev => prev + 1);
                              setStudySelectedOption(null);
                              setStudySubmitted(false);
                            } else {
                              setActiveNav('exams');
                            }
                          }}
                          className="min-h-[40px] px-5 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                        >
                          <span>{studyQuestionIndex < currentExam.questions.length - 1 ? 'Próxima Questão' : 'Concluir Treino'}</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Pedagogical Feedback Section */}
                  {studySubmitted && (
                    <div className={`p-5 sm:p-8 border-t ${
                      isCorrect ? 'bg-emerald-50/50 border-emerald-200' : 'bg-rose-50/50 border-rose-200'
                    }`}>
                      <div className="flex items-center gap-2.5 mb-4">
                        {isCorrect ? (
                          <>
                            <div className="w-6 h-6 rounded-full bg-emerald-700 text-white flex items-center justify-center shrink-0">
                              <Check className="w-4 h-4" />
                            </div>
                            <span className="font-semibold text-sm sm:text-base text-emerald-900">
                              Resposta correcta.
                            </span>
                          </>
                        ) : (
                          <>
                            <div className="w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shrink-0">
                              <XCircle className="w-4 h-4" />
                            </div>
                            <span className="font-semibold text-sm sm:text-base text-rose-900">
                              Resposta incorrecta. A alternativa correcta é a <strong>{q.correctOption}</strong>.
                            </span>
                          </>
                        )}
                      </div>

                      <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-4 text-xs sm:text-sm text-stone-800">
                        <div className="font-serif font-bold text-stone-900 text-base">
                          Resolução Comentada
                        </div>
                        <p className="leading-relaxed text-stone-700">
                          {q.explanation.summary}
                        </p>

                        <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5 text-stone-800 font-mono text-xs">
                          {q.explanation.steps.map((step, idx) => (
                            <div key={idx}>{step}</div>
                          ))}
                        </div>

                        {q.explanation.keyFormulaOrConcept && (
                          <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 text-xs">
                            <span className="text-stone-600 font-medium block">Fórmula / Conceito Fundamental</span>
                            <span className="font-mono text-emerald-900 font-semibold">{q.explanation.keyFormulaOrConcept}</span>
                          </div>
                        )}

                        {q.videoLessonId && (
                          <div className="pt-1 flex items-center justify-between">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVideoId(q.videoLessonId!);
                                setMaterialsSubTab('videos');
                                setActiveNav('materials');
                              }}
                              className="text-xs text-emerald-800 hover:underline font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Assistir à resolução desta questão em vídeo</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                </div>
              );
            })()}

          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW D: SIMULADO OFICIAL CRONOMETRADO COM GRELHA DE RESPOSTAS */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'timed_quiz' && !canAccessRoute(currentUser, 'timed_quiz', Boolean(adminSession)).allowed && (
          <div className="bg-white rounded-2xl p-8 border border-stone-200 max-w-lg mx-auto text-center space-y-5 my-8 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 flex items-center justify-center mx-auto border border-amber-200">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-serif text-xl font-bold text-stone-900">Simulado Restrito a Utilizadores Autenticados</h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                {canAccessRoute(currentUser, 'timed_quiz', Boolean(adminSession)).reason}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => openAuthModal('login')} className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold cursor-pointer">
                Entrar
              </button>
              <button type="button" onClick={() => openAuthModal('register')} className="min-h-[40px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-xl text-xs font-bold cursor-pointer">
                Criar Conta de Aluno
              </button>
              <button type="button" onClick={() => setActiveNav('exams')} className="min-h-[40px] px-4 py-2 border border-stone-300 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer">
                Voltar às Provas
              </button>
            </div>
          </div>
        )}
        {activeNav === 'timed_quiz' && canAccessRoute(currentUser, 'timed_quiz', Boolean(adminSession)).allowed && (
          <div className="max-w-5xl mx-auto space-y-5 animate-fade-in">

            {/* If Exam is already completed, show Result Summary */}
            {timedResult ? (
              <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 space-y-6 shadow-xs">
                <div className="text-center max-w-xl mx-auto space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center border border-amber-200">
                    <Award className="w-6 h-6" />
                  </div>
                  <h2 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900">
                    Resultado do Simulado
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600">
                    {timedResult.examTitle} · {timedResult.university}
                  </p>
                </div>

                {/* Unified 4-metric Score Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200">
                    <span className="text-[11px] font-medium text-stone-500 block">Classificação</span>
                    <span className="text-2xl font-mono font-bold tabular-nums text-emerald-900 block mt-1">
                      {timedResult.score} <span className="text-xs font-sans text-stone-500 font-normal">/ 20</span>
                    </span>
                    <span className="text-[11px] text-stone-500 block mt-0.5">{timedResult.percentage}%</span>
                  </div>

                  <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200">
                    <span className="text-[11px] font-medium text-stone-500 block">Acertos</span>
                    <span className="text-2xl font-mono font-bold tabular-nums text-emerald-700 block mt-1">
                      {timedResult.correctCount}
                    </span>
                    <span className="text-[11px] text-stone-500 block mt-0.5">de {timedResult.totalQuestions} questões</span>
                  </div>

                  <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200">
                    <span className="text-[11px] font-medium text-stone-500 block">Erros</span>
                    <span className="text-2xl font-mono font-bold tabular-nums text-rose-700 block mt-1">
                      {timedResult.wrongCount}
                    </span>
                    <span className="text-[11px] text-stone-500 block mt-0.5">{timedResult.unansweredCount} em branco</span>
                  </div>

                  <div className="p-4 bg-stone-50 rounded-2xl border border-stone-200">
                    <span className="text-[11px] font-medium text-stone-500 block">Tempo Total</span>
                    <span className="text-2xl font-mono font-bold tabular-nums text-stone-900 block mt-1">
                      {Math.floor(timedResult.timeSpentSeconds / 60)}m
                    </span>
                    <span className="text-[11px] text-stone-500 block mt-0.5">
                      {Math.round(timedResult.timeSpentSeconds / Math.max(1, timedResult.totalQuestions))}s / questão
                    </span>
                  </div>
                </div>

                {/* Admission Cutoff Verdict */}
                <div className={`p-4 rounded-2xl border text-xs sm:text-sm flex items-start gap-3 ${
                  timedResult.score >= userTarget.targetCutoffScore
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}>
                  {timedResult.score >= userTarget.targetCutoffScore ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
                  )}
                  <div className="space-y-0.5">
                    <span className="font-semibold block">
                      {timedResult.score >= userTarget.targetCutoffScore
                        ? 'Pontuação acima da nota de corte de referência'
                        : 'Pontuação abaixo da nota de corte de referência'}
                    </span>
                    <span className="text-stone-700 text-xs">
                      Nota obtida: <strong className="font-mono">{timedResult.score} valores</strong>. Referência para {userTarget.targetCourse} ({userTarget.targetUniversity}): <strong className="font-mono">{userTarget.targetCutoffScore} valores</strong>.
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => startStudyExam(currentExam)}
                    className="min-h-[40px] px-4 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold text-xs rounded-xl transition cursor-pointer"
                  >
                    Rever Questões com Gabarito
                  </button>
                  <button
                    type="button"
                    onClick={() => startTimedExam(currentExam)}
                    className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                  >
                    Tentar Novamente
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveNav('dashboard')}
                    className="min-h-[40px] px-4 py-2 border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    Voltar ao Início
                  </button>
                </div>
              </div>
            ) : (
              /* Ongoing Timed Exam Workspace */
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">

                {/* Main Exam Paper (3 cols) */}
                <div className="lg:col-span-3 space-y-4">

                  {/* Countdown Status Bar */}
                  <div className="bg-white px-4 sm:px-6 py-3.5 rounded-2xl border border-stone-200 flex items-center justify-between gap-3 shadow-xs">
                    <div className="min-w-0">
                      <div className="text-[11px] text-stone-500 font-medium truncate">
                        {currentExam.universityCode} · {currentExam.subject}
                      </div>
                      <div className="font-serif font-bold text-stone-900 text-sm sm:text-base">
                        Questão <span className="font-mono tabular-nums">{timedCurrentIdx + 1}</span> de <span className="font-mono tabular-nums">{currentExam.questions.length}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className={`px-3.5 py-2 rounded-xl font-mono tabular-nums text-sm font-semibold flex items-center gap-1.5 border ${
                        timedSecondsLeft < 300
                          ? 'bg-rose-50 text-rose-700 border-rose-300'
                          : 'bg-stone-50 text-stone-800 border-stone-200'
                      }`}>
                        <Clock className="w-4 h-4" />
                        <span>{formatTime(timedSecondsLeft)}</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowSubmitConfirmModal(true)}
                        className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                      >
                        Entregar Prova
                      </button>
                    </div>
                  </div>

                  {/* Active Question Statement & Options */}
                  {(() => {
                    const q = currentExam.questions[timedCurrentIdx];
                    const selected = timedAnswers[q.id];

                    return (
                      <div className="bg-white p-5 sm:p-8 rounded-2xl border border-stone-200 space-y-6 shadow-xs">
                        <div className="flex items-center justify-between gap-2 text-xs text-stone-500 pb-3 border-b border-stone-100">
                          <span>Tópico: <strong className="text-stone-800">{q.topic}</strong></span>

                          <button
                            type="button"
                            onClick={() => {
                              setTimedFlagged(prev => ({
                                ...prev,
                                [q.id]: !prev[q.id]
                              }));
                            }}
                            className={`min-h-[34px] flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs border transition cursor-pointer ${
                              timedFlagged[q.id]
                                ? 'bg-amber-50 text-amber-800 border-amber-300 font-semibold'
                                : 'text-stone-600 border-stone-200 hover:bg-stone-50'
                            }`}
                          >
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>{timedFlagged[q.id] ? 'Marcada para rever' : 'Marcar para rever'}</span>
                          </button>
                        </div>

                        <div className="font-serif text-base sm:text-lg text-stone-900 leading-relaxed">
                          {q.statement}
                        </div>

                        <div className="space-y-2.5">
                          {q.options.map(opt => {
                            const isChosen = selected === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => {
                                  setTimedAnswers(prev => ({
                                    ...prev,
                                    [q.id]: opt.key
                                  }));
                                }}
                                className={`w-full text-left min-h-[52px] p-4 rounded-xl border transition cursor-pointer flex items-start gap-3.5 ${
                                  isChosen
                                    ? 'border-emerald-700 bg-emerald-50/60 ring-1 ring-emerald-700'
                                    : 'border-stone-200 hover:border-stone-400 bg-white'
                                }`}
                              >
                                <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono shrink-0 ${
                                  isChosen ? 'bg-emerald-850 text-amber-300 font-semibold' : 'bg-stone-100 text-stone-700'
                                }`}>
                                  {opt.key}
                                </span>
                                <span className="text-sm sm:text-base text-stone-800 pt-0.5 leading-snug">
                                  {opt.text}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Navigation controls */}
                        <div className="pt-4 flex items-center justify-between border-t border-stone-100">
                          <button
                            type="button"
                            onClick={() => setTimedCurrentIdx(prev => Math.max(0, prev - 1))}
                            disabled={timedCurrentIdx === 0}
                            className="min-h-[40px] px-4 py-2 text-xs font-semibold text-stone-600 disabled:opacity-40 hover:bg-stone-100 rounded-xl transition cursor-pointer"
                          >
                            Anterior
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (timedCurrentIdx < currentExam.questions.length - 1) {
                                setTimedCurrentIdx(prev => prev + 1);
                              } else {
                                setShowSubmitConfirmModal(true);
                              }
                            }}
                            className="min-h-[40px] px-5 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold text-xs rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>{timedCurrentIdx < currentExam.questions.length - 1 ? 'Próxima Questão' : 'Finalizar Exame'}</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                </div>

                {/* Right: Optical Answer Sheet Grid (Grelha de Respostas) */}
                <div className="space-y-4">
                  <div className="bg-white p-5 rounded-2xl border border-stone-200 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                        Grelha de Respostas
                      </h4>
                      <span className="text-[11px] font-mono tabular-nums text-stone-600">
                        {Object.keys(timedAnswers).length}/{currentExam.questions.length}
                      </span>
                    </div>

                    <p className="text-[11px] text-stone-500 leading-relaxed">
                      Seleccione qualquer número para aceder directamente à questão.
                    </p>

                    <div className="grid grid-cols-5 lg:grid-cols-4 gap-2 pt-1">
                      {currentExam.questions.map((q, idx) => {
                        const isAnswered = !!timedAnswers[q.id];
                        const isFlagged = !!timedFlagged[q.id];
                        const isCurrent = timedCurrentIdx === idx;

                        let style = 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100';
                        if (isCurrent) {
                          style = 'ring-2 ring-amber-400 bg-white font-bold text-emerald-900 border-emerald-700';
                        } else if (isAnswered) {
                          style = 'bg-emerald-850 text-white font-semibold border-emerald-850';
                        }

                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setTimedCurrentIdx(idx)}
                            className={`h-10 rounded-xl border font-mono tabular-nums text-xs flex flex-col items-center justify-center transition relative cursor-pointer ${style}`}
                          >
                            <span>{idx + 1}</span>
                            {isFlagged && (
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 absolute top-1 right-1" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-3 border-t border-stone-100 text-[11px] space-y-1.5 text-stone-600">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded bg-emerald-850 inline-block" />
                        <span>Respondida</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded bg-stone-100 border border-stone-300 inline-block" />
                        <span>Em branco</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                        <span>Marcada para rever</span>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* Confirm Submission Modal */}
            {showSubmitConfirmModal && (
              <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-6 space-y-4 shadow-2xl">
                  <h3 className="font-serif font-bold text-lg text-stone-900">
                    Entregar Folha de Respostas?
                  </h3>

                  {(() => {
                    const answeredCount = Object.keys(timedAnswers).length;
                    const totalCount = currentExam.questions.length;
                    const remaining = totalCount - answeredCount;

                    return (
                      <div className="text-xs text-stone-600 space-y-2.5">
                        <p>
                          Respondeu a <strong className="font-mono text-stone-900">{answeredCount}</strong> de <strong className="font-mono text-stone-900">{totalCount}</strong> questões.
                        </p>
                        {remaining > 0 && (
                          <div className="p-3 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                            <span>
                              Existem <strong>{remaining} questões em branco</strong>. Deseja concluir o simulado agora?
                            </span>
                          </div>
                        )}
                        <p className="text-stone-500">
                          Ao confirmar, o cronómetro será encerrado e a classificação final (0 a 20 valores) será calculada.
                        </p>
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => setShowSubmitConfirmModal(false)}
                      className="min-h-[40px] px-4 py-2 border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50 rounded-xl transition cursor-pointer"
                    >
                      Continuar a Resolver
                    </button>
                    <button
                      type="button"
                      onClick={finishTimedExam}
                      className="min-h-[40px] px-5 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                    >
                      Entregar Exame
                    </button>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* UNIFIED VIEW: AULAS & MANUAIS DE ESTUDO */}
        {/* ------------------------------------------------------------ */}
        {(activeNav === 'materials' || (activeNav as string) === 'manuals' || (activeNav as string) === 'videos') && (
          <div className="space-y-6 animate-fade-in">

            {/* Header & Unified Controls */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-5">
              <div>
                <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Biblioteca Académica</div>
                <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">Aulas & Manuais de Estudo</h1>
                <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
                  Videoaulas com resolução comentada e manuais teóricos com formulários de apoio.
                </p>
              </div>

              {currentUser.role === 'teacher' && (
                <button
                  type="button"
                  onClick={() => setActiveNav('teacher_panel')}
                  className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold text-xs rounded-xl transition flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Publicar Conteúdo</span>
                </button>
              )}
            </div>

            {/* Pill Sub-Tab Switcher */}
            <div className="inline-flex items-center gap-1.5 bg-stone-100 p-1.5 rounded-2xl border border-stone-200">
              <button
                type="button"
                onClick={() => setMaterialsSubTab('videos')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  materialsSubTab === 'videos'
                    ? 'bg-emerald-850 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Film className="w-4 h-4" />
                <span>Videoaulas ({studentAllowedVideos.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setMaterialsSubTab('manuals')}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  materialsSubTab === 'manuals'
                    ? 'bg-emerald-850 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>Manuais Teóricos ({studentAllowedManuals.length})</span>
              </button>
            </div>

            {/* SUB-TAB 1: VIDEOAULAS */}
            {materialsSubTab === 'videos' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              {/* Left 2 Cols: Video Player & Overview */}
              <div className="lg:col-span-2 space-y-4">

                {currentVideo ? (
                  <>
                    {/* Video Player Stage */}
                    <div className="bg-emerald-950 rounded-2xl overflow-hidden text-white aspect-video relative flex flex-col justify-between p-4 sm:p-6 border border-emerald-900 shadow-lg">

                      {/* Top Bar inside player */}
                      <div className="flex items-center justify-between text-xs text-emerald-200 z-10">
                        <span className="font-semibold text-amber-300">{currentVideo.subject} · {currentVideo.institution}</span>
                        <span className="bg-emerald-900/90 border border-emerald-800 px-2.5 py-0.5 rounded-lg font-mono text-[11px]">{currentVideo.duration}</span>
                      </div>

                      {/* Middle Play Button state */}
                      <div className="text-center space-y-3 z-10 self-center">
                        <button
                          type="button"
                          onClick={() => setVideoIsPlaying(prev => !prev)}
                          className="w-16 h-16 rounded-full bg-amber-400 hover:bg-amber-300 text-emerald-950 flex items-center justify-center mx-auto transition shadow-lg cursor-pointer"
                        >
                          {videoIsPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 fill-current ml-1" />}
                        </button>
                        <p className="text-xs text-emerald-100">
                          {videoIsPlaying ? 'A reproduzir aula...' : 'Clique para reproduzir a aula'}
                        </p>
                      </div>

                      {/* Player Bottom Controls */}
                      <div className="space-y-2 z-10 bg-emerald-900/80 backdrop-blur-xs p-3 rounded-xl border border-emerald-800/80">
                        <div className="w-full bg-emerald-800 h-1.5 rounded-full overflow-hidden">
                          <div className="bg-amber-400 h-full w-1/3" />
                        </div>

                        <div className="flex items-center justify-between text-xs text-emerald-100">
                          <div className="flex items-center gap-3">
                            <button type="button" onClick={() => setVideoIsPlaying(prev => !prev)} className="hover:text-amber-300 cursor-pointer">
                              {videoIsPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                            </button>
                            <span className="font-mono tabular-nums">08:45 / {currentVideo.duration}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-emerald-300">Velocidade:</span>
                            {[1, 1.25, 1.5].map(rate => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => setVideoPlaybackRate(rate)}
                                className={`px-2 py-0.5 rounded-lg text-[11px] font-mono cursor-pointer ${
                                  videoPlaybackRate === rate ? 'bg-amber-400 text-emerald-950 font-bold' : 'text-emerald-200 hover:text-white'
                                }`}
                              >
                                {rate}x
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Video Info Details */}
                    <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                      <div className="flex items-center gap-2 text-xs text-stone-500">
                        <span className="font-semibold text-emerald-900">{currentVideo.instructor}</span>
                        <span>·</span>
                        <span>{currentVideo.institution}</span>
                      </div>
                      <h2 className="font-serif font-bold text-lg sm:text-xl text-stone-900 leading-snug">
                        {currentVideo.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                        {currentVideo.description}
                      </p>

                      <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                        <span className="font-semibold text-stone-800">Tópicos:</span>
                        {currentVideo.topicsCovered.map((t, idx) => (
                          <span key={idx} className="bg-stone-100 px-2.5 py-1 rounded-lg text-stone-700 text-xs border border-stone-200">
                            {t}
                          </span>
                        ))}
                      </div>

                      {currentVideo.fileMeta && (
                        <div className="mt-3 p-3 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2.5">
                            <Film className="w-5 h-5 text-emerald-700 shrink-0" />
                            <div>
                              <div className="font-semibold text-stone-900">{currentVideo.fileMeta.name}</div>
                              <div className="text-[11px] text-stone-500">Ficheiro carregado pelo docente · {currentVideo.fileMeta.size}</div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="bg-white p-10 rounded-2xl border border-stone-200 text-center space-y-2 shadow-xs">
                    <Film className="w-8 h-8 text-stone-400 mx-auto" />
                    <h3 className="font-serif font-bold text-base text-stone-900">Nenhuma videoaula seleccionada</h3>
                    <p className="text-xs text-stone-500">Seleccione uma aula na lista lateral para assistir.</p>
                  </div>
                )}

              </div>

              {/* Right Col: Chapters and Playlist */}
              <div className="space-y-4">

                {currentVideo && (
                  <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                      Índice de Resoluções
                    </h3>
                    <div className="space-y-2 text-xs">
                      {currentVideo.chapters.map((chap, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 bg-stone-50 hover:bg-stone-100 rounded-xl border border-stone-200 flex items-center justify-between transition"
                        >
                          <span className="text-stone-800 pr-2">{chap.label}</span>
                          <span className="font-mono text-emerald-900 font-semibold text-[11px] whitespace-nowrap">
                            {chap.time}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Other video lessons */}
                <div className="bg-white p-5 rounded-2xl border border-stone-200 shadow-xs space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                    Aulas Disponíveis ({studentAllowedVideos.length})
                  </h3>
                  <div className="space-y-2">
                    {studentAllowedVideos.length === 0 ? (
                      <div className="p-4 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-dashed border-stone-300">
                        Nenhuma videoaula disponível para as suas disciplinas ({myEnrolledSubjects.join(', ')}).
                      </div>
                    ) : (
                      studentAllowedVideos.map(v => (
                        <div
                          key={v.id}
                          onClick={() => setSelectedVideoId(v.id)}
                          className={`p-3 rounded-xl border cursor-pointer transition space-y-1 ${
                            selectedVideoId === v.id
                              ? 'border-emerald-700 bg-emerald-50/50 ring-1 ring-emerald-700'
                              : 'border-stone-200 hover:border-stone-300 bg-white'
                          }`}
                        >
                          <div className="flex justify-between items-center text-[11px]">
                            <span className="font-semibold text-emerald-900">{v.subject}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-stone-500 font-mono">{v.duration}</span>
                              {currentUser.role === 'teacher' && v.authorId === currentUser.id && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteModal({ type: 'video', id: v.id, title: v.title });
                                  }}
                                  className="text-stone-400 hover:text-rose-700 p-0.5 rounded hover:bg-rose-50 transition cursor-pointer"
                                  title="Eliminar vídeo aula"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <h4 className="font-semibold text-xs text-stone-900 leading-snug">
                            {v.title}
                          </h4>
                          <p className="text-[11px] text-stone-500">{v.instructor}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </div>
            )}

            {/* SUB-TAB 2: MANUAIS TEÓRICOS */}
            {materialsSubTab === 'manuals' && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">

              {/* Left Column: List of manuals */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-600 uppercase tracking-wider block">
                    Manuais ({studentAllowedManuals.length})
                  </span>
                  {currentUser.role === 'teacher' && (
                    <button
                      type="button"
                      onClick={() => setActiveNav('teacher_panel')}
                      className="text-xs text-emerald-800 font-semibold hover:underline cursor-pointer"
                    >
                      + Novo Manual
                    </button>
                  )}
                </div>

                {studentAllowedManuals.length === 0 ? (
                  <div className="p-4 text-center text-xs text-stone-500 bg-white rounded-2xl border border-stone-200">
                    Nenhum manual disponível para as suas disciplinas ({myEnrolledSubjects.join(', ')}).
                  </div>
                ) : (
                  studentAllowedManuals.map(manual => (
                    <div
                      key={manual.id}
                      onClick={() => {
                        setSelectedManualId(manual.id);
                        setManualChapterIdx(0);
                      }}
                      className={`p-4 rounded-2xl border transition cursor-pointer space-y-1.5 ${
                        selectedManualId === manual.id
                          ? 'border-emerald-700 bg-white ring-1 ring-emerald-700 shadow-xs'
                          : 'border-stone-200 bg-white hover:border-stone-300'
                      }`}
                    >
                      <div className="text-[11px] text-stone-500 flex items-center justify-between">
                        <span className="font-semibold text-emerald-900">{manual.subject}</span>
                        <span className="font-mono">{manual.readTimeMinutes} min</span>
                      </div>
                      <h4 className="font-serif font-bold text-sm text-stone-900 leading-snug">
                        {manual.title}
                      </h4>
                      <div className="flex items-center justify-between pt-1">
                        <p className="text-[11px] text-stone-500">
                          Foco: {manual.universityFocus}
                        </p>
                        {currentUser.role === 'teacher' && manual.authorId === currentUser.id && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteModal({ type: 'manual', id: manual.id, title: manual.title });
                            }}
                            className="text-stone-400 hover:text-rose-700 p-1 rounded hover:bg-rose-50 transition cursor-pointer"
                            title="Eliminar manual"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Right Column: Active Manual Reader */}
              {currentManual ? (
                <div className="lg:col-span-3 bg-white p-6 sm:p-8 rounded-2xl border border-stone-200 shadow-xs space-y-6">

                  {/* Header of the manual */}
                  <div className="border-b border-stone-200 pb-4 space-y-2">
                    <div className="text-xs text-stone-500">
                      {currentManual.subject} · {currentManual.universityFocus} · <span className="font-mono">{currentManual.readTimeMinutes} min</span> de leitura
                    </div>
                    <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
                      {currentManual.title}
                    </h2>

                    {currentManual.fileMeta && (
                      <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl flex items-center justify-between gap-3 mt-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <File className="w-5 h-5 text-emerald-700 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-stone-900 truncate">{currentManual.fileMeta.name}</div>
                            <div className="text-[11px] text-stone-500">Documento original ({currentManual.fileMeta.size})</div>
                          </div>
                        </div>
                        {sanitizeSafeUrl(currentManual.fileMeta.url) && (
                          <a
                            href={sanitizeSafeUrl(currentManual.fileMeta.url)}
                            download={currentManual.fileMeta.name}
                            rel="noopener noreferrer"
                            className="min-h-[36px] px-3 py-1.5 bg-emerald-850 hover:bg-emerald-900 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar Manual</span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Chapter selector tabs */}
                  <div className="flex items-center gap-2 border-b border-stone-200 pb-3 overflow-x-auto text-xs">
                    {currentManual.chapters.map((chap, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setManualChapterIdx(idx)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl whitespace-nowrap transition font-medium cursor-pointer ${
                          manualChapterIdx === idx
                            ? 'bg-emerald-850 text-white font-semibold'
                            : 'text-stone-600 hover:bg-stone-100'
                        }`}
                      >
                        {chap.title}
                      </button>
                    ))}
                  </div>

                  {/* Chapter Content Body */}
                  {(() => {
                    const chap = currentManual.chapters[manualChapterIdx] || currentManual.chapters[0];
                    return (
                      <div className="space-y-6 max-w-prose">
                        <h3 className="font-serif font-bold text-lg sm:text-xl text-stone-900">
                          {chap.title}
                        </h3>

                        <div className="space-y-4 font-serif text-sm sm:text-base text-stone-800 leading-relaxed">
                          {chap.content.map((p, idx) => (
                            <p key={idx}>{p}</p>
                          ))}
                        </div>

                        {/* Formulas Box */}
                        {chap.keyFormulas && chap.keyFormulas.length > 0 && (
                          <div className="p-4 bg-stone-50 border border-stone-200 rounded-2xl space-y-2">
                            <span className="text-xs font-semibold text-stone-600 uppercase tracking-wider block">
                              Formulário de Aplicação
                            </span>
                            <div className="space-y-1.5 text-xs sm:text-sm font-mono text-stone-900">
                              {chap.keyFormulas.map((f, idx) => (
                                <div key={idx} className="p-2 bg-white border border-stone-200 rounded-xl">
                                  {f}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Dica da comissão de exame */}
                        {chap.tips && (
                          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs sm:text-sm text-amber-950 flex items-start gap-2.5">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                            <div>
                              <strong className="block text-stone-900 font-semibold">Nota de Exame</strong>
                              <span className="text-amber-900">{chap.tips}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                </div>
              ) : (
                <div className="lg:col-span-3 bg-white p-12 rounded-2xl border border-stone-200 text-center space-y-2 shadow-xs">
                  <FileText className="w-8 h-8 text-stone-400 mx-auto" />
                  <h3 className="font-serif font-bold text-base text-stone-900">
                    Nenhum manual seleccionado
                  </h3>
                  <p className="text-xs text-stone-500 max-w-sm mx-auto">
                    Seleccione um manual na lista lateral para iniciar os seus estudos.
                  </p>
                </div>
              )}

            </div>
            )}

          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW G: ANALYTICS & HISTÓRICO DE DESEMPENHO */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'analytics' && !canAccessRoute(currentUser, 'analytics', Boolean(adminSession)).allowed && (
          <div className="bg-white rounded-2xl p-8 border border-stone-200 max-w-lg mx-auto text-center space-y-5 my-8 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-800 flex items-center justify-center mx-auto border border-emerald-200">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-serif text-xl font-bold text-stone-900">Desempenho Individual Privado</h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                {canAccessRoute(currentUser, 'analytics', Boolean(adminSession)).reason}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => openAuthModal('login')} className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold cursor-pointer">
                Entrar
              </button>
              <button type="button" onClick={() => openAuthModal('register')} className="min-h-[40px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-xl text-xs font-bold cursor-pointer">
                Criar Conta de Aluno
              </button>
            </div>
          </div>
        )}
        {activeNav === 'analytics' && canAccessRoute(currentUser, 'analytics', Boolean(adminSession)).allowed && (
          <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">

            <div>
              <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Relatório Pessoal</div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">Desempenho e Plano de Estudos</h1>
              <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
                Acompanhe os seus simulados em relação à nota de corte de referência para {userTarget.targetCourse}.
              </p>
            </div>

            {/* Student Privacy & Confidentiality Notice */}
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-emerald-950">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-emerald-950 block">Registo Individual de {currentUser.name}</span>
                <span className="text-emerald-900">
                  As suas notas e histórico são privados. Outros estudantes não têm acesso aos seus resultados nem ao seu plano de estudos.
                </span>
              </div>
            </div>

            {/* Unified 3-KPI Performance Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 bg-white rounded-2xl border border-stone-200 shadow-xs divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
              <div className="p-5">
                <span className="text-xs font-medium text-stone-500 block">Média Geral</span>
                <span className="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-emerald-900 block mt-1">
                  {averageScore} <span className="text-xs font-sans text-stone-500 font-normal">/ 20</span>
                </span>
                <span className="text-[11px] text-stone-500 mt-1 block">Taxa média de acerto: {averagePercentage}%</span>
              </div>

              <div className="p-5">
                <span className="text-xs font-medium text-stone-500 block">Simulados Concluídos</span>
                <span className="text-2xl sm:text-3xl font-mono font-bold tabular-nums text-stone-900 block mt-1">
                  {studentAttempts.length}
                </span>
                <span className="text-[11px] text-stone-500 mt-1 block">Provas cronometradas registadas</span>
              </div>

              <div className="p-5">
                <span className="text-xs font-medium text-stone-500 block">Referência de Admissão</span>
                <span className={`text-xl sm:text-2xl font-serif font-bold block mt-1 ${
                  studentAttempts.length === 0
                    ? 'text-stone-700'
                    : Number(averageScore) >= userTarget.targetCutoffScore
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}>
                  {studentAttempts.length === 0
                    ? 'Sem dados ainda'
                    : Number(averageScore) >= userTarget.targetCutoffScore
                    ? 'Acima do corte'
                    : 'Em preparação'}
                </span>
                <span className="text-[11px] text-stone-500 mt-1 block font-mono">
                  Meta: {userTarget.targetCutoffScore}/20 ({userTarget.targetUniversity})
                </span>
              </div>
            </div>

            {/* Attempt Records Table */}
            <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-stone-200 flex items-center justify-between">
                <h2 className="font-serif font-bold text-lg text-stone-900">
                  Meus Simulados Registados
                </h2>
                {studentAttempts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="text-xs text-rose-700 hover:underline font-semibold cursor-pointer"
                  >
                    Limpar Histórico
                  </button>
                )}
              </div>

              {studentAttempts.length === 0 ? (
                <div className="p-8 text-center text-xs text-stone-500 space-y-3">
                  <p>Ainda não concluiu nenhum simulado cronometrado com esta conta.</p>
                  <button
                    type="button"
                    onClick={() => setActiveNav('exams')}
                    className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold rounded-xl text-xs transition cursor-pointer"
                  >
                    Explorar Banco de Provas
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-50 text-stone-600 border-b border-stone-200 font-semibold">
                      <tr>
                        <th className="px-5 py-3">Exame / Instituição</th>
                        <th className="px-4 py-3">Data</th>
                        <th className="px-4 py-3">Nota</th>
                        <th className="px-4 py-3">Acertos</th>
                        <th className="px-4 py-3">Tempo</th>
                        <th className="px-5 py-3 text-right">Acção</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-stone-800">
                      {studentAttempts.map(att => (
                        <tr key={att.id} className="hover:bg-stone-50 transition">
                          <td className="px-5 py-3.5">
                            <div className="font-semibold text-stone-900">{att.examTitle}</div>
                            <div className="text-[11px] text-stone-500">{att.university} · {att.subject}</div>
                          </td>
                          <td className="px-4 py-3.5 text-stone-600 whitespace-nowrap font-mono">{att.date}</td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono font-bold text-emerald-900 text-sm">
                            {att.score} <span className="text-[11px] text-stone-400 font-normal">/20</span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono">
                            <span className="text-emerald-700 font-semibold">{att.correctCount}</span>
                            <span className="text-stone-400">/{att.totalQuestions}</span>
                          </td>
                          <td className="px-4 py-3.5 text-stone-600 whitespace-nowrap font-mono">
                            {Math.floor(att.timeSpentSeconds / 60)}m {att.timeSpentSeconds % 60}s
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                const ex = examsList.find(e => e.id === att.examId) || studentAllowedExams[0] || examsList[0];
                                startStudyExam(ex);
                              }}
                              className="text-xs text-emerald-800 hover:underline font-semibold cursor-pointer"
                            >
                              Rever Gabarito
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Plano de Estudos Integrado no Desempenho (com tentativas reais) */}
            <StudyPlanPanel
              embedded
              targetCourse={(currentUser as StudentProfile).targetCourse || userTarget.targetCourse || 'Engenharia Informática'}
              targetUniversity={(currentUser as StudentProfile).targetUniversity || userTarget.targetUniversity || 'UEM'}
              studyPlan={studyPlan}
              attempts={studentAttempts}
              onSavePlan={handleSaveStudyPlan}
            />

            {/* Anonymized Cohort Benchmark Card (Zero PII / Zero individual grades of other students) */}
            {currentUser.role === 'student' && (
              <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif font-bold text-base text-stone-900">
                      Faixas de Referência Académica
                    </h3>
                    <p className="text-xs text-stone-500">
                      Enquadramento da sua média actual (<span className="font-mono font-semibold text-stone-800">{averageScore}/20</span>) nas escalas de admissão universitária.
                    </p>
                  </div>
                  <span className="px-2.5 py-1 bg-stone-100 border border-stone-200 text-stone-800 rounded-lg text-xs font-semibold self-start sm:self-center">
                    {studentAttempts.length === 0
                      ? 'Sem simulados concluídos'
                      : Number(averageScore) >= 16
                      ? 'Faixa Excelência'
                      : Number(averageScore) >= 13.5
                      ? 'Faixa Competitiva'
                      : Number(averageScore) >= 10
                      ? 'Faixa Intermédia'
                      : 'Reforço de Base'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs pt-1">
                  {[
                    { label: 'Excelência', range: '16.0 – 20.0 val.', active: studentAttempts.length > 0 && Number(averageScore) >= 16 },
                    { label: 'Competitivo', range: '13.5 – 15.9 val.', active: studentAttempts.length > 0 && Number(averageScore) >= 13.5 && Number(averageScore) < 16 },
                    { label: 'Em Consolidação', range: '10.0 – 13.4 val.', active: studentAttempts.length > 0 && Number(averageScore) >= 10 && Number(averageScore) < 13.5 },
                    { label: 'Reforço de Base', range: '0.0 – 9.9 val.', active: studentAttempts.length > 0 && Number(averageScore) < 10 },
                  ].map(band => (
                    <div
                      key={band.label}
                      className={`p-3 rounded-xl border ${
                        band.active
                          ? 'bg-emerald-50 border-emerald-600 text-emerald-950 font-semibold'
                          : 'bg-stone-50 border-stone-200 text-stone-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span>{band.label}</span>
                        {band.active && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />}
                      </div>
                      <div className="text-[11px] font-mono mt-0.5">{band.range}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW I: PAINEL DOCENTE / PROFESSOR */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'teacher_panel' && canAccessRoute(currentUser, 'teacher_panel', Boolean(adminSession)).allowed && (
          <TeacherDashboard
            teacher={currentUser as TeacherProfile}
            examsList={examsList}
            studyManualsList={studyManualsList}
            videoLessonsList={videoLessonsList}
            subjectsList={activeSubjectNames}
            registeredStudents={allRegisteredStudents}
            evaluations={evaluations}
            onAddEvaluation={handleAddEvaluation}
            onDeleteEvaluation={handleDeleteEvaluation}
            academicMessages={academicMessages}
            onSendMessage={handleSendMessage}
            allAttempts={attempts}
            onAddExam={handleAddExam}
            onUpdateExam={handleUpdateExam}
            onDeleteExam={handleDeleteExam}
            onAddStudyManual={handleAddStudyManual}
            onDeleteStudyManual={handleDeleteStudyManual}
            onAddVideoLesson={handleAddVideoLesson}
            onDeleteVideoLesson={handleDeleteVideoLesson}
            onAddQuestionToExam={handleAddQuestionToExam}
            onOpenSwitchRole={() => openAuthModal('login')}
            onLogout={handleLogout}
          />
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW I.2: ACESSO NÃO AUTORIZADO AO PAINEL DOCENTE */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'teacher_panel' && !canAccessRoute(currentUser, 'teacher_panel', Boolean(adminSession)).allowed && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 max-w-xl mx-auto space-y-5 text-center my-8 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto border border-rose-200">
              <ShieldCheck className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <span className="inline-block text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200 px-2.5 py-0.5 rounded-lg uppercase tracking-wider">
                Acesso Não Autorizado
              </span>
              <h2 className="font-serif text-xl font-bold text-stone-900">
                Área Restrita ao Corpo Docente
              </h2>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-md mx-auto">
                {canAccessRoute(currentUser, 'teacher_panel', Boolean(adminSession)).reason || 'O registo público destina-se exclusivamente aos estudantes. O acesso docente requer convite administrativo com token seguro.'}
              </p>
            </div>

            <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-600 text-left space-y-1">
              <div><strong className="text-stone-800">Utilizador actual:</strong> {currentUser.name} ({currentUser.email || 'Visitante'})</div>
              <div><strong className="text-stone-800">Perfil atribuído:</strong> {currentUser.role.toUpperCase()}</div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              <button
                onClick={() => setActiveNav('dashboard')}
                className="w-full sm:w-auto min-h-[40px] px-5 py-2 bg-emerald-850 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Voltar ao Início
              </button>
              <button
                onClick={() => openAuthModal('accept_invite')}
                className="w-full sm:w-auto min-h-[40px] px-5 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Activar Convite Docente
              </button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW J: PAINEL ADMINISTRATIVO CENTRAL (EXCLUSIVO ADMIN AUTENTICADO) */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'admin_panel' && canAccessRoute(currentUser, 'admin_panel', Boolean(adminSession)).allowed && (
          <AdminPanel
            admin={currentUser as AdminProfile}
            allAccounts={allAccounts}
            onUpdateAccounts={(updated) => {
              setAllAccounts(updated);
              try {
                localStorage.setItem('em_all_registered_accounts', JSON.stringify(updated));
              } catch (e) {
                console.error(e);
              }
            }}
            examsList={examsList}
            onDeleteExam={handleDeleteExam}
            onAddExam={handleAddExam}
            onUpdateExam={handleUpdateExam}
            onAddQuestionToExam={handleAddQuestionToExam}
            subjectsList={subjectsList}
            onUpdateSubjects={setSubjectsList}
            studyManualsList={studyManualsList}
            videoLessonsList={videoLessonsList}
            invitations={cloudInvitations}
            onUpdateInvitations={setCloudInvitations}
            auditLogs={cloudAuditLogs}
            onUpdateAuditLogs={setCloudAuditLogs}
            onOpenSwitchRole={() => openAuthModal('login')}
            onLogout={handleLogout}
          />
        )}

        {activeNav === 'admin_panel' && !canAccessRoute(currentUser, 'admin_panel', Boolean(adminSession)).allowed && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 max-w-lg mx-auto space-y-5 text-center my-8 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 flex items-center justify-center mx-auto border border-rose-200">
              <Lock className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-block text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200 px-2.5 py-0.5 rounded-lg uppercase tracking-wider">
                Acesso Exclusivo do Administrador
              </span>
              <h2 className="font-serif text-xl font-bold text-stone-900">
                Painel Administrativo Protegido
              </h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                Apenas o e-mail administrativo autorizado com sessão verificada no servidor pode aceder a esta área.
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                onClick={() => openAuthModal('admin')}
                className="min-h-[40px] px-5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Autenticar como Administrador
              </button>
              <button
                onClick={() => setActiveNav('dashboard')}
                className="min-h-[40px] px-5 py-2 border border-stone-300 bg-white text-stone-700 rounded-xl text-xs font-semibold hover:bg-stone-50 transition cursor-pointer"
              >
                Voltar ao Início
              </button>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------ */}
        {/* VIEW H: PERFIL DO CANDIDATO E METAS DE ADMISSÃO */}
        {/* ------------------------------------------------------------ */}
        {activeNav === 'profile' && !canAccessRoute(currentUser, 'profile', Boolean(adminSession)).allowed && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200 max-w-lg mx-auto text-center space-y-5 my-8 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-stone-100 text-emerald-900 flex items-center justify-center mx-auto border border-stone-200">
              <User className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-serif text-xl font-bold text-stone-900">Perfil Académico</h2>
              <p className="text-xs text-stone-600 leading-relaxed">
                {canAccessRoute(currentUser, 'profile', Boolean(adminSession)).reason}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                onClick={() => openAuthModal('login')}
                className="min-h-[40px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Entrar
              </button>
              <button
                onClick={() => openAuthModal('register')}
                className="min-h-[40px] px-4 py-2 border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Criar Conta de Aluno
              </button>
            </div>
          </div>
        )}
        {activeNav === 'profile' && canAccessRoute(currentUser, 'profile', Boolean(adminSession)).allowed && (
          <div className="max-w-2xl mx-auto space-y-6">

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Configurações Académicas</div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
                  {currentUser.role === 'teacher' ? 'Perfil do Docente' : currentUser.role === 'admin' ? 'Perfil Administrativo' : 'Perfil do Aluno'}
                </h2>
                <p className="text-xs sm:text-sm text-stone-600">
                  {currentUser.role === 'teacher'
                    ? 'Dados da titulação, instituição de ensino e especialidades curriculares.'
                    : currentUser.role === 'admin'
                    ? 'Identidade administrativa exclusiva do Exame Master.'
                    : 'Personalize os seus objectivos de admissão para que o diagnóstico e plano de estudo reflictam as suas metas.'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {currentUser.role !== 'admin' && currentUser.email && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await sendPasswordReset(currentUser.email);
                      showAppToast(res.message, res.ok ? 'success' : 'error');
                    }}
                    className="min-h-[38px] px-3 py-1.5 border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Redefinir Senha</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[38px] px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Terminar Sessão</span>
                </button>
              </div>
            </div>

            {/* Firebase Cloud Account Connection Card */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {firebaseUser ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center border border-emerald-200 shrink-0">
                      <Cloud className="w-5 h-5" />
                    </div>
                    <div className="text-xs min-w-0">
                      <div className="font-semibold text-stone-900">Conta Autenticada na Nuvem</div>
                      <div className="text-stone-500 font-mono text-[11px] truncate">{firebaseUser.email}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="min-h-[38px] px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Terminar Sessão</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200 shrink-0">
                      <Cloud className="w-5 h-5" />
                    </div>
                    <div className="text-xs">
                      <div className="font-semibold text-stone-900">Sessão Local (Sem Sincronização na Nuvem)</div>
                      <div className="text-stone-600 text-[11px]">
                        Inicie sessão para sincronizar exames, notas e metas entre dispositivos.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="min-h-[38px] px-4 py-2 bg-emerald-850 hover:bg-emerald-900 text-white rounded-xl text-xs font-semibold transition cursor-pointer shrink-0"
                  >
                    Entrar na Conta
                  </button>
                </>
              )}
            </div>

            {/* Profile Card */}
            <div className="bg-white p-5 sm:p-7 rounded-2xl border border-stone-200 shadow-xs space-y-5">

              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-200">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-serif font-bold text-base shrink-0 ${
                    currentUser.role === 'admin'
                      ? 'bg-rose-950 text-amber-300'
                      : currentUser.role === 'teacher'
                      ? 'bg-amber-600 text-white'
                      : 'bg-emerald-850 text-amber-300'
                  }`}>
                    {currentUser.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif font-bold text-base text-stone-900 truncate">{currentUser.name}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 mt-0.5">
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase tracking-wide border ${
                        currentUser.role === 'admin'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : currentUser.role === 'teacher'
                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                          : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      }`}>
                        {currentUser.role === 'admin'
                          ? 'Administrador'
                          : currentUser.role === 'teacher'
                          ? 'Docente'
                          : 'Aluno Candidato'}
                      </span>
                      <span className="truncate">{currentUser.email}</span>
                    </div>
                  </div>
                </div>

                {currentUser.role === 'teacher' && isTeacherActive(currentUser) && (
                  <button
                    onClick={() => setActiveNav('teacher_panel')}
                    className="min-h-[38px] px-3.5 py-1.5 bg-emerald-850 hover:bg-emerald-900 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    Aceder ao Painel Docente
                  </button>
                )}

                {currentUser.role === 'admin' && adminSession && (
                  <button
                    onClick={() => setActiveNav('admin_panel')}
                    className="min-h-[38px] px-3.5 py-1.5 bg-rose-800 hover:bg-rose-900 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
                  >
                    Abrir Painel Admin
                  </button>
                )}
              </div>

              {currentUser.role === 'admin' ? (
                <div className="space-y-3 text-xs text-stone-700">
                  <div><strong className="text-stone-900">E-mail Autorizado:</strong> <span className="font-mono">{AUTHORIZED_ADMIN_EMAIL}</span></div>
                  <div><strong className="text-stone-900">Cargo:</strong> {(currentUser as AdminProfile).title}</div>
                  <p className="text-stone-500">Para gerir credenciais administrativas, utilize a aba Segurança no Painel Administrativo Central.</p>
                </div>
              ) : currentUser.role === 'teacher' ? (
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <span className="font-semibold text-stone-500 block">Instituição</span>
                      <span className="text-stone-900 font-medium text-sm">{(currentUser as TeacherProfile).institution}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-stone-500 block">Titulação / Cargo</span>
                      <span className="text-stone-900 font-medium text-sm">{(currentUser as TeacherProfile).titleOrRank || 'Docente'}</span>
                    </div>
                  </div>

                  <div>
                    <span className="font-semibold text-stone-500 block mb-1.5">Disciplinas Lecionadas</span>
                    <div className="flex flex-wrap gap-1.5">
                      {(currentUser as TeacherProfile).specialties.map(spec => (
                        <span key={spec} className="bg-stone-100 text-stone-800 px-2.5 py-1 rounded-lg font-medium border border-stone-200">
                          {spec}
                        </span>
                      ))}
                    </div>
                  </div>

                  {(currentUser as TeacherProfile).academicBio && (
                    <div>
                      <span className="font-semibold text-stone-500 block mb-1">Biografia Académica</span>
                      <p className="text-stone-700 leading-relaxed bg-stone-50 p-3 rounded-xl border border-stone-200">
                        {(currentUser as TeacherProfile).academicBio}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700">Nome Completo</label>
                    <input
                      type="text"
                      value={userTarget.name}
                      onChange={(e) => {
                        setUserTarget(prev => ({ ...prev, name: e.target.value }));
                        setCurrentUser(prev => ({ ...prev, name: e.target.value }));
                      }}
                      className="w-full min-h-[40px] text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700">Endereço de E-mail (Imutável)</label>
                    <input
                      type="email"
                      value={userTarget.email}
                      readOnly
                      disabled
                      className="w-full min-h-[40px] text-xs px-3 py-2 border border-stone-200 bg-stone-100 text-stone-500 rounded-xl cursor-not-allowed font-mono"
                    />
                    <p className="text-[11px] text-stone-500">
                      O e-mail e o perfil da conta são definidos na criação e não podem ser alterados aqui.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700">Universidade Alvo</label>
                    <select
                      value={userTarget.targetUniversity}
                      onChange={(e) => {
                        setUserTarget(prev => ({ ...prev, targetUniversity: e.target.value }));
                        setCurrentUser(prev => ({ ...prev, targetUniversity: e.target.value }));
                      }}
                      className="w-full min-h-[40px] text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                    >
                      {UNIVERSITIES.map(u => (
                        <option key={u.code} value={u.name}>{u.name} ({u.code})</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700">Curso Pretendido</label>
                    <input
                      type="text"
                      value={userTarget.targetCourse}
                      onChange={(e) => {
                        setUserTarget(prev => ({ ...prev, targetCourse: e.target.value }));
                        setCurrentUser(prev => ({ ...prev, targetCourse: e.target.value }));
                      }}
                      placeholder="Ex: Engenharia Informática, Medicina Geral, Direito..."
                      className="w-full min-h-[40px] text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-stone-700">Ano da Prova</label>
                      <input
                        type="number"
                        value={userTarget.targetYear}
                        onChange={(e) => {
                          const yr = Number(e.target.value);
                          setUserTarget(prev => ({ ...prev, targetYear: yr }));
                          setCurrentUser(prev => ({ ...prev, targetYear: yr }));
                        }}
                        className="w-full min-h-[40px] text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900 font-mono focus:outline-hidden focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-stone-700">Meta / Nota de Corte (0–20)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="10"
                        max="20"
                        value={userTarget.targetCutoffScore}
                        onChange={(e) => {
                          const cut = Number(e.target.value);
                          setUserTarget(prev => ({ ...prev, targetCutoffScore: cut }));
                          setCurrentUser(prev => ({ ...prev, targetCutoffScore: cut }));
                        }}
                        className="w-full min-h-[40px] text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900 font-mono focus:outline-hidden focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15"
                      />
                    </div>
                  </div>

                  {/* Disciplinas Inscritas para Avaliação */}
                  <div className="space-y-2.5 pt-3 border-t border-stone-200">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-stone-800">
                        Disciplinas em que está Inscrito
                      </label>
                      <span className="text-[11px] text-emerald-900 font-semibold bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 font-mono">
                        {myEnrolledSubjects.length} seleccionada(s)
                      </span>
                    </div>

                    <p className="text-xs text-stone-500">
                      Seleccione as disciplinas do seu exame de admissão para acompanhamento docente e avaliações:
                    </p>

                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {activeSubjectNames.map(sub => {
                        const isEnrolled = myEnrolledSubjects.includes(sub);
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => handleToggleStudentSubject(sub)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                              isEnrolled
                                ? 'bg-emerald-850 text-white border-emerald-850'
                                : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                            }`}
                          >
                            {isEnrolled && <CheckCircle2 className="w-3.5 h-3.5 text-amber-300" />}
                            <span>{sub}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {currentUser.role === 'student' && (
                <div className="pt-4 border-t border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-[11px] text-stone-500">
                    {isCloudSession
                      ? 'Sincronizado em tempo real com a sua conta na nuvem.'
                      : 'Os dados são guardados localmente no navegador.'}
                  </span>
                  <button
                    onClick={async () => {
                      if (isCloudSession && currentUser.role === 'student') {
                        await syncStudentProfileToCloud(currentUser as StudentProfile, bookmarkedIds);
                      }
                      showAppToast('Configurações do perfil guardadas com sucesso!', 'success');
                    }}
                    className="min-h-[40px] px-5 py-2 bg-emerald-850 hover:bg-emerald-900 text-white font-semibold text-xs rounded-xl transition cursor-pointer"
                  >
                    Salvar Alterações
                  </button>
                </div>
              )}

            </div>

          </div>
        )}

      </main>

      {/* Global Auth Modal: Entrar, Cadastro Exclusivo de Alunos, Convite Docente e Acesso Administrativo */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthInviteToken(undefined);
        }}
        currentUser={currentUser}
        initialMode={authModalMode}
        initialInviteToken={authInviteToken}
        invitations={cloudInvitations}
        onLogin={(account) => {
          setCurrentUser(account);
          const targetRoute = getDefaultRouteForAccount(
            account,
            account.role === 'admin' || Boolean(adminSession)
          );
          setActiveNav(targetRoute);
        }}
      />

      {/* Personalized Study Plan Modal */}
      <StudyPlanModal
        isOpen={studyPlanOpen}
        onClose={() => setStudyPlanOpen(false)}
        targetCourse={(currentUser as StudentProfile).targetCourse || userTarget.targetCourse || 'Engenharia Informática'}
        targetUniversity={(currentUser as StudentProfile).targetUniversity || userTarget.targetUniversity || 'UEM'}
        studyPlan={studyPlan}
        attempts={studentAttempts}
        onSavePlan={handleSaveStudyPlan}
      />

      {/* Global In-App Toast Notification */}
      {appToast && (
        <div
          role="status"
          className={`fixed top-20 right-4 z-50 max-w-sm px-4 py-3 rounded-2xl shadow-xl border flex items-center justify-between gap-3 ${
            appToast.type === 'error'
              ? 'bg-rose-800 text-white border-rose-900'
              : 'bg-emerald-850 text-white border-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-medium">
            {appToast.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-200 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span>{appToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setAppToast(null)}
            className="text-white/80 hover:text-white p-0.5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Confirm Clear Personal History Modal */}
      {confirmClearHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Limpar Histórico Pessoal
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Tem a certeza de que deseja remover os seus registos pessoais de simulados concluídos? Esta acção não afecta outros utilizadores.
              </p>
            </div>
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmClearHistory(false)}
                className="flex-1 min-h-[40px] py-2 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setAttempts(prev => prev.filter(att => att.studentId !== currentUser.id));
                  if (isCloudSession && firebaseUser) {
                    void clearStudentAttemptsInCloud(firebaseUser.uid);
                  }
                  setConfirmClearHistory(false);
                  showAppToast('Histórico pessoal de simulados limpo com sucesso.', 'success');
                }}
                className="flex-1 min-h-[40px] py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Confirmar Limpeza
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Deletion Confirmation Modal */}
      {confirmDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Confirmar Eliminação
              </h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Tem a certeza de que deseja eliminar {confirmDeleteModal.type === 'exam' ? 'o exame' : confirmDeleteModal.type === 'manual' ? 'o manual' : 'a vídeo aula'}:
              </p>
              <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 font-semibold text-xs text-stone-900">
                "{confirmDeleteModal.title}"
              </div>
              <p className="text-[11px] text-rose-700 font-medium">
                Esta acção removerá o conteúdo permanentemente da plataforma.
              </p>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDeleteModal(null)}
                className="flex-1 min-h-[40px] py-2 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmDeleteModal.type === 'exam') {
                    handleDeleteExam(confirmDeleteModal.id);
                  } else if (confirmDeleteModal.type === 'manual') {
                    handleDeleteStudyManual(confirmDeleteModal.id);
                  } else if (confirmDeleteModal.type === 'video') {
                    handleDeleteVideoLesson(confirmDeleteModal.id);
                  }
                  setConfirmDeleteModal(null);
                }}
                className="flex-1 min-h-[40px] py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: ESTUDANTE TIRA DÚVIDA COM PROFESSOR DA DISCIPLINA */}
      {/* ============================================================ */}
      {studentQuestionModalTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-start justify-between border-b border-stone-200 pb-3">
              <div>
                <span className="text-[11px] text-stone-500 uppercase tracking-wider font-semibold">Tira-Dúvidas Académico</span>
                <h3 className="font-serif font-bold text-lg text-stone-900">
                  Dúvida com {studentQuestionModalTeacher.teacher.name}
                </h3>
                <span className="text-xs text-emerald-800 font-semibold">
                  {studentQuestionModalTeacher.subject} · {studentQuestionModalTeacher.teacher.institution}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStudentQuestionModalTeacher(null)}
                className="text-stone-400 hover:text-stone-700 p-1 rounded-lg hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Past Messages with this teacher */}
            <div className="max-h-52 overflow-y-auto space-y-2.5 py-1 text-xs">
              {academicMessages.filter(
                m => m.studentId === currentUser.id && m.teacherId === studentQuestionModalTeacher.teacher.id
              ).length === 0 ? (
                <div className="text-center py-4 text-stone-500 text-xs">
                  Ainda não enviou mensagens a este docente. Escreva a sua dúvida pedagógica abaixo:
                </div>
              ) : (
                academicMessages
                  .filter(m => m.studentId === currentUser.id && m.teacherId === studentQuestionModalTeacher.teacher.id)
                  .map(msg => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.senderRole === 'student' ? 'items-end' : 'items-start'}`}
                    >
                      <div className="text-[10px] text-stone-500 mb-0.5 px-1">
                        {msg.senderRole === 'student' ? 'Você' : studentQuestionModalTeacher.teacher.name} · {msg.timestamp}
                      </div>
                      <div
                        className={`p-2.5 rounded-xl text-xs max-w-[85%] ${
                          msg.senderRole === 'student'
                            ? 'bg-emerald-850 text-white'
                            : 'bg-stone-100 text-stone-900 border border-stone-200'
                        }`}
                      >
                        {msg.message}
                      </div>
                    </div>
                  ))
              )}
            </div>

            <form onSubmit={handleSendStudentQuestion} className="space-y-3 pt-2 border-t border-stone-200">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-stone-800">Sua Dúvida Pedagógica *</label>
                <textarea
                  rows={3}
                  required
                  placeholder={`Escreva a sua dúvida sobre a prova ou exercício de ${studentQuestionModalTeacher.subject}...`}
                  value={studentQuestionText}
                  onChange={(e) => setStudentQuestionText(e.target.value)}
                  className="w-full text-xs p-3 border border-stone-300 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/15 resize-none"
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStudentQuestionModalTeacher(null)}
                  className="flex-1 min-h-[40px] py-2 border border-stone-300 text-stone-700 rounded-xl text-xs font-semibold hover:bg-stone-50 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!studentQuestionText.trim()}
                  className="flex-1 min-h-[40px] py-2 bg-emerald-850 hover:bg-emerald-900 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar para o Docente</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* 3. FOOTER INSTITUCIONAL */}
      {/* ============================================================ */}
      {!isFocusedQuiz && (
        <footer className="border-t border-stone-200 bg-white/90 backdrop-blur-md py-6 mt-12 text-stone-700 text-xs">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 w-full flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-center sm:text-left">
              <span className="font-serif font-bold text-emerald-900">Exame Master</span>
              <span className="text-stone-300">·</span>
              <span className="text-stone-500">Prepare-se hoje. Conquiste a sua vaga amanhã.</span>
            </div>

            <div className="text-[11px] text-stone-500 text-center sm:text-right">
              <span className="font-semibold text-stone-700">UEM · UP · UniLúrio · UniZambeze · UniPúnguè · UniRovuma · UJC · ISRI</span>
              <span className="block mt-0.5">Alinhado com as matrizes curriculares e editais de admissão universitária de Moçambique.</span>
            </div>
          </div>
        </footer>
      )}

      {/* ============================================================ */}
      {/* BARRA INFERIOR MÓVEL (Oculta em modos focados de exame) */}
      {/* ============================================================ */}
      {!isFocusedQuiz && (
        <nav
          aria-label="Navegação Móvel Inferior"
          className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 shadow-2xl md:hidden pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16 max-w-lg mx-auto items-center px-1">
            {(currentUser.role === 'admin'
              ? [
                  { id: 'admin_panel', label: 'Início', icon: ShieldCheck },
                  { id: 'materials', label: 'Estudar', icon: Film },
                  { id: 'exams', label: 'Exames', icon: BookOpen },
                  { id: 'analytics', label: 'Auditoria', icon: BarChart3 },
                  { id: 'profile', label: 'Perfil', icon: User },
                ]
              : currentUser.role === 'teacher'
              ? [
                  { id: 'dashboard', label: 'Início', icon: Compass },
                  { id: 'materials', label: 'Estudar', icon: Film },
                  { id: 'exams', label: 'Exames', icon: BookOpen },
                  { id: 'teacher_panel', label: 'Docente', icon: Award },
                  { id: 'profile', label: 'Perfil', icon: User },
                ]
              : [
                  { id: 'dashboard', label: 'Início', icon: Compass },
                  { id: 'materials', label: 'Estudar', icon: Film },
                  { id: 'exams', label: 'Exames', icon: BookOpen },
                  { id: 'analytics', label: 'Desempenho', icon: BarChart3 },
                  { id: 'profile', label: 'Perfil', icon: User },
                ]
            ).map(item => {
              const Icon = item.icon;
              const isActive = activeNav === item.id || (item.id === 'materials' && (activeNav === 'manuals' || activeNav === 'videos'));
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveNav(item.id as AppRoute)}
                  className={`flex flex-col items-center justify-center min-h-[52px] py-1 transition-all relative cursor-pointer ${
                    isActive ? 'text-emerald-900 font-bold' : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  {isActive && (
                    <span className="absolute top-0 left-3 right-3 h-1 bg-emerald-850 rounded-full" />
                  )}
                  <div className={`p-1.5 rounded-xl transition-transform ${isActive ? 'bg-emerald-100 text-emerald-900 scale-105' : 'text-stone-500'}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] tracking-tight truncate max-w-[64px]">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

    </div>
  );
}
