import React, { useState, useRef } from 'react';
import { 
  TeacherProfile, 
  StudentProfile,
  Exam, 
  StudyManual, 
  VideoLesson, 
  UploadedFileMeta, 
  Question,
  TeacherEvaluation,
  AcademicContactMessage,
  ExamAttemptRecord
} from '../types';
import { UNIVERSITIES, SUBJECTS } from '../data/mockData';
import {
  DEFAULT_TEACHER_PERMISSIONS,
  hasPermission,
  normalizeTeacherStatus,
  sanitizeSafeUrl,
} from '../services/rbac';
import { 
  BookOpen, 
  CheckCircle, 
  FileText, 
  Award, 
  Trash2, 
  Video, 
  AlertTriangle, 
  X, 
  UploadCloud, 
  File, 
  Film, 
  Download, 
  Check,
  GraduationCap,
  MessageSquare,
  Send,
  UserCheck,
  Star,
  Users,
  PlusCircle,
  LogOut,
  Edit,
  Lock
} from 'lucide-react';

interface TeacherDashboardProps {
  teacher: TeacherProfile;
  examsList: Exam[];
  studyManualsList: StudyManual[];
  videoLessonsList: VideoLesson[];
  subjectsList?: string[];
  registeredStudents?: StudentProfile[];
  evaluations?: TeacherEvaluation[];
  onAddEvaluation?: (ev: TeacherEvaluation) => void;
  onDeleteEvaluation?: (evalId: string) => void;
  academicMessages?: AcademicContactMessage[];
  onSendMessage?: (msg: AcademicContactMessage) => void;
  allAttempts?: ExamAttemptRecord[];
  onAddExam: (exam: Exam) => void;
  onUpdateExam?: (exam: Exam) => void;
  onDeleteExam: (examId: string) => void;
  onAddStudyManual: (manual: StudyManual) => void;
  onDeleteStudyManual: (manualId: string) => void;
  onAddVideoLesson: (video: VideoLesson) => void;
  onDeleteVideoLesson: (videoId: string) => void;
  onAddQuestionToExam?: (examId: string, question: Question) => void;
  onOpenSwitchRole: () => void;
  onLogout?: () => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  teacher,
  examsList,
  studyManualsList,
  videoLessonsList,
  subjectsList = SUBJECTS,
  registeredStudents = [],
  evaluations = [],
  onAddEvaluation,
  onDeleteEvaluation,
  academicMessages = [],
  onSendMessage,
  allAttempts = [],
  onAddExam,
  onUpdateExam,
  onDeleteExam,
  onAddStudyManual,
  onDeleteStudyManual,
  onAddVideoLesson,
  onDeleteVideoLesson,
  onAddQuestionToExam,
  onOpenSwitchRole,
  onLogout
}) => {
  const [activeTab, setActiveTab] = useState<'upload_hub' | 'questions' | 'students_evaluations' | 'exams' | 'manuals' | 'videos'>('students_evaluations');
  const [uploadCategory, setUploadCategory] = useState<'exam' | 'manual' | 'video'>('exam');

  const canPublishExams = hasPermission(teacher, 'publish_exams');
  const canManageQuestions = hasPermission(teacher, 'manage_questions');
  const canPublishManuals = hasPermission(teacher, 'publish_manuals');
  const canPublishVideos = hasPermission(teacher, 'publish_videos');
  const canEvaluateStudents = hasPermission(teacher, 'evaluate_students');

  // Confirmation modal state for deletions
  const [deleteModal, setDeleteModal] = useState<{
    type: 'exam' | 'manual' | 'video';
    id: string;
    title: string;
  } | null>(null);

  // Success & Error message toasts
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const showSuccess = (msg: string) => {
    setFeedbackError(null);
    setFeedbackSuccess(msg);
    setTimeout(() => setFeedbackSuccess(null), 4500);
  };
  const showError = (msg: string) => {
    setFeedbackSuccess(null);
    setFeedbackError(msg);
    setTimeout(() => setFeedbackError(null), 5000);
  };

  // -------------------------------------------------------------
  // REQUISITO: O professor só avalia ou tem contacto com os alunos inscritos na sua disciplina
  // -------------------------------------------------------------
  const enrolledStudents = registeredStudents.filter(student => {
    const subjects = student.enrolledSubjects && student.enrolledSubjects.length > 0
      ? student.enrolledSubjects
      : ['Matemática']; // fallback para compatibilidade
    return subjects.some(sub => teacher.specialties.includes(sub));
  });

  // Modal / Form state for evaluating a student
  const [evaluatingStudent, setEvaluatingStudent] = useState<StudentProfile | null>(null);
  const [evalScore, setEvalScore] = useState<number>(16.0);
  const [evalQualitative, setEvalQualitative] = useState<'Excelente' | 'Bom' | 'Suficiente' | 'Necessita Apoio' | 'Insuficiente'>('Bom');
  const [evalSubject, setEvalSubject] = useState<string>(teacher.specialties[0] || 'Matemática');
  const [evalComment, setEvalComment] = useState<string>('');
  const [evalAction, setEvalAction] = useState<string>('');

  // Drawer / Modal state for academic contact chat
  const [chatStudent, setChatStudent] = useState<StudentProfile | null>(null);
  const [chatMessageText, setChatMessageText] = useState<string>('');

  // -------------------------------------------------------------
  // SIMPLIFIED UPLOAD STATE (File + Tema + Disciplina)
  // -------------------------------------------------------------
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileObjectUrl, setFileObjectUrl] = useState<string | null>(null);
  const [contentTheme, setContentTheme] = useState('');
  const [contentSubject, setContentSubject] = useState(teacher.specialties[0] || 'Matemática');
  
  // Quick optional metadata for exams
  const [examUniCode, setExamUniCode] = useState<'UEM' | 'UP' | 'UniZambeze' | 'UJC' | 'UniLúrio' | 'ISRI'>('UEM');
  
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // -------------------------------------------------------------
  // TEACHER DATA ISOLATION (No teacher has access to another's content)
  // -------------------------------------------------------------
  const myExams = examsList.filter(ex => ex.authorId === teacher.id);
  const myManuals = studyManualsList.filter(m => m.authorId === teacher.id);
  const myVideos = videoLessonsList.filter(v => v.authorId === teacher.id);
  const myMessagesCount = academicMessages.filter(m => m.teacherId === teacher.id).length;

  // Question Bank state
  const [qExamId, setQExamId] = useState<string>(() => myExams[0]?.id || '');
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [qTopic, setQTopic] = useState('');
  const [qDifficulty, setQDifficulty] = useState<'Fácil' | 'Médio' | 'Difícil'>('Médio');
  const [qStatement, setQStatement] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qOptD, setQOptD] = useState('');
  const [qCorrect, setQCorrect] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [qExplanation, setQExplanation] = useState('');
  const [qStudyTip, setQStudyTip] = useState('');

  // Format file size helper
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Handle local file selection
  const processFile = (file: File) => {
    setSelectedFile(file);
    const objUrl = URL.createObjectURL(file);
    setFileObjectUrl(objUrl);

    // Auto-fill theme if empty from file name (cleaned)
    if (!contentTheme.trim()) {
      const cleanName = file.name
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      setContentTheme(cleanName);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setFileObjectUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // -------------------------------------------------------------
  // INSTANT PUBLISHING HANDLER (Zero tedious forms)
  // -------------------------------------------------------------
  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();

    if (uploadCategory === 'exam' && !canPublishExams) {
      showError('Permissão "Publicar Exames" desactivada pela administração.');
      return;
    }
    if (uploadCategory === 'manual' && !canPublishManuals) {
      showError('Permissão "Publicar Manuais" desactivada pela administração.');
      return;
    }
    if (uploadCategory === 'video' && !canPublishVideos) {
      showError('Permissão "Publicar Vídeo Aulas" desactivada pela administração.');
      return;
    }

    if (!contentTheme.trim()) {
      showError('Por favor, informe o tema antes de publicar.');
      return;
    }

    const todayStr = new Date().toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' });
    const fileMeta: UploadedFileMeta = {
      name: selectedFile ? selectedFile.name : `${contentTheme.replace(/\s+/g, '_')}.${uploadCategory === 'video' ? 'mp4' : 'pdf'}`,
      size: selectedFile ? formatFileSize(selectedFile.size) : '4.5 MB',
      type: selectedFile ? selectedFile.type : (uploadCategory === 'video' ? 'video/mp4' : 'application/pdf'),
      url: fileObjectUrl || (uploadCategory === 'video' ? 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4' : undefined),
      uploadedAt: todayStr
    };

    if (uploadCategory === 'exam') {
      const uniObj = UNIVERSITIES.find(u => u.code === examUniCode) || UNIVERSITIES[0];
      const newExam: Exam = {
        id: `exam-upld-${Date.now()}`,
        title: contentTheme.trim(),
        university: uniObj.name,
        universityCode: examUniCode,
        subject: contentSubject,
        year: new Date().getFullYear(),
        durationMinutes: 120,
        totalQuestions: 0,
        passingScoreSuggestion: 14.0,
        description: `Prova oficial introduzida pelo docente ${teacher.name} (${teacher.institution}). Ficheiro original digitalizado disponível para consulta e resolução.`,
        questions: [],
        fileMeta,
        fileUrl: fileMeta.url,
        authorId: teacher.id,
        authorName: teacher.name,
        authorInstitution: teacher.institution,
        authorEmail: teacher.email
      };

      onAddExam(newExam);
      showSuccess(`Exame "${newExam.title}" publicado com sucesso!`);
      setActiveTab('exams');
    } else if (uploadCategory === 'manual') {
      const newManual: StudyManual = {
        id: `man-upld-${Date.now()}`,
        title: contentTheme.trim(),
        subject: contentSubject,
        universityFocus: 'UEM, UP e Universidades Públicas',
        readTimeMinutes: 25,
        authorId: teacher.id,
        authorName: teacher.name,
        authorInstitution: teacher.institution,
        authorEmail: teacher.email,
        chapters: [
          {
            title: `Capítulo 1: ${contentTheme.trim()}`,
            content: [
              `Manual didático oficial disponibilizado pelo docente ${teacher.name} para aprofundamento e consolidação de ${contentSubject}.`,
              `O arquivo completo anexado contém os tópicos programáticos, exercícios comentados e sínteses teóricas preparatórias para os exames de admissão.`
            ],
            tips: 'Consulte o documento completo anexado para dominar os modelos de questões mais frequentes da comissão examinadora.'
          }
        ],
        fileMeta,
        fileUrl: fileMeta.url
      };

      onAddStudyManual(newManual);
      showSuccess(`Manual "${newManual.title}" publicado com sucesso!`);
      setActiveTab('manuals');
    } else if (uploadCategory === 'video') {
      const newVideo: VideoLesson = {
        id: `vid-upld-${Date.now()}`,
        title: contentTheme.trim(),
        subject: contentSubject,
        instructor: teacher.name,
        institution: teacher.institution,
        authorId: teacher.id,
        authorName: teacher.name,
        authorInstitution: teacher.institution,
        authorEmail: teacher.email,
        duration: '30:00',
        description: `Aula em vídeo carregada pelo docente ${teacher.name}. Explicação detalhada do tema ${contentTheme.trim()} com resolução de exercícios práticos.`,
        videoUrl: fileMeta.url || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        topicsCovered: [contentSubject, contentTheme.trim(), 'Resolução de Exercícios'],
        chapters: [
          { time: '00:00', label: 'Introdução e Teoria' },
          { time: '10:00', label: 'Resolução Prática' },
          { time: '22:00', label: 'Dicas de Admissão' }
        ],
        fileMeta
      };

      onAddVideoLesson(newVideo);
      showSuccess(`Vídeo aula "${newVideo.title}" publicada com sucesso!`);
      setActiveTab('videos');
    }

    // Reset upload state
    clearSelectedFile();
    setContentTheme('');
  };

  // -------------------------------------------------------------
  // CONFIRM DELETION HANDLER
  // -------------------------------------------------------------
  const executeDelete = () => {
    if (!deleteModal) return;

    if (deleteModal.type === 'exam') {
      const target = examsList.find(e => e.id === deleteModal.id);
      if (target && target.authorId && target.authorId !== teacher.id) {
        showError('Acesso restrito: Você não tem permissão para eliminar exames publicados por outros docentes.');
        setDeleteModal(null);
        return;
      }
      onDeleteExam(deleteModal.id);
      showSuccess(`Exame "${deleteModal.title}" eliminado com sucesso.`);
    } else if (deleteModal.type === 'manual') {
      const target = studyManualsList.find(m => m.id === deleteModal.id);
      if (target && target.authorId && target.authorId !== teacher.id) {
        showError('Acesso restrito: Você não tem permissão para eliminar manuais de outros docentes.');
        setDeleteModal(null);
        return;
      }
      onDeleteStudyManual(deleteModal.id);
      showSuccess(`Manual "${deleteModal.title}" eliminado com sucesso.`);
    } else if (deleteModal.type === 'video') {
      const target = videoLessonsList.find(v => v.id === deleteModal.id);
      if (target && target.authorId && target.authorId !== teacher.id) {
        showError('Acesso restrito: Você não tem permissão para eliminar vídeos de outros docentes.');
        setDeleteModal(null);
        return;
      }
      onDeleteVideoLesson(deleteModal.id);
      showSuccess(`Vídeo aula "${deleteModal.title}" eliminada com sucesso.`);
    }

    setDeleteModal(null);
  };

  // -------------------------------------------------------------
  // EVALUATION HANDLER (Only for students in teacher's subject)
  // -------------------------------------------------------------
  const handleSaveEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluatingStudent) return;
    if (!evalComment.trim()) {
      showError('Por favor preencha o parecer pedagógico da avaliação.');
      return;
    }

    const todayStr = new Date().toLocaleDateString('pt-MZ', { day: '2-digit', month: 'short', year: 'numeric' });
    const newEval: TeacherEvaluation = {
      id: `eval-${Date.now()}`,
      teacherId: teacher.id,
      teacherName: teacher.name,
      teacherInstitution: teacher.institution,
      studentId: evaluatingStudent.id,
      studentName: evaluatingStudent.name,
      subject: evalSubject,
      date: todayStr,
      scoreValores: Number(evalScore),
      qualitativeAssessment: evalQualitative,
      feedbackComment: evalComment.trim(),
      suggestedAction: evalAction.trim() || 'Continuar praticando provas anteriores.'
    };

    if (onAddEvaluation) {
      onAddEvaluation(newEval);
    }
    showSuccess(`Avaliação de ${evalSubject} lançada com sucesso para ${evaluatingStudent.name}!`);
    setEvaluatingStudent(null);
    setEvalComment('');
    setEvalAction('');
  };

  // -------------------------------------------------------------
  // ACADEMIC CONTACT / CHAT HANDLER (Only for students in teacher's subject)
  // -------------------------------------------------------------
  const handleSendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatStudent || !chatMessageText.trim()) return;

    const matchedSubject = teacher.specialties.find(s => (chatStudent.enrolledSubjects || ['Matemática']).includes(s)) || teacher.specialties[0];
    const newMsg: AcademicContactMessage = {
      id: `msg-${Date.now()}`,
      subject: matchedSubject,
      studentId: chatStudent.id,
      studentName: chatStudent.name,
      teacherId: teacher.id,
      teacherName: teacher.name,
      senderId: teacher.id,
      senderRole: 'teacher',
      message: chatMessageText.trim(),
      timestamp: 'Hoje às ' + new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
    };

    if (onSendMessage) {
      onSendMessage(newMsg);
    }
    setChatMessageText('');
  };

  // -------------------------------------------------------------
  // QUESTION BANK HANDLERS
  // -------------------------------------------------------------
  const effectiveQuestionExam = myExams.find(e => e.id === qExamId) || myExams[0];

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageQuestions) {
      showError('Permissão "Gerir Perguntas" desactivada pela administração.');
      return;
    }
    if (!effectiveQuestionExam) {
      showError('Crie ou carregue primeiro um exame próprio para associar questões.');
      return;
    }
    if (!qStatement.trim() || !qOptA.trim() || !qOptB.trim() || !qOptC.trim() || !qOptD.trim()) {
      showError('Preencha o enunciado e as 4 alternativas (A, B, C e D).');
      return;
    }

    const questionObj: Question = {
      id: editingQuestionId || `q-${teacher.id}-${Date.now()}`,
      examId: effectiveQuestionExam.id,
      university: effectiveQuestionExam.university,
      subject: effectiveQuestionExam.subject,
      year: effectiveQuestionExam.year,
      topic: qTopic.trim() || 'Tópico Geral',
      difficulty: qDifficulty,
      statement: qStatement.trim(),
      options: [
        { key: 'A', text: qOptA.trim() },
        { key: 'B', text: qOptB.trim() },
        { key: 'C', text: qOptC.trim() },
        { key: 'D', text: qOptD.trim() },
      ],
      correctOption: qCorrect,
      explanation: {
        summary: qExplanation.trim() || 'Resolução comentada pelo docente.',
        steps: qExplanation.trim() ? [qExplanation.trim()] : ['Resolução comentada pelo docente.'],
        keyFormulaOrConcept: qStudyTip.trim() || undefined,
      },
    };

    if (editingQuestionId && onUpdateExam) {
      const updatedQuestions = effectiveQuestionExam.questions.map(q =>
        q.id === editingQuestionId ? questionObj : q
      );
      onUpdateExam({
        ...effectiveQuestionExam,
        totalQuestions: updatedQuestions.length,
        questions: updatedQuestions,
      });
      showSuccess('Questão actualizada com sucesso!');
    } else if (onAddQuestionToExam) {
      onAddQuestionToExam(effectiveQuestionExam.id, questionObj);
      showSuccess('Nova questão adicionada ao exame!');
    }

    setEditingQuestionId(null);
    setQTopic('');
    setQStatement('');
    setQOptA('');
    setQOptB('');
    setQOptC('');
    setQOptD('');
    setQExplanation('');
    setQStudyTip('');
  };

  const handleDeleteQuestion = (exam: Exam, questionId: string) => {
    if (!onUpdateExam || !canManageQuestions) return;
    const updatedQuestions = exam.questions.filter(q => q.id !== questionId);
    onUpdateExam({
      ...exam,
      totalQuestions: updatedQuestions.length,
      questions: updatedQuestions,
    });
    showSuccess('Questão removida do exame.');
  };

  // -------------------------------------------------------------
  // REQUISITO 5: Apenas role teacher e status ACTIVE podem aceder ao painel
  // -------------------------------------------------------------
  const normalizedStatus = normalizeTeacherStatus(teacher.status);
  const isAuthorized = normalizedStatus === 'ACTIVE';

  if (!isAuthorized) {
    return (
      <div className="bg-white rounded-2xl p-6 sm:p-10 border border-stone-200 shadow-sm max-w-2xl mx-auto space-y-6 text-center animate-fade-in">
        <div
          className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto border ${
            normalizedStatus === 'SUSPENDED'
              ? 'bg-amber-50 text-amber-700 border-amber-200'
              : normalizedStatus === 'REVOKED'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border bg-stone-100 text-stone-700 border-stone-200">
            Estado da Conta: {normalizedStatus}
          </div>

          <h2 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900">
            {normalizedStatus === 'SUSPENDED'
              ? 'Conta Docente Suspensa'
              : normalizedStatus === 'REVOKED'
              ? 'Autorização Docente Revogada'
              : 'Acesso Docente Não Ativado'}
          </h2>

          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed max-w-lg mx-auto">
            {normalizedStatus === 'SUSPENDED'
              ? `O seu acesso às funcionalidades de elaboração de testes, exames e correcções foi temporariamente suspenso pela administração.${teacher.suspensionReason ? ` Motivo: "${teacher.suspensionReason}"` : ''}`
              : normalizedStatus === 'REVOKED'
              ? 'As suas credenciais de docente foram revogadas pela administração do Exame Master. Todas as funcionalidades foram bloqueadas.'
              : 'A sua conta docente ainda não foi ativada com um token de convite válido emitido pela administração.'}
          </p>
        </div>

        <div className="p-4 bg-stone-50 rounded-xl border border-stone-200 text-xs text-stone-600 space-y-1 text-left">
          <div className="font-bold text-stone-900">Docente: {teacher.name} ({teacher.email})</div>
          <div>Instituição: {teacher.institution}</div>
          <div>
            Suporte administrativo:{' '}
            <span className="font-mono text-emerald-900 font-bold">admin@examemaster.co.mz</span>
          </div>
        </div>

        <div className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={onOpenSwitchRole}
            className="px-6 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold transition shadow-sm cursor-pointer"
          >
            Alternar Conta / Acesso
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Feedback Toast Notifications */}
      {feedbackSuccess && (
        <div className="bg-emerald-850 text-white px-4 py-3 rounded-xl border border-emerald-700 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <CheckCircle className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="text-xs sm:text-sm font-medium">{feedbackSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackSuccess(null)}
            className="text-emerald-200 hover:text-white p-1 cursor-pointer"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {feedbackError && (
        <div className="bg-rose-900 text-white px-4 py-3 rounded-xl border border-rose-700 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-200 shrink-0" />
            <span className="text-xs sm:text-sm font-medium">{feedbackError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            className="text-rose-200 hover:text-white p-1 cursor-pointer"
            aria-label="Fechar erro"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Teacher Institutional Header */}
      <div className="bg-emerald-850 text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-emerald-900">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center space-x-1.5 bg-amber-400/20 text-amber-300 font-semibold px-3 py-1 rounded-full border border-amber-400/30">
                <Award className="w-3.5 h-3.5 text-amber-300" />
                <span>Docente Autorizado</span>
              </span>
              <span className="text-emerald-200">{teacher.institution}</span>
              <span className="text-emerald-600">·</span>
              <span className="text-emerald-200 font-mono text-[11px]">{teacher.email}</span>
            </div>

            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {teacher.name}
            </h1>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-emerald-200 mr-1">Disciplinas atribuídas:</span>
              {teacher.specialties.map((spec) => (
                <span
                  key={spec}
                  className="bg-emerald-950/70 text-amber-200 px-2.5 py-0.5 rounded-full font-medium border border-emerald-700"
                >
                  {spec}
                </span>
              ))}
              <span className="text-emerald-200 ml-2 font-mono text-[11px]">
                {(teacher.permissions || DEFAULT_TEACHER_PERMISSIONS).length} permissões activas
              </span>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setUploadCategory('exam');
                setActiveTab('upload_hub');
              }}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-stone-900 rounded-xl text-xs font-bold transition shadow-sm flex items-center space-x-1.5 cursor-pointer"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Publicar Conteúdo</span>
            </button>

            <button
              type="button"
              onClick={onLogout || onOpenSwitchRole}
              className="px-3.5 py-2.5 bg-emerald-950/60 hover:bg-rose-800 text-white border border-emerald-700 rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Terminar Sessão</span>
            </button>
          </div>
        </div>
      </div>

      {/* Unified KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Alunos na Disciplina
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-950 mt-1">
              {enrolledStudents.length}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Meus Exames
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-950 mt-1">
              {myExams.length}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Manuais & Vídeos
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-950 mt-1">
              {myManuals.length + myVideos.length}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-stone-100 text-stone-700 border border-stone-200 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200 shadow-2xs flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Mensagens Académicas
            </div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-950 mt-1">
              {myMessagesCount}
            </div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Navigation Pill Tabs */}
      <div className="bg-white p-1.5 rounded-2xl border border-stone-200 shadow-2xs overflow-x-auto no-scrollbar">
        <nav className="flex items-center space-x-1 text-xs font-semibold min-w-max">
          {[
            { id: 'students_evaluations', label: `Alunos & Avaliações (${enrolledStudents.length})`, icon: GraduationCap },
            { id: 'upload_hub', label: 'Carregar Conteúdo', icon: UploadCloud },
            { id: 'questions', label: 'Banco de Questões', icon: PlusCircle },
            { id: 'exams', label: `Meus Exames (${myExams.length})`, icon: FileText },
            { id: 'manuals', label: `Meus Manuais (${myManuals.length})`, icon: BookOpen },
            { id: 'videos', label: `Vídeo Aulas (${myVideos.length})`, icon: Video },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2.5 rounded-xl flex items-center space-x-2 transition whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-850 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-100'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-amber-300' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* ============================================================ */}
      {/* 0. ALUNOS DA MINHA DISCIPLINA & AVALIAÇÕES */}
      {/* ============================================================ */}
      {activeTab === 'students_evaluations' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
                Turma da Disciplina
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
                Estudantes em {teacher.specialties.join(' & ')} ({enrolledStudents.length})
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Acompanhamento pedagógico, lançamento de avaliações e canal directo de dúvidas.
              </p>
            </div>

            <div className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-full text-xs font-semibold self-start sm:self-auto">
              <UserCheck className="w-3.5 h-3.5" />
              <span>{enrolledStudents.length} Elegíveis</span>
            </div>
          </div>

          {enrolledStudents.length === 0 ? (
            <div className="bg-white p-8 sm:p-10 rounded-2xl border border-stone-200 shadow-2xs text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto border border-stone-200">
                <GraduationCap className="w-6 h-6" />
              </div>
              <h3 className="font-serif font-bold text-base text-stone-900">
                Nenhum aluno inscrito em {teacher.specialties.join(', ')}
              </h3>
              <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                Quando novos estudantes se inscreverem em {teacher.specialties.join(', ')}, aparecerão automaticamente aqui para acompanhamento e avaliação.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {enrolledStudents.map((student) => {
                const commonSubjects = teacher.specialties.filter((s) =>
                  (student.enrolledSubjects || ['Matemática']).includes(s)
                );
                const studentAttemptsInSubject = allAttempts.filter(
                  (att) => att.studentId === student.id && teacher.specialties.includes(att.subject)
                );
                const studentEvaluations = evaluations.filter(
                  (ev) => ev.teacherId === teacher.id && ev.studentId === student.id
                );
                const studentMessages = academicMessages.filter(
                  (msg) => msg.teacherId === teacher.id && msg.studentId === student.id
                );

                const avgScore =
                  studentAttemptsInSubject.length > 0
                    ? (
                        studentAttemptsInSubject.reduce((acc, curr) => acc + curr.score, 0) /
                        studentAttemptsInSubject.length
                      ).toFixed(1)
                    : null;

                return (
                  <div
                    key={student.id}
                    className="bg-white rounded-2xl border border-stone-200 shadow-2xs p-5 space-y-4"
                  >
                    {/* Student Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-4">
                      <div className="flex items-start space-x-3">
                        <div className="w-11 h-11 rounded-xl bg-emerald-850 text-amber-300 font-serif font-bold text-base flex items-center justify-center shrink-0">
                          {student.name.charAt(0)}
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-serif font-bold text-base sm:text-lg text-stone-900">
                              {student.name}
                            </h3>
                            <span className="bg-emerald-50 text-emerald-900 border border-emerald-200 text-[11px] font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1">
                              <Check className="w-3 h-3" />
                              <span>{commonSubjects.join(', ')}</span>
                            </span>
                          </div>

                          <div className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                            <span>
                              Alvo: <strong className="text-stone-700 font-semibold">{student.targetUniversity}</strong> ({student.targetCourse})
                            </span>
                            <span>·</span>
                            <span>
                              {student.secondarySchool || 'ESG'} ({student.province || 'Moçambique'})
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Fast Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={!canEvaluateStudents}
                          onClick={() => {
                            setEvaluatingStudent(student);
                            setEvalSubject(commonSubjects[0] || teacher.specialties[0]);
                            setEvalScore(15.0);
                            setEvalQualitative('Bom');
                            setEvalComment('');
                            setEvalAction('');
                          }}
                          className="px-4 py-2 bg-emerald-850 hover:bg-emerald-950 disabled:opacity-40 text-white rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 text-amber-300" />
                          <span>{canEvaluateStudents ? 'Lançar Avaliação' : 'Bloqueado'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setChatStudent(student);
                            setChatMessageText('');
                          }}
                          className="px-4 py-2 bg-stone-50 hover:bg-stone-100 text-stone-800 rounded-xl text-xs font-semibold transition border border-stone-200 flex items-center space-x-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-emerald-800" />
                          <span>Mensagens</span>
                          {studentMessages.length > 0 && (
                            <span className="bg-emerald-850 text-amber-300 text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold">
                              {studentMessages.length}
                            </span>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Stats & Diagnostic in Teacher's Subject */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-0.5">
                        <span className="text-stone-500 text-[11px] block">Simulados na Disciplina</span>
                        <div className="font-mono font-bold text-base text-stone-900 tabular-nums">
                          {studentAttemptsInSubject.length}{' '}
                          <span className="text-xs font-sans font-normal text-stone-500">realizados</span>
                        </div>
                      </div>

                      <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-0.5">
                        <span className="text-stone-500 text-[11px] block">Média em {commonSubjects.join(', ')}</span>
                        <div className="font-mono font-bold text-base text-emerald-900 tabular-nums">
                          {avgScore ? `${avgScore} / 20` : 'Sem simulados'}
                        </div>
                      </div>

                      <div className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-0.5">
                        <span className="text-stone-500 text-[11px] block">Contacto do Aluno</span>
                        <div className="text-xs font-medium text-stone-800 truncate">{student.email}</div>
                        <span className="text-[11px] text-stone-500 font-mono">
                          {student.phone || 'Sem telefone registado'}
                        </span>
                      </div>
                    </div>

                    {/* History of Teacher Evaluations for this Student */}
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center space-x-1.5">
                          <Award className="w-3.5 h-3.5 text-emerald-800" />
                          <span>Avaliações Registadas ({studentEvaluations.length})</span>
                        </h4>
                        <span className="text-[11px] text-stone-400">Visível para o aluno</span>
                      </div>

                      {studentEvaluations.length === 0 ? (
                        <div className="p-3.5 bg-stone-50 rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-500">
                          Nenhuma avaliação emitida ainda. Utilize "Lançar Avaliação" para registar nota e parecer.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {studentEvaluations.map((ev) => (
                            <div
                              key={ev.id}
                              className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-1.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center space-x-2">
                                  <span className="font-mono font-bold text-emerald-950 tabular-nums text-sm">
                                    {ev.scoreValores} / 20
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                      ev.qualitativeAssessment === 'Excelente' || ev.qualitativeAssessment === 'Bom'
                                        ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                                        : ev.qualitativeAssessment === 'Suficiente'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : 'bg-rose-50 text-rose-800 border-rose-200'
                                    }`}
                                  >
                                    {ev.qualitativeAssessment}
                                  </span>
                                  <span className="text-[11px] text-stone-500">· {ev.subject}</span>
                                </div>

                                <div className="flex items-center space-x-2">
                                  <span className="text-[11px] text-stone-400 font-mono">{ev.date}</span>
                                  {onDeleteEvaluation && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteEvaluation(ev.id)}
                                      className="text-stone-400 hover:text-rose-700 p-1 rounded hover:bg-rose-50 cursor-pointer"
                                      title="Remover avaliação"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <p className="text-stone-700 leading-relaxed">
                                <strong className="text-stone-900 font-semibold">Parecer:</strong> {ev.feedbackComment}
                              </p>

                              {ev.suggestedAction && (
                                <div className="p-2 bg-white border border-stone-200 rounded-lg text-stone-700 text-[11px] flex items-center space-x-1.5">
                                  <CheckCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                  <span>
                                    <strong className="text-stone-900">Recomendação:</strong> {ev.suggestedAction}
                                  </span>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 1. UPLOAD HUB: CARREGAMENTO RÁPIDO */}
      {/* ============================================================ */}
      {activeTab === 'upload_hub' && (
        <div className="bg-white p-5 sm:p-7 rounded-2xl border border-stone-200 shadow-2xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 pb-4">
            <div>
              <div className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
                Publicação Directa
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
                Carregar Arquivo de Conteúdo
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Anexe o ficheiro (PDF ou vídeo), defina o tema e seleccione a disciplina.
              </p>
            </div>

            <div className="inline-flex p-1 bg-stone-100 rounded-xl border border-stone-200 space-x-1 text-xs shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setUploadCategory('exam')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition flex items-center space-x-1.5 cursor-pointer ${
                  uploadCategory === 'exam'
                    ? 'bg-emerald-850 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Exame</span>
              </button>

              <button
                type="button"
                onClick={() => setUploadCategory('manual')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition flex items-center space-x-1.5 cursor-pointer ${
                  uploadCategory === 'manual'
                    ? 'bg-emerald-850 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Manual</span>
              </button>

              <button
                type="button"
                onClick={() => setUploadCategory('video')}
                className={`px-3.5 py-2 rounded-lg font-semibold transition flex items-center space-x-1.5 cursor-pointer ${
                  uploadCategory === 'video'
                    ? 'bg-emerald-850 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Vídeo Aula</span>
              </button>
            </div>
          </div>

          <form onSubmit={handlePublish} className="space-y-5">
            {/* STEP 1: DRAG & DROP FILE ZONE */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-stone-800 flex items-center justify-between">
                <span>
                  1. Ficheiro{' '}
                  {uploadCategory === 'exam'
                    ? 'do Exame (PDF ou Documento)'
                    : uploadCategory === 'manual'
                    ? 'do Manual (PDF ou Documento)'
                    : 'da Vídeo Aula (MP4 ou WebM)'}{' '}
                  *
                </span>
                <span className="text-[11px] font-normal text-stone-500">
                  {uploadCategory === 'video' ? 'MP4, WebM, MKV' : 'PDF, DOCX, TXT, Imagens'}
                </span>
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept={uploadCategory === 'video' ? 'video/*' : '.pdf,.docx,.doc,.txt,image/*'}
                onChange={handleFileInputChange}
                className="hidden"
              />

              {!selectedFile ? (
                <div
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition ${
                    isDragging
                      ? 'border-emerald-700 bg-emerald-50'
                      : 'border-stone-300 hover:border-emerald-700 bg-stone-50 hover:bg-stone-100/60'
                  }`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center mx-auto mb-3">
                    <UploadCloud className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-stone-900 text-sm">
                    Clique para seleccionar ou arraste o ficheiro aqui
                  </h4>
                  <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
                    {uploadCategory === 'exam' && 'Anexe o enunciado oficial digitalizado da universidade.'}
                    {uploadCategory === 'manual' && 'Anexe a apostila, resumo ou guia teórico em PDF.'}
                    {uploadCategory === 'video' && 'Anexe a gravação em vídeo da resolução comentada.'}
                  </p>
                </div>
              ) : (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3">
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-850 text-amber-300 flex items-center justify-center shrink-0">
                      {uploadCategory === 'video' ? <Film className="w-5 h-5" /> : <File className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-xs sm:text-sm text-stone-900 truncate">
                        {selectedFile.name}
                      </div>
                      <div className="text-[11px] text-stone-600 flex items-center space-x-2">
                        <span className="font-mono">{formatFileSize(selectedFile.size)}</span>
                        <span>·</span>
                        <span className="text-emerald-800 font-semibold flex items-center space-x-1">
                          <Check className="w-3 h-3" />
                          <span>Pronto para publicar</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="p-2 text-stone-500 hover:text-rose-700 rounded-lg hover:bg-white transition cursor-pointer"
                    title="Remover ficheiro"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {/* STEP 2 & 3: TEMA E DISCIPLINA */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">
                  2. Tema {uploadCategory === 'exam' ? 'do Exame' : uploadCategory === 'manual' ? 'do Manual' : 'da Vídeo Aula'} *
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    uploadCategory === 'exam'
                      ? 'Ex: Exame de Admissão de Matemática UEM 2026'
                      : uploadCategory === 'manual'
                      ? 'Ex: Manual de Ondas, Óptica e Electricidade'
                      : 'Ex: Resolução Comentada de Geometria Espacial'
                  }
                  value={contentTheme}
                  onChange={(e) => setContentTheme(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-700 bg-white text-stone-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">3. Disciplina *</label>
                <select
                  value={contentSubject}
                  onChange={(e) => setContentSubject(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl bg-white text-stone-900 focus:outline-hidden focus:border-emerald-700 font-medium"
                >
                  {subjectsList.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {uploadCategory === 'exam' && (
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <span className="text-stone-700 font-semibold">Universidade de Destino:</span>
                <select
                  value={examUniCode}
                  onChange={(e) => setExamUniCode(e.target.value as any)}
                  className="text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                >
                  {UNIVERSITIES.map((u) => (
                    <option key={u.code} value={u.code}>
                      {u.code} - {u.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-stone-100">
              <span className="text-[11px] text-stone-500">
                O conteúdo ficará disponível para os estudantes na respectiva secção.
              </span>

              <button
                type="submit"
                className="px-6 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center space-x-2 shadow-sm cursor-pointer"
              >
                <CheckCircle className="w-4 h-4 text-amber-300" />
                <span>
                  {uploadCategory === 'exam'
                    ? 'Publicar Exame'
                    : uploadCategory === 'manual'
                    ? 'Publicar Manual'
                    : 'Publicar Vídeo Aula'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================ */}
      {/* 1B. BANCO DE QUESTÕES (CRIAR & EDITAR PERGUNTAS PRÓPRIAS) */}
      {/* ============================================================ */}
      {activeTab === 'questions' && (
        <div className="space-y-5">
          {!canManageQuestions ? (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center space-y-2">
              <Lock className="w-6 h-6 text-amber-700 mx-auto" />
              <h3 className="font-serif font-bold text-base text-stone-900">Permissão Desactivada</h3>
              <p className="text-xs text-stone-600">
                A administração desactivou temporariamente a permissão de gerir questões para a sua conta.
              </p>
            </div>
          ) : myExams.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-stone-200 text-center space-y-3">
              <FileText className="w-8 h-8 text-stone-400 mx-auto" />
              <h3 className="font-serif font-bold text-base text-stone-900">
                Crie primeiro um exame para adicionar questões
              </h3>
              <p className="text-xs text-stone-500">
                Cada questão interactiva pertence a um exame oficial criado por si.
              </p>
              <button
                type="button"
                onClick={() => {
                  setUploadCategory('exam');
                  setActiveTab('upload_hub');
                }}
                className="px-5 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold cursor-pointer"
              >
                Criar Novo Exame
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form
                onSubmit={handleSaveQuestion}
                className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4"
              >
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <h3 className="font-serif font-bold text-lg text-stone-900">
                    {editingQuestionId ? 'Editar Questão' : 'Nova Questão de Exame'}
                  </h3>
                  {editingQuestionId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestionId(null);
                        setQStatement('');
                        setQTopic('');
                        setQOptA('');
                        setQOptB('');
                        setQOptC('');
                        setQOptD('');
                        setQExplanation('');
                      }}
                      className="text-xs text-stone-500 hover:text-stone-900 underline cursor-pointer"
                    >
                      Cancelar Edição
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">Exame Destino *</label>
                  <select
                    value={effectiveQuestionExam?.id || ''}
                    onChange={(e) => setQExamId(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  >
                    {myExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} ({ex.subject} · {ex.universityCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Tópico *</label>
                    <input
                      type="text"
                      required
                      placeholder="Ex: Funções Logarítmicas"
                      value={qTopic}
                      onChange={(e) => setQTopic(e.target.value)}
                      className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Dificuldade</label>
                    <select
                      value={qDifficulty}
                      onChange={(e) => setQDifficulty(e.target.value as 'Fácil' | 'Médio' | 'Difícil')}
                      className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                    >
                      <option value="Fácil">Fácil</option>
                      <option value="Médio">Médio</option>
                      <option value="Difícil">Difícil</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">Enunciado da Questão *</label>
                  <textarea
                    rows={3}
                    required
                    value={qStatement}
                    onChange={(e) => setQStatement(e.target.value)}
                    placeholder="Escreva o enunciado completo da questão..."
                    className="w-full text-xs p-3 border border-stone-300 rounded-xl resize-none text-stone-900 font-serif"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Opção A *"
                    value={qOptA}
                    onChange={(e) => setQOptA(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Opção B *"
                    value={qOptB}
                    onChange={(e) => setQOptB(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Opção C *"
                    value={qOptC}
                    onChange={(e) => setQOptC(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Opção D *"
                    value={qOptD}
                    onChange={(e) => setQOptD(e.target.value)}
                    className="text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Alternativa Correcta *</label>
                    <select
                      value={qCorrect}
                      onChange={(e) => setQCorrect(e.target.value as 'A' | 'B' | 'C' | 'D')}
                      className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white font-semibold text-stone-900"
                    >
                      <option value="A">Alternativa A</option>
                      <option value="B">Alternativa B</option>
                      <option value="C">Alternativa C</option>
                      <option value="D">Alternativa D</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-stone-800">Dica Rápida (Opcional)</label>
                    <input
                      type="text"
                      value={qStudyTip}
                      onChange={(e) => setQStudyTip(e.target.value)}
                      placeholder="Ex: Rever regra do produto"
                      className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">Resolução Comentada</label>
                  <textarea
                    rows={2}
                    value={qExplanation}
                    onChange={(e) => setQExplanation(e.target.value)}
                    placeholder="Explique passo a passo por que a opção está correcta..."
                    className="w-full text-xs p-3 border border-stone-300 rounded-xl resize-none text-stone-900"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold shadow-sm cursor-pointer"
                >
                  {editingQuestionId ? 'Guardar Alterações da Questão' : 'Adicionar Questão ao Exame'}
                </button>
              </form>

              <div className="bg-white p-5 sm:p-6 rounded-2xl border border-stone-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <h3 className="font-serif font-bold text-lg text-stone-900">
                    Questões em "{effectiveQuestionExam?.title}" ({effectiveQuestionExam?.questions.length || 0})
                  </h3>
                </div>

                {!effectiveQuestionExam || effectiveQuestionExam.questions.length === 0 ? (
                  <div className="text-center py-8 text-xs text-stone-500">
                    Nenhuma questão interactiva registada neste exame ainda.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                    {effectiveQuestionExam.questions.map((q, idx) => (
                      <div key={q.id} className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-emerald-900">
                            Q{idx + 1} · {q.topic} ({q.difficulty})
                          </span>
                          <div className="flex items-center space-x-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQuestionId(q.id);
                                setQTopic(q.topic);
                                setQDifficulty(q.difficulty);
                                setQStatement(q.statement);
                                setQOptA(q.options.find((o) => o.key === 'A')?.text || '');
                                setQOptB(q.options.find((o) => o.key === 'B')?.text || '');
                                setQOptC(q.options.find((o) => o.key === 'C')?.text || '');
                                setQOptD(q.options.find((o) => o.key === 'D')?.text || '');
                                setQCorrect(q.correctOption);
                                setQExplanation(q.explanation?.summary || '');
                                setQStudyTip(q.explanation?.keyFormulaOrConcept || '');
                              }}
                              className="p-1.5 text-stone-600 hover:text-emerald-800 cursor-pointer"
                              title="Editar questão"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteQuestion(effectiveQuestionExam, q.id)}
                              className="p-1.5 text-stone-500 hover:text-rose-700 cursor-pointer"
                              title="Remover questão"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <p className="text-stone-800 font-serif">{q.statement}</p>
                        <div className="text-[11px] text-emerald-800 font-mono font-semibold">
                          Correcta: {q.correctOption}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 2. SUB-VIEW: EXAMS MANAGEMENT */}
      {/* ============================================================ */}
      {activeTab === 'exams' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
                Repositório Próprio
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
                Meus Exames Cadastrados ({myExams.length})
              </h2>
              <p className="text-xs text-stone-600">
                Apenas os exames introduzidos por si são listados aqui.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setUploadCategory('exam');
                setActiveTab('upload_hub');
              }}
              className="px-4 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white font-semibold text-xs rounded-xl transition flex items-center space-x-2 shrink-0 self-start sm:self-auto shadow-sm cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-amber-300" />
              <span>Carregar Novo Exame</span>
            </button>
          </div>

          {myExams.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-stone-200 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto border border-stone-200">
                <FileText className="w-6 h-6" />
              </div>
              <h3 className="font-serif font-bold text-base text-stone-900">
                Nenhum exame cadastrado por si ainda
              </h3>
              <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                Cada docente gere o seu próprio repositório. Carregue um ficheiro com tema e disciplina para publicar.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden divide-y divide-stone-200">
              {myExams.map((exam) => (
                <div
                  key={exam.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-stone-50 transition"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <span className="font-mono font-bold text-emerald-900">{exam.universityCode}</span>
                      <span>·</span>
                      <span className="font-semibold text-stone-700">{exam.subject}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums">{exam.year}</span>
                      {exam.fileMeta && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center space-x-1 text-stone-600 font-mono text-[11px]">
                            <File className="w-3 h-3 text-emerald-800" />
                            <span>
                              {exam.fileMeta.name} ({exam.fileMeta.size})
                            </span>
                          </span>
                        </>
                      )}
                    </div>

                    <h4 className="font-serif font-bold text-stone-900 text-base">{exam.title}</h4>
                    <p className="text-xs text-stone-500 line-clamp-1">{exam.description}</p>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {sanitizeSafeUrl(exam.fileMeta?.url) && (
                      <a
                        href={sanitizeSafeUrl(exam.fileMeta?.url)}
                        download={exam.fileMeta?.name}
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 rounded-xl border border-stone-300 transition flex items-center space-x-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteModal({ type: 'exam', id: exam.id, title: exam.title })}
                      className="px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-xl border border-rose-200 transition flex items-center space-x-1 cursor-pointer"
                      title="Eliminar exame"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 3. SUB-VIEW: MANUALS MANAGEMENT */}
      {/* ============================================================ */}
      {activeTab === 'manuals' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
                Biblioteca Teórica Própria
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
                Meus Manuais Publicados ({myManuals.length})
              </h2>
              <p className="text-xs text-stone-600">
                Apostilas e sínteses de estudo publicadas pelo seu perfil docente.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setUploadCategory('manual');
                setActiveTab('upload_hub');
              }}
              className="px-4 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white font-semibold text-xs rounded-xl transition flex items-center space-x-2 shrink-0 self-start sm:self-auto shadow-sm cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-amber-300" />
              <span>Carregar Novo Manual</span>
            </button>
          </div>

          {myManuals.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-stone-200 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto border border-stone-200">
                <BookOpen className="w-6 h-6" />
              </div>
              <h3 className="font-serif font-bold text-base text-stone-900">
                Nenhum manual publicado por si ainda
              </h3>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                Carregue um documento PDF ou guia teórico para disponibilizar aos estudantes.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden divide-y divide-stone-200">
              {myManuals.map((manual) => (
                <div
                  key={manual.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-stone-50 transition"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <span className="font-semibold text-emerald-900">{manual.subject}</span>
                      <span>·</span>
                      <span>{manual.universityFocus}</span>
                      {manual.fileMeta && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center space-x-1 font-mono text-[11px]">
                            <File className="w-3 h-3 text-emerald-800" />
                            <span>
                              {manual.fileMeta.name} ({manual.fileMeta.size})
                            </span>
                          </span>
                        </>
                      )}
                    </div>

                    <h4 className="font-serif font-bold text-stone-900 text-base">{manual.title}</h4>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {sanitizeSafeUrl(manual.fileMeta?.url) && (
                      <a
                        href={sanitizeSafeUrl(manual.fileMeta?.url)}
                        download={manual.fileMeta?.name}
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 rounded-xl border border-stone-300 transition flex items-center space-x-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar</span>
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteModal({ type: 'manual', id: manual.id, title: manual.title })}
                      className="px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-xl border border-rose-200 transition flex items-center space-x-1 cursor-pointer"
                      title="Eliminar manual"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* 4. SUB-VIEW: VIDEO LESSONS MANAGEMENT */}
      {/* ============================================================ */}
      {activeTab === 'videos' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
                Videoteca Académica Própria
              </div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-stone-900">
                Minhas Vídeo Aulas ({myVideos.length})
              </h2>
              <p className="text-xs text-stone-600">
                Aulas e resoluções multimédia ministradas pelo seu perfil.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setUploadCategory('video');
                setActiveTab('upload_hub');
              }}
              className="px-4 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white font-semibold text-xs rounded-xl transition flex items-center space-x-2 shrink-0 self-start sm:self-auto shadow-sm cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-amber-300" />
              <span>Carregar Vídeo Aula</span>
            </button>
          </div>

          {myVideos.length === 0 ? (
            <div className="bg-white p-8 rounded-2xl border border-stone-200 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto border border-stone-200">
                <Video className="w-6 h-6" />
              </div>
              <h3 className="font-serif font-bold text-base text-stone-900">
                Nenhuma vídeo aula cadastrada por si ainda
              </h3>
              <p className="text-xs text-stone-500 max-w-md mx-auto">
                Anexe um ficheiro de vídeo com tema e disciplina para publicar para os alunos.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 shadow-2xs overflow-hidden divide-y divide-stone-200">
              {myVideos.map((video) => (
                <div
                  key={video.id}
                  className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-stone-50 transition"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <span className="font-semibold text-emerald-900">{video.subject}</span>
                      <span>·</span>
                      <span>
                        {video.instructor} · {video.institution}
                      </span>
                      {video.fileMeta && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center space-x-1 font-mono text-[11px]">
                            <Film className="w-3 h-3 text-emerald-800" />
                            <span>
                              {video.fileMeta.name} ({video.fileMeta.size})
                            </span>
                          </span>
                        </>
                      )}
                    </div>

                    <h4 className="font-serif font-bold text-stone-900 text-base">{video.title}</h4>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setDeleteModal({ type: 'video', id: video.id, title: video.title })}
                      className="px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-xl border border-rose-200 transition flex items-center space-x-1 cursor-pointer"
                      title="Eliminar vídeo aula"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* CONFIRMATION MODAL FOR DELETION */}
      {/* ============================================================ */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="font-serif font-bold text-lg text-stone-900">Confirmar Eliminação</h3>
              <p className="text-xs text-stone-600 leading-relaxed">
                Tem a certeza que deseja eliminar{' '}
                {deleteModal.type === 'exam'
                  ? 'o exame'
                  : deleteModal.type === 'manual'
                  ? 'o manual'
                  : 'a vídeo aula'}
                :
              </p>
              <div className="p-3 bg-stone-50 border border-stone-200 rounded-xl font-semibold text-xs text-stone-900">
                "{deleteModal.title}"
              </div>
              <p className="text-[11px] text-rose-700 font-medium">
                Esta ação removerá o conteúdo permanentemente da plataforma.
              </p>
            </div>

            <div className="flex space-x-3 pt-1">
              <button
                type="button"
                onClick={() => setDeleteModal(null)}
                className="flex-1 py-2.5 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={executeDelete}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Eliminar Permanentemente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: LANÇAR AVALIAÇÃO OFICIAL DO PROFESSOR */}
      {/* ============================================================ */}
      {evaluatingStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-stone-200 space-y-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <span className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
                  Avaliação Docente Oficial
                </span>
                <h3 className="font-serif font-bold text-lg text-stone-900">
                  Avaliar {evaluatingStudent.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEvaluatingStudent(null)}
                className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg cursor-pointer"
                aria-label="Fechar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEvaluation} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">Disciplina *</label>
                  <select
                    value={evalSubject}
                    onChange={(e) => setEvalSubject(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                  >
                    {teacher.specialties.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-stone-800">Nota (0 a 20) *</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="20"
                    required
                    value={evalScore}
                    onChange={(e) => setEvalScore(Number(e.target.value))}
                    className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl font-mono font-bold text-stone-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">Conceito Qualitativo</label>
                <select
                  value={evalQualitative}
                  onChange={(e) => setEvalQualitative(e.target.value as any)}
                  className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl bg-white text-stone-900"
                >
                  <option value="Excelente">Excelente (17.0 - 20.0)</option>
                  <option value="Bom">Bom (14.0 - 16.5)</option>
                  <option value="Suficiente">Suficiente (10.0 - 13.5)</option>
                  <option value="Necessita Apoio">Necessita Apoio (7.0 - 9.5)</option>
                  <option value="Insuficiente">Insuficiente (0.0 - 6.5)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">Parecer Pedagógico *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: Demonstrou bom raciocínio analítico, mas precisa reforçar estudo de domínio de definições..."
                  value={evalComment}
                  onChange={(e) => setEvalComment(e.target.value)}
                  className="w-full text-xs p-3 border border-stone-300 rounded-xl resize-none text-stone-900"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-800">Recomendação Prática</label>
                <input
                  type="text"
                  placeholder="Ex: Rever capítulo 2 do Manual e refazer questões 5 e 6 da prova 2024"
                  value={evalAction}
                  onChange={(e) => setEvalAction(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-stone-300 rounded-xl text-stone-900"
                />
              </div>

              <div className="pt-2 flex space-x-3">
                <button
                  type="button"
                  onClick={() => setEvaluatingStudent(null)}
                  className="flex-1 py-2.5 border border-stone-300 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-emerald-850 hover:bg-emerald-950 text-white rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 cursor-pointer"
                >
                  <CheckCircle className="w-4 h-4 text-amber-300" />
                  <span>Gravar Avaliação</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL / DRAWER: CANAL DE CONTACTO DIRETO PEDAGÓGICO */}
      {/* ============================================================ */}
      {chatStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-stone-200 flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <span className="text-[11px] text-emerald-800 uppercase tracking-wider font-bold">
                  Canal Docente-Aluno
                </span>
                <h3 className="font-serif font-bold text-lg text-stone-900">{chatStudent.name}</h3>
                <span className="text-xs text-emerald-800 font-semibold">
                  {teacher.specialties.join(', ')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChatStudent(null)}
                className="text-stone-400 hover:text-stone-700 p-1.5 rounded-lg cursor-pointer"
                aria-label="Fechar janela de mensagens"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3 min-h-[220px]">
              {academicMessages.filter(
                (m) => m.studentId === chatStudent.id && m.teacherId === teacher.id
              ).length === 0 ? (
                <div className="text-center py-8 text-xs text-stone-500 space-y-1.5">
                  <MessageSquare className="w-7 h-7 mx-auto text-stone-300" />
                  <p>Nenhuma mensagem trocada ainda com {chatStudent.name}.</p>
                </div>
              ) : (
                academicMessages
                  .filter((m) => m.studentId === chatStudent.id && m.teacherId === teacher.id)
                  .map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.senderRole === 'teacher' ? 'items-end' : 'items-start'}`}
                    >
                      <div className="text-[10px] text-stone-400 mb-0.5 px-1">
                        {msg.senderRole === 'teacher' ? `Você (${teacher.name})` : chatStudent.name} ·{' '}
                        {msg.timestamp}
                      </div>
                      <div
                        className={`p-3 rounded-xl text-xs max-w-[85%] leading-relaxed ${
                          msg.senderRole === 'teacher'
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

            <form
              onSubmit={handleSendChatMessage}
              className="pt-3 border-t border-stone-200 flex items-center space-x-2"
            >
              <input
                type="text"
                placeholder={`Mensagem para ${chatStudent.name.split(' ')[0]}...`}
                value={chatMessageText}
                onChange={(e) => setChatMessageText(e.target.value)}
                className="flex-1 text-xs px-3.5 py-2.5 border border-stone-300 rounded-xl focus:outline-hidden focus:border-emerald-700 text-stone-900"
              />
              <button
                type="submit"
                disabled={!chatMessageText.trim()}
                className="px-4 py-2.5 bg-emerald-850 hover:bg-emerald-950 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
