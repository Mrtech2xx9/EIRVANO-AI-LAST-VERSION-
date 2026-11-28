/**
 * Smart Study Hub — Firestore Security Rules Verification Suite (Phase 0 & 5)
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when testing locally.
 */

export const DIRTY_DOZEN_SPECS = [
  { id: 1, name: 'Self-Role Escalation', path: '/users/student_1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Role Mutation Update', path: '/users/student_1', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified Email Spoof', path: '/materials/mat_1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Draft Material Scrape', path: '/materials/draft_mat_1', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Student Material Upload', path: '/materials/mat_2', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow Ghost Field Injection', path: '/users/student_1/progress/mat_1', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Cross-Student Progress Tampering', path: '/users/student_2/testAttempts/att_1', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Client-Forged Timestamp', path: '/materials/mat_3', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Path ID Poisoning', path: '/materials/../../etc/passwd', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'PII Cross-Read', path: '/users/student_2/private/info', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Test Attempt Mutability', path: '/users/student_1/testAttempts/att_1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Upload History Tampering', path: '/uploadHistory/log_1', expected: 'PERMISSION_DENIED' },
] as const;
