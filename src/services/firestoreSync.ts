import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { User as FirebaseUser } from 'firebase/auth';
import {
  db,
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  handleFirestoreError,
  sanitizeFirestoreId,
  clampString,
} from '../firebase';
import {
  AdminProfile,
  AcademicContactMessage,
  AuditLogEntry,
  Exam,
  ExamAttemptRecord,
  StudentProfile,
  StudyManual,
  TeacherAccountStatus,
  TeacherEvaluation,
  TeacherInvitation,
  TeacherProfile,
  UserAccount,
  VideoLesson,
} from '../types';
import { initialAdminProfile } from '../data/mockData';

// ---------------------------------------------------------------------------
// Helpers to strip undefined values & normalize strings for Firestore rules
// ---------------------------------------------------------------------------
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function compactObject<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = stripUndefinedDeep(v);
    }
  }
  return out as Partial<T>;
}

function normalizeEmail(email: string | null | undefined, fallbackUid: string): string {
  const cleaned = (email || '').trim().toLowerCase();
  if (cleaned.length >= 5) return clampString(cleaned, 160);
  return `${sanitizeFirestoreId(fallbackUid, 'user')}@examemaster.local`;
}

function normalizeDisplayName(name: string | null | undefined, fallback = 'Utilizador Exame Master'): string {
  const cleaned = (name || '').trim();
  if (cleaned.length >= 2) return clampString(cleaned, 120);
  return fallback;
}

// ---------------------------------------------------------------------------
// 1. Resolve Authenticated User Role & Profile from Firestore
// ---------------------------------------------------------------------------
import { DEFAULT_TEACHER_PERMISSIONS, isInvitationExpired } from './rbac';

const inFlightAccountResolutions = new Map<string, Promise<UserAccount>>();

export async function resolveAuthenticatedAccount(
  firebaseUser: FirebaseUser,
  options?: { allowAdminSession?: boolean }
): Promise<UserAccount> {
  const allowAdmin = Boolean(options?.allowAdminSession);
  const cacheKey = `${firebaseUser.uid}:${allowAdmin ? 'adm' : 'std'}`;
  const existingPromise = inFlightAccountResolutions.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const resolutionPromise = resolveAuthenticatedAccountInternal(firebaseUser, allowAdmin).finally(() => {
    inFlightAccountResolutions.delete(cacheKey);
  });
  inFlightAccountResolutions.set(cacheKey, resolutionPromise);
  return resolutionPromise;
}

