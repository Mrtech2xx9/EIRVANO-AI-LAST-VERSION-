import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider, OWNER_EMAIL } from '../lib/firebase';
import { setDriveAccessToken } from '../lib/googleDriveService';
import {
  seedCurriculumToFirestoreIfNeeded,
  subscribeChapters,
  subscribeCompletedChapters,
  subscribeMaterials,
  subscribePublicCollection,
  subscribeSiteSettings,
  subscribeStudentProgress,
  subscribeTestAttempts,
  subscribeTests,
  subscribeUploadHistory,
  syncUserOnSignIn,
  updateUserPreferences,
} from '../lib/firestoreService';
import { scheduleAutoWarmOfflineContent } from '../lib/offlineSync';
import {
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_SITE_SETTINGS,
  SEED_ACADEMIC_YEARS,
  SEED_CLASSES,
  SEED_CURRICULA,
} from '../data/curriculumSeed';
import {
  AcademicYear,
  AiStatusInfo,
  Chapter,
  ClassLevel,
  CompletedChapter,
  Curriculum,
  CurriculumId,
  LanguageCode,
  Material,
  SiteSettings,
  StudentProgress,
  Subject,
  Test,
  TestAttempt,
  UploadHistoryLog,
  UserProfile,
} from '../types';

export type AppRoute = 'home' | 'classes' | 'subjects' | 'explore' | 'videos' | 'library' | 'tests' | 'dashboard' | 'owner';

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  isOwner: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  route: AppRoute;
  setRoute: (route: AppRoute) => void;

  siteSettings: SiteSettings;

  selectedCurriculum: CurriculumId;
  setSelectedCurriculum: (id: CurriculumId) => void;
  selectedYear: string;
  setSelectedYear: (year: string) => void;
  selectedClass: number;
  setSelectedClass: (cls: number) => void;
  selectedSubjectId: string;
  setSelectedSubjectId: (id: string) => void;
  selectedChapterId: string;
  setSelectedChapterId: (id: string) => void;

  curricula: Curriculum[];
  academicYears: AcademicYear[];
  classes: ClassLevel[];
  subjects: Subject[];
  chapters: Chapter[];
  materials: Material[];
  tests: Test[];
  uploadHistory: UploadHistoryLog[];
  studentProgress: StudentProgress[];
  completedChapters: CompletedChapter[];
  testAttempts: TestAttempt[];

  aiStatus: AiStatusInfo;
  refreshAiStatus: () => Promise<void>;
  syncSeedToCloud: () => Promise<number>;
  activeVideoMaterial: Material | null;
  setActiveVideoMaterial: (m: Material | null) => void;
  activePdfMaterial: Material | null;
  setActivePdfMaterial: (m: Material | null) => void;
  activeTestToTake: Test | null;
  setActiveTestToTake: (t: Test | null) => void;
  aiDrawerOpen: boolean;
  setAiDrawerOpen: (open: boolean) => void;
  customAiModalOpen: boolean;
  setCustomAiModalOpen: (open: boolean) => void;
  openAiAssistant: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('ssh_theme_v2');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'dark';
  });

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('eirvano_lang');
      if (saved === 'en' || saved === 'ml') return saved;
    }
    return 'en';
  });
  const [route, setRouteState] = useState<AppRoute>('home');

  const setRoute = (nextRoute: AppRoute) => {
    setRouteState(nextRoute);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const [selectedCurriculum, setSelectedCurriculumState] = useState<CurriculumId>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('eirvano_curriculum');
      if (saved === 'kerala_scert' || saved === 'cbse_ncert') return saved;
    }
    return 'kerala_scert';
  });
  const [selectedYear, setSelectedYear] = useState<string>(DEFAULT_ACADEMIC_YEAR);
  const [selectedClass, setSelectedClassState] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem('eirvano_class');
      const parsed = raw ? parseInt(raw, 10) : NaN;
      if (!isNaN(parsed) && parsed >= 1 && parsed <= 10) return parsed;
    }
    return 10;
  });
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedChapterId, setSelectedChapterId] = useState<string>('');

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [remoteCurricula, setRemoteCurricula] = useState<Curriculum[]>([]);
  const [remoteYears, setRemoteYears] = useState<AcademicYear[]>([]);
  const [remoteClasses, setRemoteClasses] = useState<ClassLevel[]>([]);
  const [remoteSubjects, setRemoteSubjects] = useState<Subject[]>([]);
  const [remoteChapters, setRemoteChapters] = useState<Chapter[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [tests, setTests] = useState<Test[]>([]);
  const [uploadHistory, setUploadHistory] = useState<UploadHistoryLog[]>([]);
  const [studentProgress, setStudentProgress] = useState<StudentProgress[]>([]);
  const [completedChapters, setCompletedChapters] = useState<CompletedChapter[]>([]);
  const [testAttempts, setTestAttempts] = useState<TestAttempt[]>([]);

  const [activeVideoMaterial, setActiveVideoMaterial] = useState<Material | null>(null);
  const [activePdfMaterial, setActivePdfMaterial] = useState<Material | null>(null);
  const [activeTestToTake, setActiveTestToTake] = useState<Test | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [customAiModalOpen, setCustomAiModalOpen] = useState(false);

  const [aiStatus, setAiStatus] = useState<AiStatusInfo>({
    configured: false,
    providerMode: 'unconfigured',
    endpointHost: null,
    modelName: null,
    verified: false,
    lastCheckedAt: null,
    lastError: null,
  });

  const isOwner = useMemo(() => {
    return Boolean(
      user &&
        user.emailVerified &&
        user.email &&
        user.email.toLowerCase() === OWNER_EMAIL.toLowerCase()
    );
  }, [user]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    window.localStorage.setItem('ssh_theme_v2', theme);
  }, [theme]);

  useEffect(() => {
    const rawName = siteSettings.siteName?.trim();
    const isDefaultBrand = !rawName || rawName === 'Smart Study Hub' || rawName === 'EIRVANO AI';
    document.title = isDefaultBrand
      ? 'EIRVANO AI – Intelligent AI Assistant'
      : `${rawName} – Intelligent AI Assistant`;

    document.documentElement.lang = language === 'ml' ? 'ml' : 'en';

    const canonicalUrl =
      window.location.hostname === 'mrtech2xx9.github.io'
        ? 'https://mrtech2xx9.github.io/EIRVANO-AI-LAST-VERSION-/'
        : `${window.location.origin}${window.location.pathname}`;
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = canonicalUrl;
  }, [siteSettings.siteName, language]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const refreshAiStatus = async () => {
    try {
      const res = await fetch('/api/ai/status');
      if (res.ok) {
        const data = (await res.json()) as AiStatusInfo;
        setAiStatus(data);
      }
    } catch {
      // ignore network error
    }
  };

  useEffect(() => {
    void refreshAiStatus();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.email) {
        try {
          const profile = await syncUserOnSignIn({
            uid: currentUser.uid,
            email: currentUser.email,
            displayName: currentUser.displayName || currentUser.email.split('@')[0] || 'Student',
            emailVerified: currentUser.emailVerified,
          });
          setUserProfile(profile);
          if (typeof window !== 'undefined') {
            if (!window.localStorage.getItem('eirvano_lang') && profile.language) {
              setLanguageState(profile.language);
            }
            if (!window.localStorage.getItem('eirvano_curriculum') && profile.preferredCurriculum) {
              setSelectedCurriculumState(profile.preferredCurriculum);
            }
            if (!window.localStorage.getItem('eirvano_class') && profile.preferredClass) {
              setSelectedClassState(profile.preferredClass);
            }
          }
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else {
        setUserProfile(null);
        setStudentProgress([]);
        setCompletedChapters([]);
        setTestAttempts([]);
        setUploadHistory([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Live Firestore subscriptions for Site Settings, Curricula, Academic Years, Classes & Subjects
  useEffect(() => {
    const uSite = subscribeSiteSettings(setSiteSettings);
    const u1 = subscribePublicCollection<Curriculum>('curricula', setRemoteCurricula);
    const u2 = subscribePublicCollection<AcademicYear>('academicYears', setRemoteYears);
    const u3 = subscribePublicCollection<ClassLevel>('classes', setRemoteClasses);
    const u4 = subscribePublicCollection<Subject>('subjects', setRemoteSubjects);
    return () => {
      uSite();
      u1();
      u2();
      u3();
      u4();
    };
  }, []);

  // Chapters, Materials & Tests real-time sync (Owner sees archived + published; Student sees published only)
  useEffect(() => {
    const uChap = subscribeChapters(isOwner, setRemoteChapters);
    const uMat = subscribeMaterials(isOwner, setMaterials);
    const uTests = subscribeTests(isOwner, setTests);
    return () => {
      uChap();
      uMat();
      uTests();
    };
  }, [isOwner]);

  // Background offline warm-up for PDFs, docs, thumbnails & test questions
  useEffect(() => {
    if (materials.length > 0 || tests.length > 0) {
      scheduleAutoWarmOfflineContent(materials, tests);
    }
  }, [materials, tests]);

  // Owner upload history subscription
  useEffect(() => {
    if (!isOwner) {
      setUploadHistory([]);
      return;
    }
    const unsub = subscribeUploadHistory((logs) => {
      setUploadHistory(logs);
    });
    return () => unsub();
  }, [isOwner]);

  // Student personal progress subscriptions
  useEffect(() => {
    if (!user) return;
    const u1 = subscribeStudentProgress(user.uid, setStudentProgress);
    const u2 = subscribeCompletedChapters(user.uid, setCompletedChapters);
    const u3 = subscribeTestAttempts(user.uid, setTestAttempts);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [user]);

  const curricula = useMemo(() => {
    const map = new Map<string, Curriculum>();
    SEED_CURRICULA.forEach((c) => map.set(c.id, c));
    remoteCurricula.forEach((c) => map.set(c.id, c));
    return Array.from(map.values());
  }, [remoteCurricula]);

  const academicYears = useMemo(() => {
    const map = new Map<string, AcademicYear>();
    SEED_ACADEMIC_YEARS.forEach((y) => map.set(y.id, y));
    remoteYears.forEach((y) => map.set(y.id, y));
    return Array.from(map.values());
  }, [remoteYears]);

  // Preloaded 20 classes (Class 1–10 for Kerala SCERT & CBSE)
  const classes = useMemo(() => {
    const map = new Map<string, ClassLevel>();
    SEED_CLASSES.forEach((c) => map.set(c.id, c));
    remoteClasses.forEach((c) => map.set(c.id, c));
    return Array.from(map.values()).sort((a, b) => a.classNumber - b.classNumber);
  }, [remoteClasses]);

  // Subjects come 100% live from Firestore (full Owner control — add/edit/reorder/delete)
  const subjects = useMemo(() => {
    return [...remoteSubjects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
  }, [remoteSubjects]);

  // Chapters come 100% live from Firestore (zero fake placeholder chapters)
  const chapters = useMemo(() => {
    return [...remoteChapters]
      .filter((ch) => !(ch.id.endsWith('_ch1_verify') && ch.name.includes('Pending Owner Verification')))
      .sort((a, b) => (a.order ?? a.chapterNumber ?? 0) - (b.order ?? b.chapterNumber ?? 0));
  }, [remoteChapters]);

  // Keep selectedSubjectId and selectedChapterId aligned when curriculum or class changes
  useEffect(() => {
    const matchingSubjects = subjects.filter(
      (s) => s.curriculumId === selectedCurriculum && s.classNumber === selectedClass
    );
    if (matchingSubjects.length > 0 && !matchingSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(matchingSubjects[0].id);
    } else if (matchingSubjects.length === 0 && selectedSubjectId !== '') {
      setSelectedSubjectId('');
    }
  }, [selectedCurriculum, selectedClass, subjects, selectedSubjectId]);

  useEffect(() => {
    const matchingChapters = chapters.filter((ch) => ch.subjectId === selectedSubjectId);
    if (selectedChapterId && !matchingChapters.some((ch) => ch.id === selectedChapterId)) {
      setSelectedChapterId('');
    }
  }, [selectedSubjectId, chapters, selectedChapterId]);

  const setLanguage = (lang: LanguageCode) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem('eirvano_lang', lang);
    } catch {
      // ignore
    }
    if (user) {
      void updateUserPreferences(user.uid, { language: lang });
    }
  };

  const setSelectedCurriculum = (id: CurriculumId) => {
    setSelectedCurriculumState(id);
    try {
      window.localStorage.setItem('eirvano_curriculum', id);
    } catch {
      // ignore
    }
    if (user) {
      void updateUserPreferences(user.uid, { preferredCurriculum: id });
    }
  };

  const setSelectedClass = (cls: number) => {
    setSelectedClassState(cls);
    try {
      window.localStorage.setItem('eirvano_class', String(cls));
    } catch {
      // ignore
    }
    if (user) {
      void updateUserPreferences(user.uid, { preferredClass: cls });
    }
  };

  const signInWithGoogle = async () => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setDriveAccessToken(credential.accessToken);
      }
    } catch (err) {
      console.warn('Google sign-in skipped or unavailable on this origin:', err instanceof Error ? err.message : err);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setDriveAccessToken(null);
    if (route === 'owner' || route === 'dashboard') {
      setRoute('home');
    }
  };

  const syncSeedToCloud = async () => {
    const res = await seedCurriculumToFirestoreIfNeeded();
    return res.seededCount;
  };

  const openAiAssistant = () => {
    const customUrl = siteSettings.customAiUrl?.trim();
    if (customUrl) {
      setAiDrawerOpen(false);
      setCustomAiModalOpen(true);
    } else {
      setCustomAiModalOpen(false);
      setAiDrawerOpen(true);
    }
  };

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        userProfile,
        isOwner,
        signInWithGoogle,
        logout,
        theme,
        toggleTheme,
        language,
        setLanguage,
        route,
        setRoute,
        siteSettings,
        selectedCurriculum,
        setSelectedCurriculum,
        selectedYear,
        setSelectedYear,
        selectedClass,
        setSelectedClass,
        selectedSubjectId,
        setSelectedSubjectId,
        selectedChapterId,
        setSelectedChapterId,
        curricula,
        academicYears,
        classes,
        subjects,
        chapters,
        materials,
        tests,
        uploadHistory,
        studentProgress,
        completedChapters,
        testAttempts,
        aiStatus,
        refreshAiStatus,
        syncSeedToCloud,
        activeVideoMaterial,
        setActiveVideoMaterial,
        activePdfMaterial,
        setActivePdfMaterial,
        activeTestToTake,
        setActiveTestToTake,
        aiDrawerOpen,
        setAiDrawerOpen,
        customAiModalOpen,
        setCustomAiModalOpen,
        openAiAssistant,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
