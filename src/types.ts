export interface Option {
  key: 'A' | 'B' | 'C' | 'D';
  text: string;
}

export interface Question {
  id: string;
  examId: string;
  university: string;
  subject: string;
  year: number;
  statement: string;
  options: Option[];
  correctOption: 'A' | 'B' | 'C' | 'D';
  explanation: {
    summary: string;
    steps: string[];
    keyFormulaOrConcept?: string;
  };
  topic: string;
  difficulty: 'Fácil' | 'Médio' | 'Difícil';
  videoLessonId?: string;
}

export interface UploadedFileMeta {
  name: string;
  size: string;
  type: string;
  url?: string;
  uploadedAt: string;
}

export type UniversityCode = 'UEM' | 'UP' | 'UniZambeze' | 'UJC' | 'UniLúrio' | 'UniPúnguè' | 'UniRovuma' | 'ISRI';

export interface Exam {
  id: string;
  title: string;
  university: string;
  universityCode: UniversityCode;
  subject: string;
  year: number;
  durationMinutes: number;
  totalQuestions: number;
  passingScoreSuggestion: number; // e.g. 13.5 out of 20
  description: string;
  questions: Question[];
  fileMeta?: UploadedFileMeta;
  fileUrl?: string;
  authorId?: string;
  authorName?: string;
  authorInstitution?: string;
  authorEmail?: string;
  isPublished?: boolean;
}

export interface StudyManual {
  id: string;
  subject: string;
  title: string;
  universityFocus: string;
  readTimeMinutes: number;
  chapters: {
    title: string;
    content: string[];
    keyFormulas?: string[];
    tips?: string;
  }[];
  fileMeta?: UploadedFileMeta;
  fileUrl?: string;
  authorId?: string;
  authorName?: string;
  authorInstitution?: string;
  authorEmail?: string;
}

export interface VideoLesson {
  id: string;
  title: string;
  subject: string;
  instructor: string;
  institution: string;
  duration: string;
  description: string;
  videoUrl: string;
  topicsCovered: string[];
  chapters: { time: string; label: string }[];
  fileMeta?: UploadedFileMeta;
  authorId?: string;
  authorName?: string;
  authorInstitution?: string;
  authorEmail?: string;
}

export type UserRole = 'student' | 'teacher' | 'admin' | 'visitor';

export interface StudentProfile {
  role: 'student';
  id: string;
  name: string;
  email: string;
  phone?: string;
  targetUniversity: string;
  targetCourse: string;
  targetYear: number;
  targetCutoffScore: number; // e.g. 14.5
  secondarySchool?: string; // e.g. Escola Secundária Josina Machel
  province?: string; // e.g. Maputo Cidade, Sofala, Nampula
  enrolledSubjects?: string[]; // Disciplinas em que o aluno está oficialmente inscrito para avaliação
  accountStatus?: 'ACTIVE' | 'SUSPENDED';
  suspensionReason?: string;
}

export type TeacherAccountStatus = 'INVITED' | 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED' | 'ativo' | 'pendente' | 'suspenso';

export interface TeacherProfile {
  role: 'teacher';
  id: string;
  name: string;
  email: string;
  phone?: string;
  institution: string; // e.g. Universidade Eduardo Mondlane (UEM), Escola Secundária da Polana
  titleOrRank?: string; // e.g. Docente Universitário, Professor Assistente, Mestre em Educação
  specialties: string[]; // e.g. ['Matemática', 'Física']
  permissions?: string[]; // Permissões granulares activadas/desactivadas pelo administrador
  academicBio?: string;
  nuitOrStaffId?: string;
  status: TeacherAccountStatus;
  invitedAt?: string;
  invitedBy?: string;
  activatedAt?: string;
  suspendedAt?: string;
  revokedAt?: string;
  suspensionReason?: string;
}