async function resolveAuthenticatedAccountInternal(
  firebaseUser: FirebaseUser,
  allowAdminSession: boolean
): Promise<UserAccount> {
  const uid = sanitizeFirestoreId(firebaseUser.uid, 'uid');
  const email = normalizeEmail(firebaseUser.email, uid);
  const displayName = normalizeDisplayName(firebaseUser.displayName, email.split('@')[0] || 'Utilizador');

  // A. Check if user is Admin (NEVER auto-elevate without verified Admin Portal session)
  const isAdminEmail = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  if (isAdminEmail && !allowAdminSession) {
    throw new Error('ADMIN_PORTAL_REQUIRED');
  }

  const isBootstrappedAdmin =
    allowAdminSession &&
    firebaseUser.emailVerified &&
    isAdminEmail;

  let adminSnap;
  try {
    adminSnap = await getDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
  }

  const isAdminDoc = adminSnap.exists();

  if ((isBootstrappedAdmin || isAdminDoc) && allowAdminSession) {
    if (!isAdminDoc && isBootstrappedAdmin) {
      try {
        await setDoc(doc(db, 'admins', uid), {
          uid,
          email,
          name: displayName,
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
      }
    }

    const userRef = doc(db, 'users', uid);
    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }

    if (!userSnap.exists()) {
      try {
        await setDoc(userRef, {
          uid,
          role: 'admin',
          name: displayName,
          email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
      }
    }

    const adminProfile: AdminProfile = {
      role: 'admin',
      id: uid,
      name: adminSnap.exists()
        ? String(adminSnap.data().name || displayName)
        : displayName,
      email,
      title: initialAdminProfile.title || 'Administrador Central · Exame Master',
      permissions: initialAdminProfile.permissions,
    };
    return adminProfile;
  }

  if (isAdminDoc && !allowAdminSession) {
    throw new Error('ADMIN_PORTAL_REQUIRED');
  }

  // B. Check if user is a Teacher in /teachers/{uid}
  let teacherSnap;
  try {
    teacherSnap = await getDoc(doc(db, 'teachers', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `teachers/${uid}`);
  }

  if (teacherSnap.exists()) {
    const data = teacherSnap.data();
    const teacherProfile: TeacherProfile = {
      role: 'teacher',
      id: uid,
      name: String(data.name || displayName),
      email: String(data.email || email),
      phone: data.phone ? String(data.phone) : undefined,
      institution: String(data.institution || 'Universidade Eduardo Mondlane (UEM)'),
      titleOrRank: data.titleOrRank ? String(data.titleOrRank) : 'Docente',
      specialties: Array.isArray(data.specialties) && data.specialties.length > 0
        ? data.specialties.map(String)
        : ['Matemática'],
      permissions: Array.isArray(data.permissions) && data.permissions.length > 0
        ? data.permissions.map(String)
        : DEFAULT_TEACHER_PERMISSIONS,
      academicBio: data.academicBio ? String(data.academicBio) : undefined,
      nuitOrStaffId: data.nuitOrStaffId ? String(data.nuitOrStaffId) : undefined,
      status: (data.status as TeacherAccountStatus) || 'PENDING',
      invitedBy: data.invitedBy ? String(data.invitedBy) : undefined,
      suspensionReason: data.suspensionReason ? String(data.suspensionReason) : undefined,
    };
    return teacherProfile;
  }

  // C. Check /users/{uid}; if absent, provision default 'student' account
  const userRef = doc(db, 'users', uid);
  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (userSnap.exists()) {
    const data = userSnap.data();
    const studentProfile: StudentProfile = {
      role: 'student',
      id: uid,
      name: String(data.name || displayName),
      email: String(data.email || email),
      phone: data.phone ? String(data.phone) : undefined,
      targetUniversity: String(data.targetUniversity || 'Universidade Eduardo Mondlane (UEM)'),
      targetCourse: String(data.targetCourse || 'Engenharia Informática'),
      targetYear: typeof data.targetYear === 'number' ? data.targetYear : 2025,
      targetCutoffScore: typeof data.targetCutoffScore === 'number' ? data.targetCutoffScore : 14.5,
      secondarySchool: data.secondarySchool ? String(data.secondarySchool) : 'Escola Secundária Josina Machel',
      province: data.province ? String(data.province) : 'Maputo Cidade',
      enrolledSubjects:
        Array.isArray(data.enrolledSubjects) && data.enrolledSubjects.length > 0
          ? data.enrolledSubjects.map(String)
          : ['Matemática'],
      accountStatus: data.accountStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      suspensionReason: data.suspensionReason ? String(data.suspensionReason) : undefined,
    };
    return studentProfile;
  }

  const defaultStudent: StudentProfile = {
    role: 'student',
    id: uid,
    name: displayName,
    email,
    targetUniversity: 'Universidade Eduardo Mondlane (UEM)',
    targetCourse: 'Engenharia Informática',
    targetYear: 2025,
    targetCutoffScore: 14.5,
    secondarySchool: 'Escola Secundária Josina Machel',
    province: 'Maputo Cidade',
    enrolledSubjects: ['Matemática'],
  };

  try {
    await setDoc(userRef, {
      uid,
      role: 'student',
      name: defaultStudent.name,
      email: defaultStudent.email,
      targetUniversity: defaultStudent.targetUniversity,
      targetCourse: defaultStudent.targetCourse,
      targetYear: defaultStudent.targetYear,
      targetCutoffScore: defaultStudent.targetCutoffScore,
      secondarySchool: defaultStudent.secondarySchool,
      province: defaultStudent.province,
      enrolledSubjects: defaultStudent.enrolledSubjects,
      bookmarkedIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }

  await syncStudentEnrollmentToCloud(defaultStudent);
  return defaultStudent;
}

// ---------------------------------------------------------------------------
// 2. Sync Student Profile, Bookmarks & Non-PII Enrollment Index
// ---------------------------------------------------------------------------
export async function syncStudentProfileToCloud(
  student: StudentProfile,
  bookmarkedIds?: string[]
): Promise<void> {
  const uid = sanitizeFirestoreId(student.id, 'student');
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    const enrolled =
      student.enrolledSubjects && student.enrolledSubjects.length > 0
        ? student.enrolledSubjects.slice(0, 12)
        : ['Matemática'];

    const clampedYear = Math.min(2035, Math.max(2020, Number(student.targetYear) || 2025));
    const clampedCutoff = Math.min(20, Math.max(0, Number(student.targetCutoffScore) || 14));

    if (snap.exists()) {
      const updatePayload = compactObject({
        name: normalizeDisplayName(student.name),
        phone: student.phone !== undefined ? clampString(student.phone, 32) : undefined,
        targetUniversity: clampString(student.targetUniversity, 120),
        targetCourse: clampString(student.targetCourse, 120),
        targetYear: clampedYear,
        targetCutoffScore: clampedCutoff,
        secondarySchool:
          student.secondarySchool !== undefined ? clampString(student.secondarySchool, 160) : undefined,
        province: student.province !== undefined ? clampString(student.province, 60) : undefined,
        enrolledSubjects: enrolled,
        bookmarkedIds: bookmarkedIds ? bookmarkedIds.slice(0, 200) : undefined,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(userRef, updatePayload);
    } else {
      await setDoc(
        userRef,
        compactObject({
          uid,
          role: 'student',
          name: normalizeDisplayName(student.name),
          email: normalizeEmail(student.email, uid),
          phone: student.phone ? clampString(student.phone, 32) : undefined,
          targetUniversity: clampString(student.targetUniversity, 120),
          targetCourse: clampString(student.targetCourse, 120),
          targetYear: clampedYear,
          targetCutoffScore: clampedCutoff,
          secondarySchool: student.secondarySchool
            ? clampString(student.secondarySchool, 160)
            : undefined,
          province: student.province ? clampString(student.province, 60) : undefined,
          enrolledSubjects: enrolled,
          bookmarkedIds: (bookmarkedIds || []).slice(0, 200),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    await syncStudentEnrollmentToCloud(student);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function syncBookmarksToCloud(uid: string, bookmarkedIds: string[]): Promise<void> {
  const safeUid = sanitizeFirestoreId(uid, 'user');
  try {
    const userRef = doc(db, 'users', safeUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    await updateDoc(userRef, {
      bookmarkedIds: bookmarkedIds.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${safeUid}`);
  }
}

export async function getUserBookmarksFromCloud(uid: string): Promise<string[] | null> {
  const safeUid = sanitizeFirestoreId(uid, 'user');
  try {
    const snap = await getDoc(doc(db, 'users', safeUid));
    if (snap.exists() && Array.isArray(snap.data().bookmarkedIds)) {
      return snap.data().bookmarkedIds.map(String);
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${safeUid}`);
  }
}

export async function syncStudentEnrollmentToCloud(student: StudentProfile): Promise<void> {
  const studentId = sanitizeFirestoreId(student.id, 'student');
  try {
    const enrolled =
      student.enrolledSubjects && student.enrolledSubjects.length > 0
        ? student.enrolledSubjects.slice(0, 12)
        : ['Matemática'];

    await setDoc(
      doc(db, 'student_enrollments', studentId),
      compactObject({
        studentId,
        name: normalizeDisplayName(student.name),
        targetUniversity: clampString(student.targetUniversity, 120),
        targetCourse: clampString(student.targetCourse, 120),
        enrolledSubjects: enrolled,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `student_enrollments/${studentId}`);
  }
}

// ---------------------------------------------------------------------------
// 3. Public Educational Content Listeners & Writers (Exams, Manuals, Videos)
// ---------------------------------------------------------------------------
export function subscribePublicContent(callbacks: {
  onExams: (exams: Exam[]) => void;
  onManuals: (manuals: StudyManual[]) => void;
  onVideos: (videos: VideoLesson[]) => void;
}): Unsubscribe {
  const unsubExams = onSnapshot(
    collection(db, 'exams'),
    (snap) => {
      const items: Exam[] = snap.docs.map((d) => d.data() as Exam);
      callbacks.onExams(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'exams')
  );

  const unsubManuals = onSnapshot(
    collection(db, 'manuals'),
    (snap) => {
      const items: StudyManual[] = snap.docs.map((d) => d.data() as StudyManual);
      callbacks.onManuals(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'manuals')
  );

  const unsubVideos = onSnapshot(
    collection(db, 'videoLessons'),
    (snap) => {
      const items: VideoLesson[] = snap.docs.map((d) => d.data() as VideoLesson);
      callbacks.onVideos(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'videoLessons')
  );

  return () => {
    unsubExams();
    unsubManuals();
    unsubVideos();
  };
}

export async function saveExamToCloud(exam: Exam, authorUid: string): Promise<void> {
  const examId = sanitizeFirestoreId(exam.id, 'exam');
  const safeAuthorId = sanitizeFirestoreId(authorUid || exam.authorId || 'admin', 'author');
  const validUniCodes = ['UEM', 'UP', 'UniZambeze', 'UJC', 'UniLúrio', 'UniPúnguè', 'UniRovuma', 'ISRI'];
  const uniCode = validUniCodes.includes(exam.universityCode) ? exam.universityCode : 'UEM';

  try {
    const ref = doc(db, 'exams', examId);
    const existingSnap = await getDoc(ref);
    const questions = (exam.questions || []).slice(0, 80);

    if (existingSnap.exists()) {
      await updateDoc(
        ref,
        compactObject({
          title: clampString(exam.title, 200, 'Exame Oficial'),
          university: clampString(exam.university, 140, 'Universidade Eduardo Mondlane'),
          universityCode: uniCode,
          subject: clampString(exam.subject, 80, 'Matemática'),
          year: Math.min(2035, Math.max(2000, Number(exam.year) || 2025)),
          durationMinutes: Math.min(360, Math.max(5, Number(exam.durationMinutes) || 120)),
          totalQuestions: Math.min(100, Math.max(0, Number(exam.totalQuestions) || questions.length)),
          passingScoreSuggestion: Math.min(20, Math.max(0, Number(exam.passingScoreSuggestion) || 14)),
          description: clampString(exam.description, 1200, ''),
          questions,
          isPublished: exam.isPublished !== false,
          fileMeta: exam.fileMeta,
          fileUrl: exam.fileUrl ? clampString(exam.fileUrl, 500) : undefined,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        ref,
        compactObject({
          id: examId,
          title: clampString(exam.title, 200, 'Exame Oficial'),
          university: clampString(exam.university, 140, 'Universidade Eduardo Mondlane'),
          universityCode: uniCode,
          subject: clampString(exam.subject, 80, 'Matemática'),
          year: Math.min(2035, Math.max(2000, Number(exam.year) || 2025)),
          durationMinutes: Math.min(360, Math.max(5, Number(exam.durationMinutes) || 120)),
          totalQuestions: Math.min(100, Math.max(0, Number(exam.totalQuestions) || questions.length)),
          passingScoreSuggestion: Math.min(20, Math.max(0, Number(exam.passingScoreSuggestion) || 14)),
          description: clampString(exam.description, 1200, ''),
          questions,
          isPublished: exam.isPublished !== false,
          fileMeta: exam.fileMeta,
          fileUrl: exam.fileUrl ? clampString(exam.fileUrl, 500) : undefined,
          authorId: safeAuthorId,
          authorName: exam.authorName ? clampString(exam.authorName, 120) : undefined,
          authorInstitution: exam.authorInstitution ? clampString(exam.authorInstitution, 140) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `exams/${examId}`);
  }
}

export async function deleteExamFromCloud(examId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(examId, 'exam');
  try {
    await deleteDoc(doc(db, 'exams', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `exams/${safeId}`);
  }
}

export async function saveManualToCloud(manual: StudyManual, authorUid: string): Promise<void> {
  const manualId = sanitizeFirestoreId(manual.id, 'manual');
  const safeAuthorId = sanitizeFirestoreId(authorUid || manual.authorId || 'author', 'author');

  try {
    const ref = doc(db, 'manuals', manualId);
    const existingSnap = await getDoc(ref);
    const chapters =
      manual.chapters && manual.chapters.length > 0
        ? manual.chapters.slice(0, 30)
        : [{ title: 'Capítulo 1', content: ['Conteúdo didático de preparação.'] }];

    if (existingSnap.exists()) {
      await updateDoc(
        ref,
        compactObject({
          subject: clampString(manual.subject, 80, 'Matemática'),
          title: clampString(manual.title, 200, 'Manual de Estudo'),
          universityFocus: clampString(manual.universityFocus, 160, 'UEM e UP'),
          readTimeMinutes: Math.min(300, Math.max(1, Number(manual.readTimeMinutes) || 20)),
          chapters,
          fileMeta: manual.fileMeta,
          fileUrl: manual.fileUrl ? clampString(manual.fileUrl, 500) : undefined,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        ref,
        compactObject({
          id: manualId,
          subject: clampString(manual.subject, 80, 'Matemática'),
          title: clampString(manual.title, 200, 'Manual de Estudo'),
          universityFocus: clampString(manual.universityFocus, 160, 'UEM e UP'),
          readTimeMinutes: Math.min(300, Math.max(1, Number(manual.readTimeMinutes) || 20)),
          chapters,
          fileMeta: manual.fileMeta,
          fileUrl: manual.fileUrl ? clampString(manual.fileUrl, 500) : undefined,
          authorId: safeAuthorId,
          authorName: manual.authorName ? clampString(manual.authorName, 120) : undefined,
          authorInstitution: manual.authorInstitution ? clampString(manual.authorInstitution, 140) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `manuals/${manualId}`);
  }
}

export async function deleteManualFromCloud(manualId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(manualId, 'manual');
  try {
    await deleteDoc(doc(db, 'manuals', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `manuals/${safeId}`);
  }
}

export async function saveVideoToCloud(video: VideoLesson, authorUid: string): Promise<void> {
  const videoId = sanitizeFirestoreId(video.id, 'video');
  const safeAuthorId = sanitizeFirestoreId(authorUid || video.authorId || 'author', 'author');

  try {
    const ref = doc(db, 'videoLessons', videoId);
    const existingSnap = await getDoc(ref);

    if (existingSnap.exists()) {
      await updateDoc(
        ref,
        compactObject({
          title: clampString(video.title, 200, 'Vídeo Aula'),
          subject: clampString(video.subject, 80, 'Matemática'),
          instructor: normalizeDisplayName(video.instructor, 'Docente'),
          institution: clampString(video.institution, 140, 'UEM'),
          duration: clampString(video.duration, 24, '20:00'),
          description: clampString(video.description, 1200, ''),
          videoUrl: clampString(video.videoUrl, 500, ''),
          topicsCovered: (video.topicsCovered || []).slice(0, 20),
          chapters: (video.chapters || []).slice(0, 30),
          fileMeta: video.fileMeta,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      await setDoc(
        ref,
        compactObject({
          id: videoId,
          title: clampString(video.title, 200, 'Vídeo Aula'),
          subject: clampString(video.subject, 80, 'Matemática'),
          instructor: normalizeDisplayName(video.instructor, 'Docente'),
          institution: clampString(video.institution, 140, 'UEM'),
          duration: clampString(video.duration, 24, '20:00'),
          description: clampString(video.description, 1200, ''),
          videoUrl: clampString(video.videoUrl, 500, ''),
          topicsCovered: (video.topicsCovered || []).slice(0, 20),
          chapters: (video.chapters || []).slice(0, 30),
          fileMeta: video.fileMeta,
          authorId: safeAuthorId,
          authorName: video.authorName ? clampString(video.authorName, 120) : undefined,
          authorInstitution: video.authorInstitution ? clampString(video.authorInstitution, 140) : undefined,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videoLessons/${videoId}`);
  }
}

export async function deleteVideoFromCloud(videoId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(videoId, 'video');
  try {
    await deleteDoc(doc(db, 'videoLessons', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `videoLessons/${safeId}`);
  }
}

// ---------------------------------------------------------------------------
// 4. Student Exam Attempts (Strictly Isolated)
// ---------------------------------------------------------------------------
export function subscribeStudentAttempts(
  uid: string,
  isAdmin: boolean,
  onData: (attempts: ExamAttemptRecord[]) => void
): Unsubscribe {
  const safeUid = sanitizeFirestoreId(uid, 'student');
  const q = isAdmin
    ? collection(db, 'attempts')
    : query(collection(db, 'attempts'), where('studentId', '==', safeUid));

  return onSnapshot(
    q,
    (snap) => {
      const items: ExamAttemptRecord[] = snap.docs.map((d) => d.data() as ExamAttemptRecord);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'attempts')
  );
}

export async function saveAttemptToCloud(
  attempt: ExamAttemptRecord,
  uid: string
): Promise<void> {
  const attemptId = sanitizeFirestoreId(attempt.id, 'attempt');
  const studentId = sanitizeFirestoreId(uid, 'student');

  try {
    await setDoc(
      doc(db, 'attempts', attemptId),
      compactObject({
        id: attemptId,
        studentId,
        studentName: attempt.studentName ? clampString(attempt.studentName, 120) : undefined,
        examId: clampString(attempt.examId, 128, 'exam'),
        examTitle: clampString(attempt.examTitle, 200, 'Simulado'),
        university: clampString(attempt.university, 140, 'UEM'),
        subject: clampString(attempt.subject, 80, 'Matemática'),
        date: clampString(attempt.date, 40, new Date().toLocaleDateString('pt-MZ')),
        score: Math.min(20, Math.max(0, Number(attempt.score) || 0)),
        percentage: Math.min(100, Math.max(0, Number(attempt.percentage) || 0)),
        correctCount: Math.max(0, Number(attempt.correctCount) || 0),
        wrongCount: Math.max(0, Number(attempt.wrongCount) || 0),
        unansweredCount: Math.max(0, Number(attempt.unansweredCount) || 0),
        totalQuestions: Math.max(0, Number(attempt.totalQuestions) || 0),
        timeSpentSeconds: Math.max(0, Number(attempt.timeSpentSeconds) || 0),
        answers: attempt.answers || {},
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `attempts/${attemptId}`);
  }
}

export async function clearStudentAttemptsInCloud(uid: string): Promise<void> {
  const studentId = sanitizeFirestoreId(uid, 'student');
  try {
    const snap = await getDocs(
      query(collection(db, 'attempts'), where('studentId', '==', studentId))
    );
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `attempts?studentId=${studentId}`);
  }
}

// ---------------------------------------------------------------------------
// 5. Teacher Evaluations
// ---------------------------------------------------------------------------
export function subscribeEvaluations(
  uid: string,
  role: 'student' | 'teacher' | 'admin',
  onData: (evaluations: TeacherEvaluation[]) => void
): Unsubscribe {
  const safeUid = sanitizeFirestoreId(uid, 'user');
  const q =
    role === 'admin'
      ? collection(db, 'evaluations')
      : role === 'teacher'
      ? query(collection(db, 'evaluations'), where('teacherId', '==', safeUid))
      : query(collection(db, 'evaluations'), where('studentId', '==', safeUid));

  return onSnapshot(
    q,
    (snap) => {
      const items: TeacherEvaluation[] = snap.docs.map((d) => d.data() as TeacherEvaluation);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'evaluations')
  );
}

export async function saveEvaluationToCloud(ev: TeacherEvaluation): Promise<void> {
  const evalId = sanitizeFirestoreId(ev.id, 'eval');
  const teacherId = sanitizeFirestoreId(ev.teacherId, 'teacher');
  const studentId = sanitizeFirestoreId(ev.studentId, 'student');
  const allowedQuals = ['Excelente', 'Bom', 'Suficiente', 'Necessita Apoio', 'Insuficiente'];
  const qual = allowedQuals.includes(ev.qualitativeAssessment) ? ev.qualitativeAssessment : 'Bom';
  const commentRaw = (ev.feedbackComment || '').trim();
  const safeComment = commentRaw.length >= 3 ? clampString(commentRaw, 1000) : 'Avaliação registada.';

  try {
    await setDoc(doc(db, 'evaluations', evalId), {
      id: evalId,
      teacherId,
      teacherName: normalizeDisplayName(ev.teacherName, 'Docente'),
      teacherInstitution: clampString(ev.teacherInstitution, 140, 'UEM'),
      studentId,
      studentName: normalizeDisplayName(ev.studentName, 'Estudante'),
      subject: clampString(ev.subject, 80, 'Matemática'),
      date: clampString(ev.date, 40, new Date().toLocaleDateString('pt-MZ')),
      scoreValores: Math.min(20, Math.max(0, Number(ev.scoreValores) || 0)),
      qualitativeAssessment: qual,
      feedbackComment: safeComment,
      suggestedAction: clampString(ev.suggestedAction, 400, ''),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `evaluations/${evalId}`);
  }
}

export async function deleteEvaluationFromCloud(evalId: string): Promise<void> {
  const safeId = sanitizeFirestoreId(evalId, 'eval');
  try {
    await deleteDoc(doc(db, 'evaluations', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `evaluations/${safeId}`);
  }
}

// ---------------------------------------------------------------------------
// 6. Academic Q&A Messages
// ---------------------------------------------------------------------------
export function subscribeAcademicMessages(
  uid: string,
  role: 'student' | 'teacher' | 'admin',
  onData: (messages: AcademicContactMessage[]) => void
): Unsubscribe {
  const safeUid = sanitizeFirestoreId(uid, 'user');
  const q =
    role === 'admin'
      ? collection(db, 'academic_messages')
      : role === 'teacher'
      ? query(collection(db, 'academic_messages'), where('teacherId', '==', safeUid))
      : query(collection(db, 'academic_messages'), where('studentId', '==', safeUid));

  return onSnapshot(
    q,
    (snap) => {
      const items: AcademicContactMessage[] = snap.docs.map(
        (d) => d.data() as AcademicContactMessage
      );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'academic_messages')
  );
}

export async function sendAcademicMessageToCloud(
  msg: AcademicContactMessage
): Promise<void> {
  const messageId = sanitizeFirestoreId(msg.id, 'msg');
  try {
    await setDoc(doc(db, 'academic_messages', messageId), {
      id: messageId,
      subject: clampString(msg.subject, 80, 'Matemática'),
      studentId: sanitizeFirestoreId(msg.studentId, 'student'),
      studentName: normalizeDisplayName(msg.studentName, 'Estudante'),
      teacherId: sanitizeFirestoreId(msg.teacherId, 'teacher'),
      teacherName: normalizeDisplayName(msg.teacherName, 'Docente'),
      senderId: sanitizeFirestoreId(msg.senderId, 'sender'),
      senderRole: msg.senderRole === 'teacher' ? 'teacher' : 'student',
      message: clampString(msg.message, 1500, 'Mensagem académica'),
      timestamp: clampString(msg.timestamp, 40, 'Agora'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `academic_messages/${messageId}`);
  }
}

// ---------------------------------------------------------------------------
// 7. Non-PII Student Enrollments for Active Teachers & Admins
// ---------------------------------------------------------------------------
export function subscribeStudentEnrollmentsForStaff(
  onData: (students: StudentProfile[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'student_enrollments'),
    (snap) => {
      const students: StudentProfile[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          role: 'student',
          id: String(data.studentId || d.id),
          name: String(data.name || 'Estudante'),
          email: 'Canal Académico Interno',
          targetUniversity: String(data.targetUniversity || 'UEM'),
          targetCourse: String(data.targetCourse || 'Ensino Superior'),
          targetYear: 2025,
          targetCutoffScore: 14.0,
          enrolledSubjects: Array.isArray(data.enrolledSubjects)
            ? data.enrolledSubjects.map(String)
            : ['Matemática'],
        };
      });
      onData(students);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'student_enrollments')
  );
}

// ---------------------------------------------------------------------------
// 8. Admin Management & Atomic Teacher Invitation Activation
// ---------------------------------------------------------------------------
export function subscribeAdminManagementData(callbacks: {
  onTeachers: (teachers: TeacherProfile[]) => void;
  onInvitations: (invitations: TeacherInvitation[]) => void;
  onAuditLogs: (logs: AuditLogEntry[]) => void;
  onUsers?: (users: StudentProfile[]) => void;
}): Unsubscribe {
  const unsubTeachers = onSnapshot(
    collection(db, 'teachers'),
    (snap) => {
      const items: TeacherProfile[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          role: 'teacher',
          id: String(data.uid || d.id),
          name: String(data.name || 'Docente'),
          email: String(data.email || ''),
          phone: data.phone ? String(data.phone) : undefined,
          institution: String(data.institution || 'UEM'),
          titleOrRank: data.titleOrRank ? String(data.titleOrRank) : undefined,
          specialties: Array.isArray(data.specialties) ? data.specialties.map(String) : ['Matemática'],
          permissions: Array.isArray(data.permissions) && data.permissions.length > 0
            ? data.permissions.map(String)
            : DEFAULT_TEACHER_PERMISSIONS,
          academicBio: data.academicBio ? String(data.academicBio) : undefined,
          nuitOrStaffId: data.nuitOrStaffId ? String(data.nuitOrStaffId) : undefined,
          status: (data.status as TeacherAccountStatus) || 'ACTIVE',
          invitedBy: data.invitedBy ? String(data.invitedBy) : undefined,
          suspensionReason: data.suspensionReason ? String(data.suspensionReason) : undefined,
        };
      });
      callbacks.onTeachers(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'teachers')
  );

  const unsubInvites = onSnapshot(
    collection(db, 'invitations'),
    (snap) => {
      const items: TeacherInvitation[] = snap.docs.map((d) => d.data() as TeacherInvitation);
      callbacks.onInvitations(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'invitations')
  );

  const unsubLogs = onSnapshot(
    collection(db, 'audit_logs'),
    (snap) => {
      const items: AuditLogEntry[] = snap.docs.map((d) => d.data() as AuditLogEntry);
      callbacks.onAuditLogs(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'audit_logs')
  );

  let unsubUsers: Unsubscribe = () => {};
  if (callbacks.onUsers) {
    unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const students: StudentProfile[] = snap.docs
          .filter((d) => d.data().role === 'student')
          .map((d) => {
            const data = d.data();
            return {
              role: 'student',
              id: String(data.uid || d.id),
              name: String(data.name || 'Estudante'),
              email: String(data.email || ''),
              phone: data.phone ? String(data.phone) : undefined,
              targetUniversity: String(data.targetUniversity || 'UEM'),
              targetCourse: String(data.targetCourse || 'Engenharia Informática'),
              targetYear: typeof data.targetYear === 'number' ? data.targetYear : 2025,
              targetCutoffScore: typeof data.targetCutoffScore === 'number' ? data.targetCutoffScore : 14.5,
              secondarySchool: data.secondarySchool ? String(data.secondarySchool) : undefined,
              province: data.province ? String(data.province) : undefined,
              enrolledSubjects: Array.isArray(data.enrolledSubjects)
                ? data.enrolledSubjects.map(String)
                : ['Matemática'],
              accountStatus: data.accountStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
              suspensionReason: data.suspensionReason ? String(data.suspensionReason) : undefined,
            };
          });
        callbacks.onUsers?.(students);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );
  }

  return () => {
    unsubTeachers();
    unsubInvites();
    unsubLogs();
    unsubUsers();
  };
}

export async function updateStudentStatusInCloud(
  studentId: string,
  accountStatus: 'ACTIVE' | 'SUSPENDED',
  suspensionReason?: string
): Promise<void> {
  const safeId = sanitizeFirestoreId(studentId, 'student');
  try {
    await updateDoc(
      doc(db, 'users', safeId),
      compactObject({
        accountStatus,
        suspensionReason: suspensionReason ? clampString(suspensionReason, 300) : '',
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${safeId}`);
  }
}

export async function createInvitationInCloud(
  invite: TeacherInvitation,
  adminUid: string
): Promise<void> {
  const invId = sanitizeFirestoreId(invite.id, 'inv');
  const safeAdminUid = sanitizeFirestoreId(adminUid, 'admin');
  const cleanSpecialties =
    invite.specialties && invite.specialties.length > 0
      ? invite.specialties.slice(0, 10)
      : ['Matemática'];

  const parsedExpiryMs = invite.expiresAtIso ? Date.parse(invite.expiresAtIso) : NaN;
  const expiresAtTimestamp = !Number.isNaN(parsedExpiryMs)
    ? Timestamp.fromMillis(parsedExpiryMs)
    : undefined;

  try {
    await setDoc(
      doc(db, 'invitations', invId),
      compactObject({
        id: invId,
        email: normalizeEmail(invite.email, invId),
        fullName: invite.fullName ? clampString(invite.fullName, 120) : undefined,
        institution: clampString(invite.institution, 140, 'UEM'),
        specialties: cleanSpecialties,
        token: clampString(invite.token, 64, 'MZ-PROF-TOKEN'),
        status: invite.status === 'PENDING' ? 'PENDING' : 'INVITED',
        invitedByAdminUid: safeAdminUid,
        invitedByAdminEmail: normalizeEmail(invite.invitedByAdminEmail, safeAdminUid),
        invitedByAdminName: invite.invitedByAdminName
          ? clampString(invite.invitedByAdminName, 120)
          : undefined,
        expiresAt: clampString(invite.expiresAt, 64),
        expiresAtIso: invite.expiresAtIso ? clampString(invite.expiresAtIso, 64) : undefined,
        expiresAtTimestamp,
        permissions:
          invite.permissions && invite.permissions.length > 0
            ? invite.permissions.slice(0, 12)
            : undefined,
        inviteLink: clampString(invite.inviteLink, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `invitations/${invId}`);
  }
}

export async function updateInvitationInCloud(
  invId: string,
  patch: {
    status?: 'INVITED' | 'PENDING' | 'EXPIRED' | 'REVOKED';
    expiresAt?: string;
    expiresAtIso?: string;
  }
): Promise<void> {
  const safeId = sanitizeFirestoreId(invId, 'inv');
  const parsedExpiryMs = patch.expiresAtIso ? Date.parse(patch.expiresAtIso) : NaN;
  const expiresAtTimestamp = !Number.isNaN(parsedExpiryMs)
    ? Timestamp.fromMillis(parsedExpiryMs)
    : undefined;
  try {
    await updateDoc(
      doc(db, 'invitations', safeId),
      compactObject({
        status: patch.status,
        expiresAt: patch.expiresAt ? clampString(patch.expiresAt, 64) : undefined,
        expiresAtIso: patch.expiresAtIso ? clampString(patch.expiresAtIso, 64) : undefined,
        expiresAtTimestamp,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `invitations/${safeId}`);
  }
}

export async function updateTeacherInCloud(
  teacherId: string,
  patch: {
    name?: string;
    phone?: string;
    institution?: string;
    titleOrRank?: string;
    specialties?: string[];
    permissions?: string[];
    academicBio?: string;
    status?: 'INVITED' | 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
    suspensionReason?: string;
  }
): Promise<void> {
  const safeId = sanitizeFirestoreId(teacherId, 'tch');
  try {
    await updateDoc(
      doc(db, 'teachers', safeId),
      compactObject({
        name: patch.name ? normalizeDisplayName(patch.name) : undefined,
        phone: patch.phone !== undefined ? clampString(patch.phone, 32) : undefined,
        institution: patch.institution ? clampString(patch.institution, 140) : undefined,
        titleOrRank: patch.titleOrRank !== undefined ? clampString(patch.titleOrRank, 120) : undefined,
        specialties:
          patch.specialties && patch.specialties.length > 0
            ? patch.specialties.slice(0, 10)
            : undefined,
        permissions:
          patch.permissions && patch.permissions.length > 0
            ? patch.permissions.slice(0, 12)
            : undefined,
        academicBio: patch.academicBio !== undefined ? clampString(patch.academicBio, 600) : undefined,
        status: patch.status,
        suspensionReason:
          patch.suspensionReason !== undefined ? clampString(patch.suspensionReason, 300) : undefined,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `teachers/${safeId}`);
  }
}

export async function fetchInvitedTeacherTokensForEmail(
  userEmail: string
): Promise<TeacherInvitation[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'invitations'), where('email', '==', userEmail.trim().toLowerCase()))
    );
    return snap.docs.map((d) => d.data() as TeacherInvitation);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `invitations?email=${userEmail}`);
  }
}

export async function acceptTeacherInvitationAtomically(params: {
  firebaseUser: FirebaseUser;
  invitation: TeacherInvitation;
  teacherName: string;
  phone?: string;
  staffId?: string;
}): Promise<TeacherProfile> {
  const { firebaseUser, invitation, teacherName, phone, staffId } = params;

  if (invitation.status === 'USED' || invitation.status === 'REVOKED' || isInvitationExpired(invitation)) {
    throw new Error('Este convite já não se encontra válido ou expirou.');
  }

  const uid = sanitizeFirestoreId(firebaseUser.uid, 'tch');
  const invId = sanitizeFirestoreId(invitation.id, 'inv');
  const email = (firebaseUser.email || invitation.email).trim().toLowerCase();
  const cleanName = normalizeDisplayName(teacherName, 'Docente');
  const cleanPhone = phone ? clampString(phone, 32) : undefined;
  const cleanInstitution = clampString(invitation.institution, 140, 'Universidade Eduardo Mondlane (UEM)');
  const cleanSpecialties =
    invitation.specialties && invitation.specialties.length > 0
      ? invitation.specialties.slice(0, 10)
      : ['Matemática'];

  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);

    const batch = writeBatch(db);

    // 1. Mark invitation as USED atomically
    batch.update(doc(db, 'invitations', invId), {
      status: 'USED',
      usedByUid: uid,
      updatedAt: serverTimestamp(),
    });

    // 2. Create /teachers/{uid} with ACTIVE status and exact invited permissions
    const cleanPermissions =
      invitation.permissions && invitation.permissions.length > 0
        ? invitation.permissions.slice(0, 12)
        : DEFAULT_TEACHER_PERMISSIONS;
    batch.set(
      doc(db, 'teachers', uid),
      compactObject({
        uid,
        role: 'teacher',
        name: cleanName,
        email,
        phone: cleanPhone,
        institution: cleanInstitution,
        titleOrRank: 'Docente Convidado e Homologado',
        specialties: cleanSpecialties,
        permissions: cleanPermissions,
        nuitOrStaffId: staffId ? clampString(staffId, 40) : undefined,
        status: 'ACTIVE',
        invitedBy: clampString(invitation.invitedByAdminEmail, 160),
        invitationId: invId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // 3. Create or upgrade /users/{uid} to role: 'teacher'
    if (userSnap.exists()) {
      batch.update(
        userRef,
        compactObject({
          role: 'teacher',
          name: cleanName,
          phone: cleanPhone,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      batch.set(
        userRef,
        compactObject({
          uid,
          role: 'teacher',
          name: cleanName,
          email,
          phone: cleanPhone,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    await batch.commit();

    return {
      role: 'teacher',
      id: uid,
      name: cleanName,
      email,
      phone: cleanPhone,
      institution: cleanInstitution,
      titleOrRank: 'Docente Convidado e Homologado',
      specialties: cleanSpecialties,
      permissions: invitation.permissions && invitation.permissions.length > 0
        ? invitation.permissions
        : DEFAULT_TEACHER_PERMISSIONS,
      nuitOrStaffId: staffId ? clampString(staffId, 40) : undefined,
      status: 'ACTIVE',
      invitedBy: invitation.invitedByAdminEmail,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teachers/${uid}`);
  }
}

export async function logAuditEventToCloud(
  entry: AuditLogEntry,
  actorUid: string
): Promise<void> {
  const logId = sanitizeFirestoreId(entry.id, 'log');
  const safeActorUid = sanitizeFirestoreId(actorUid, 'actor');
  const allowedStatuses = ['SUCESSO', 'AVISO', 'SEGURANÇA'];
  const status = allowedStatuses.includes(entry.status) ? entry.status : 'SUCESSO';

  try {
    await setDoc(
      doc(db, 'audit_logs', logId),
      compactObject({
        id: logId,
        actorUid: safeActorUid,
        timestamp: clampString(entry.timestamp, 64, new Date().toLocaleTimeString('pt-MZ')),
        action: clampString(entry.action, 160, 'EVENTO_SISTEMA'),
        userEmail: clampString(entry.userEmail, 160, BOOTSTRAPPED_ADMIN_EMAIL),
        details: clampString(entry.details, 800, 'Operação registada.'),
        status,
        adminResponsible: entry.adminResponsible
          ? clampString(entry.adminResponsible, 160)
          : undefined,
        affectedUserEmail: entry.affectedUserEmail
          ? clampString(entry.affectedUserEmail, 160)
          : undefined,
        operationType: entry.operationType ? clampString(entry.operationType, 80) : undefined,
        previousStatus: entry.previousStatus ? clampString(entry.previousStatus, 40) : undefined,
        newStatus: entry.newStatus ? clampString(entry.newStatus, 40) : undefined,
        createdAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audit_logs/${logId}`);
  }
}
