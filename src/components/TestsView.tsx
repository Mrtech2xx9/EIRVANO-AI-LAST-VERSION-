import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  submitTestAttemptRecord,
  subscribeTestQuestions,
} from '../lib/firestoreService';
import {
  TEST_CATEGORY_LABELS,
  Test,
  TestAttempt,
  TestAttemptResponse,
  TestCategory,
  TestQuestion,
} from '../types';

const CATEGORIES: TestCategory[] = [
  'chapter_test',
  'practice_test',
  'unit_test',
  'monthly_test',
  'model_exam',
  'revision_test',
];

export function TestsView() {
  const {
    user,
    isOwner,
    language,
    selectedCurriculum,
    setSelectedCurriculum,
    selectedClass,
    setSelectedClass,
    selectedSubjectId,
    setSelectedSubjectId,
    subjects,
    tests,
    testAttempts,
    activeTestToTake,
    setActiveTestToTake,
    signInWithGoogle,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<'all' | TestCategory>('all');
  const [questions, setQuestions] = useState<TestQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [startedAtMs, setStartedAtMs] = useState<number>(0);
  const [submittedAttempt, setSubmittedAttempt] = useState<TestAttempt | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const publishedTests = useMemo(
    () => tests.filter((t) => t.status === 'published'),
    [tests]
  );

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.curriculumId === selectedCurriculum && s.classNumber === selectedClass),
    [subjects, selectedCurriculum, selectedClass]
  );

  const filteredTests = useMemo(() => {
    return publishedTests.filter((t) => {
      if (t.curriculumId !== selectedCurriculum) return false;
      if (t.classNumber !== selectedClass) return false;
      if (selectedSubjectId && t.subjectId !== selectedSubjectId) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      return true;
    });
  }, [publishedTests, selectedCurriculum, selectedClass, selectedSubjectId, categoryFilter]);

  useEffect(() => {
    if (!activeTestToTake) {
      setQuestions([]);
      return;
    }
    setAnswers({});
    setSubmittedAttempt(null);
    setSecondsLeft(activeTestToTake.durationMinutes * 60);
    setStartedAtMs(Date.now());
    const unsub = subscribeTestQuestions(activeTestToTake.id, isOwner, setQuestions);
    return () => unsub();
  }, [activeTestToTake?.id, isOwner]);

  useEffect(() => {
    if (!activeTestToTake || submittedAttempt || questions.length === 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeTestToTake?.id, submittedAttempt, questions.length]);

  const handleStartTest = async (test: Test) => {
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!user && isOnline) {
      await signInWithGoogle();
      return;
    }
    setActiveTestToTake(test);
  };

  const evaluateAnswer = (q: TestQuestion, studentAns: string): boolean => {
    const normStudent = studentAns.trim().toLowerCase();
    const normCorrect = q.correctAnswer.trim().toLowerCase();
    if (!normStudent) return false;
    if (q.questionType === 'mcq' || q.questionType === 'true_false' || q.questionType === 'fill_blank' || q.questionType === 'match') {
      return normStudent === normCorrect;
    }
    const keywords = normCorrect
      .split(/[,;|]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (keywords.length > 1) {
      const matched = keywords.filter((k) => normStudent.includes(k));
      return matched.length >= Math.ceil(keywords.length * 0.6);
    }
    return normStudent.includes(normCorrect) || normCorrect.includes(normStudent);
  };

  const handleSubmit = async () => {
    if (!activeTestToTake || submitting || submittedAttempt) return;
    setSubmitting(true);
    try {
      let score = 0;
      let totalMarks = 0;
      const responses: TestAttemptResponse[] = questions.map((q) => {
        const studentAns = answers[q.id] || '';
        const isCorrect = evaluateAnswer(q, studentAns);
        const marksAwarded = isCorrect ? q.marks : 0;
        score += marksAwarded;
        totalMarks += q.marks;
        return {
          questionId: q.id,
          prompt: q.prompt,
          questionType: q.questionType,
          studentAnswer: studentAns,
          correctAnswer: q.correctAnswer,
          isCorrect,
          marksAwarded,
          maxMarks: q.marks,
          explanation: q.explanation,
        };
      });

      const safeTotal = Math.max(1, totalMarks || activeTestToTake.totalMarks);
      const percentage = Math.round((score / safeTotal) * 100);
      const timeSpentSeconds = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));

      const attemptObj: Omit<TestAttempt, 'id' | 'uid' | 'submittedAt'> = {
        testId: activeTestToTake.id,
        testTitle: activeTestToTake.title,
        curriculumId: activeTestToTake.curriculumId,
        classNumber: activeTestToTake.classNumber,
        subjectId: activeTestToTake.subjectId,
        chapterId: activeTestToTake.chapterId,
        category: activeTestToTake.category,
        score,
        totalMarks: safeTotal,
        percentage,
        responses,
        timeSpentSeconds,
      };

      await submitTestAttemptRecord(user?.uid || 'guest_offline', attemptObj);

      setSubmittedAttempt({
        ...attemptObj,
        uid: user?.uid || 'guest_offline',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (activeTestToTake) {
    return (
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
        <div className="glass-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 dark:text-[#45C8FF]">
              {TEST_CATEGORY_LABELS[activeTestToTake.category][language]} · Class {activeTestToTake.classNumber}
            </div>
            <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
              {activeTestToTake.title}
            </h1>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            {!submittedAttempt && (
              <div className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white/70 dark:bg-[#070912]/80 font-mono-tabular text-sm font-semibold">
                <Clock className="w-4 h-4 text-[#45C8FF]" />
                <span>{formatTimer(secondsLeft)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveTestToTake(null);
                setSubmittedAttempt(null);
              }}
              className="btn-3d px-3.5 min-h-[40px] text-xs font-medium rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 hover:bg-slate-50 dark:hover:bg-[#171D30] cursor-pointer"
            >
              Exit Test
            </button>
          </div>
        </div>

        {submittedAttempt ? (
          <div className="space-y-6">
            <div className="glass-card rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 sm:gap-6">
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500 dark:text-[#A0A8BC]">Test Result</div>
                <div className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#E7C84B] tabular-nums">
                  {submittedAttempt.score} / {submittedAttempt.totalMarks} ({submittedAttempt.percentage}%)
                </div>
                <div className="text-sm text-slate-600 dark:text-[#A0A8BC] tabular-nums">
                  {submittedAttempt.score >= activeTestToTake.passMarks ? 'Passed' : 'Needs Review'} · Time spent: {formatTimer(submittedAttempt.timeSpentSeconds)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSubmittedAttempt(null);
                  setAnswers({});
                  setSecondsLeft(activeTestToTake.durationMinutes * 60);
                  setStartedAtMs(Date.now());
                }}
                className="btn-3d btn-gradient-primary inline-flex items-center gap-2 px-4 min-h-[44px] text-sm rounded-xl cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Test
              </button>
            </div>

            <div className="space-y-4">
              {submittedAttempt.responses.map((resp, idx) => (
                <div
                  key={resp.questionId}
                  className="glass-card rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                      {idx + 1}. {resp.prompt}
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-medium shrink-0 tabular-nums">
                      {resp.isCorrect ? (
                        <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          {resp.marksAwarded}/{resp.maxMarks}
                        </span>
                      ) : (
                        <span className="text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                          <XCircle className="w-4 h-4" />
                          0/{resp.maxMarks}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-xs space-y-1 text-slate-600 dark:text-[#A0A8BC]">
                    <div>
                      <span className="font-medium text-[#F5F7FF]">Your Answer:</span> {resp.studentAnswer || '(Not answered)'}
                    </div>
                    <div>
                      <span className="font-medium text-[#45C8FF]">Correct Answer:</span> {resp.correctAnswer}
                    </div>
                    {resp.explanation && (
                      <div className="pt-1">
                        <span className="font-medium text-[#E7C84B]">Explanation:</span> {resp.explanation}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : questions.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-sm text-[#A0A8BC]">
            Loading test questions...
          </div>
        ) : (
          <div className="space-y-5">
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className="glass-card rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                    {idx + 1}. {q.prompt}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-[#45C8FF] tabular-nums shrink-0">
                    {q.marks} {q.marks === 1 ? 'mark' : 'marks'}
                  </span>
                </div>

                {q.questionType === 'mcq' && q.options && (
                  <div className="space-y-2">
                    {q.options.map((opt) => (
                      <label
                        key={opt}
                        className="flex items-center gap-3 px-3 min-h-[44px] py-2.5 rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 hover:bg-slate-50 dark:hover:bg-[#101526] cursor-pointer text-sm"
                      >
                        <input
                          type="radio"
                          name={`q_${q.id}`}
                          checked={answers[q.id] === opt}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className="accent-[#45C8FF] shrink-0"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.questionType === 'true_false' && (
                  <div className="flex gap-3">
                    {['True', 'False'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        className={`btn-3d flex-1 sm:flex-none px-5 min-h-[44px] text-xs font-medium rounded-lg border cursor-pointer ${
                          answers[q.id] === opt
                            ? 'btn-gradient-primary'
                            : 'border-slate-200 dark:border-[#4F8CFF]/25 text-slate-700 dark:text-[#F5F7FF]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}

                {(q.questionType === 'fill_blank' || q.questionType === 'match' || q.questionType === 'short_answer') && (
                  <div className="space-y-2">
                    {q.questionType === 'match' && q.matchPairs && q.matchPairs.length > 0 && (
                      <div className="text-xs text-slate-600 dark:text-[#A0A8BC] bg-slate-50 dark:bg-[#070912]/60 p-3 rounded-lg space-y-1">
                        {q.matchPairs.map((pair, pIdx) => (
                          <div key={pIdx} className="flex justify-between gap-4">
                            <span>{pair.left}</span>
                            <span>{pair.right}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <input
                      type="text"
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      placeholder="Type your answer..."
                      className="w-full px-3 min-h-[44px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
                    />
                  </div>
                )}

                {q.questionType === 'long_answer' && (
                  <textarea
                    rows={4}
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="Write your detailed answer..."
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/25 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
                  />
                )}
              </div>
            ))}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="btn-3d btn-gradient-primary w-full sm:w-auto px-6 min-h-[44px] text-sm rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Test'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6 sm:space-y-8">
      {/* Filters */}
      <div className="glass-card rounded-2xl p-3.5 sm:p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Curriculum</label>
            <select
              value={selectedCurriculum}
              onChange={(e) => setSelectedCurriculum(e.target.value as 'kerala_scert' | 'cbse_ncert')}
              className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
            >
              <option value="kerala_scert">Kerala State (SCERT)</option>
              <option value="cbse_ncert">CBSE (NCERT)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Class</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(Number(e.target.value))}
              className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
            >
              {Array.from({ length: 10 }, (_, i) => i + 1).map((c) => (
                <option key={c} value={c}>Class {c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-[#A0A8BC] mb-1">Subject</label>
            <select
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              className="w-full px-3 min-h-[42px] text-sm rounded-lg border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#070912]/80 text-slate-900 dark:text-[#F5F7FF]"
            >
              <option value="">{classSubjects.length === 0 ? 'No subjects added yet' : 'All Subjects'}</option>
              {classSubjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15 flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 min-h-[40px] text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'all'
                ? 'btn-gradient-primary'
                : 'bg-slate-100 dark:bg-[#101526] text-slate-700 dark:text-[#A0A8BC]'
            }`}
          >
            All Categories
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 min-h-[40px] text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'btn-gradient-primary'
                  : 'bg-slate-100 dark:bg-[#101526] text-slate-700 dark:text-[#A0A8BC]'
              }`}
            >
              {TEST_CATEGORY_LABELS[cat][language]}
            </button>
          ))}
        </div>
      </div>

      {/* Published Tests Grid */}
      <section className="space-y-4">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-[#F5F7FF]">
          Available Online Tests ({filteredTests.length})
        </h2>

        {filteredTests.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 sm:p-10 text-center text-sm text-slate-500 dark:text-[#A0A8BC]">
            No published tests for this selection yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredTests.map((test) => (
              <div
                key={test.id}
                className="glass-card card-lift rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-1.5">
                  <div className="text-xs text-slate-500 dark:text-[#E7C84B]">
                    {TEST_CATEGORY_LABELS[test.category][language]} · Class {test.classNumber}
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
                    {test.title}
                  </h3>
                  {test.description && (
                    <p className="text-xs text-slate-600 dark:text-[#A0A8BC] line-clamp-2">
                      {test.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-[#4F8CFF]/15">
                  <span className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums">
                    {test.questionCount} Qs · {test.totalMarks} marks · {test.durationMinutes}m
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleStartTest(test)}
                    className="btn-3d btn-gradient-primary inline-flex items-center gap-1.5 px-3.5 min-h-[40px] text-xs rounded-lg cursor-pointer shrink-0"
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    Start Test
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Student Test History */}
      {user && testAttempts.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-[#F5F7FF]">
            Your Test History
          </h2>
          <div className="md:hidden space-y-2.5">
            {testAttempts.map((att, i) => (
              <div
                key={att.id || i}
                className="glass-card rounded-xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-[#F5F7FF] truncate">{att.testTitle}</div>
                  <div className="text-xs text-slate-500 dark:text-[#A0A8BC] tabular-nums mt-0.5">
                    Class {att.classNumber} · {formatTimer(att.timeSpentSeconds)}
                  </div>
                </div>
                <div className="text-right font-mono-tabular shrink-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-[#F5F7FF]">
                    {att.score}/{att.totalMarks}
                  </div>
                  <div className="text-xs text-sky-700 dark:text-[#45C8FF]">{att.percentage}%</div>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden md:block glass-card rounded-2xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-[#4F8CFF]/20 text-xs text-slate-500 dark:text-[#A0A8BC]">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">Test</th>
                  <th className="text-left px-4 py-3 font-medium">Class</th>
                  <th className="text-right px-4 py-3 font-medium">Score</th>
                  <th className="text-right px-4 py-3 font-medium">Percentage</th>
                  <th className="text-right px-4 py-3 font-medium">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#4F8CFF]/15">
                {testAttempts.map((att, i) => (
                  <tr key={att.id || i} className="hover:bg-slate-50 dark:hover:bg-[#171D30]/60">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-[#F5F7FF]">{att.testTitle}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-[#A0A8BC] tabular-nums">Class {att.classNumber}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular">
                      {att.score}/{att.totalMarks}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular text-[#45C8FF]">{att.percentage}%</td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{formatTimer(att.timeSpentSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