export interface TeacherInvitation {
  id: string;
  email: string;
  fullName?: string;
  institution: string;
  specialties: string[];
  permissions?: string[];
  token: string; // Token aleatório, seguro, temporário e de utilização única (ex: MZ-PROF-7A9B-2026)
  status: 'INVITED' | 'PENDING' | 'USED' | 'EXPIRED' | 'REVOKED';
  invitedByAdminEmail: string;
  invitedByAdminName: string;
  createdAt: string;
  expiresAt: string;
  expiresAtIso?: string;
  usedAt?: string;
  inviteLink: string;
}

export interface SubjectDefinition {
  id: string;
  name: string;
  area: string;
  active: boolean;
}

export interface AdminProfile {
  role: 'admin';
  id: string;
  name: string;
  email: string;
  phone?: string;
  title?: string;
  permissions: string[];
}

export interface VisitorProfile {
  role: 'visitor';
  id: string;
  name: string;
  email: string;
  isGuest: true;
}

export type UserAccount = StudentProfile | TeacherProfile | AdminProfile | VisitorProfile;

export interface UserTarget {
  name: string;
  email: string;
  targetUniversity: string;
  targetCourse: string;
  targetYear: number;
  targetCutoffScore: number; // e.g. 14.5
}

export interface ExamAttemptRecord {
  id: string;
  studentId: string;
  studentName?: string;
  studentEmail?: string;
  examId: string;
  examTitle: string;
  university: string;
  subject: string;
  date: string;
  score: number; // out of 20
  percentage: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  totalQuestions: number;
  timeSpentSeconds: number;
  answers: Record<string, 'A' | 'B' | 'C' | 'D'>;
}

export interface TeacherEvaluation {
  id: string;
  teacherId: string;
  teacherName: string;
  teacherInstitution: string;
  studentId: string;
  studentName: string;
  subject: string;
  date: string;
  scoreValores: number; // 0 to 20 valores
  qualitativeAssessment: 'Excelente' | 'Bom' | 'Suficiente' | 'Necessita Apoio' | 'Insuficiente';
  feedbackComment: string;
  suggestedAction: string;
}

export interface AcademicContactMessage {
  id: string;
  subject: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  senderId: string;
  senderRole: 'student' | 'teacher';
  message: string;
  timestamp: string;
}

// -------------------------------------------------------------
// TURMAS DO PROFESSOR (MÓDULO 14)
// -------------------------------------------------------------
export interface ClassGroup {
  id: string;
  name: string;
  code: string; // e.g. "UEM-MAT-25"
  teacherId: string;
  teacherName: string;
  subject: string;
  universityFocus: string;
  studentCount: number;
  description: string;
  tasksCount: number;
}

// -------------------------------------------------------------
// PLANO DE ESTUDOS PERSONALIZADO (MÓDULO 13)
// -------------------------------------------------------------
export interface StudyTask {
  id: string;
  day: string; // e.g. 'Segunda-feira'
  subject: string;
  topic: string;
  durationMinutes: number;
  completed: boolean;
  priority: 'Alta' | 'Média' | 'Normal';
}

export interface StudyPlan {
  id: string;
  targetUniversity: string;
  targetCourse: string;
  examDate: string;
  daysRemaining: number;
  weeklyTargetHours: number;
  tasks: StudyTask[];
}

// -------------------------------------------------------------
// TUTOR INTELIGENTE / PASTOR IA (MÓDULO 11)
// -------------------------------------------------------------
export interface TutorMessage {
  id: string;
  sender: 'user' | 'tutor';
  text: string;
  topic?: string;
  stepByStep?: string[];
  formula?: string;
  exampleQuestion?: string;
  timestamp: string;
}

// -------------------------------------------------------------
// AUDITORIA E LOGS DO SISTEMA (MÓDULO 19 / 22)
// -------------------------------------------------------------
export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  userEmail: string;
  details: string;
  status: 'SUCESSO' | 'AVISO' | 'SEGURANÇA';
  adminResponsible?: string;
  affectedUserEmail?: string;
  operationType?: string;
  previousStatus?: string;
  newStatus?: string;
}
