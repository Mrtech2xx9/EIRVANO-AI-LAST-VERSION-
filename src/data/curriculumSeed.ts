import { AcademicYear, ClassLevel, Curriculum, CurriculumId, SiteSettings } from '../types';

export const DEFAULT_ACADEMIC_YEAR = '2025-26';

export const DEFAULT_LOGO_URL = './assets/aistudio/file_0000000027d482089bcdc47b4c731690_ebf7901b.png';

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'public',
  siteName: 'EIRVANO AI',
  logoUrl: DEFAULT_LOGO_URL,
  tagline: 'Think · Create · Explore · Classes 1–10 (Kerala SCERT & CBSE)',
  customAiUrl: 'https://mr-tech-ai-1.ai.studio/',
  isPublic: true,
};

export const SEED_CURRICULA: Curriculum[] = [
  {
    id: 'kerala_scert',
    name: 'Kerala State (SCERT)',
    code: 'SCERT',
    board: 'State Council of Educational Research and Training, Kerala',
    description: 'Kerala State syllabus Classes 1 to 10 following SCERT Kerala textbooks (English & Malayalam medium).',
    activeEdition: 'SCERT Kerala Edition',
    isPublic: true,
  },
  {
    id: 'cbse_ncert',
    name: 'CBSE (NCERT)',
    code: 'CBSE',
    board: 'Central Board of Secondary Education / NCERT',
    description: 'CBSE curriculum Classes 1 to 10 aligned with NCERT textbooks and academic guidelines.',
    activeEdition: 'NCERT Rationalised Edition',
    isPublic: true,
  },
];

export const SEED_ACADEMIC_YEARS: AcademicYear[] = [
  {
    id: 'kerala_scert_2025_26',
    curriculumId: 'kerala_scert',
    label: '2025-26',
    edition: 'SCERT Kerala Edition',
    isCurrent: true,
    isPublic: true,
  },
  {
    id: 'kerala_scert_2026_27',
    curriculumId: 'kerala_scert',
    label: '2026-27',
    edition: 'SCERT Kerala Updated Edition',
    isCurrent: false,
    isPublic: true,
  },
  {
    id: 'cbse_ncert_2025_26',
    curriculumId: 'cbse_ncert',
    label: '2025-26',
    edition: 'NCERT Standard Edition',
    isCurrent: true,
    isPublic: true,
  },
  {
    id: 'cbse_ncert_2026_27',
    curriculumId: 'cbse_ncert',
    label: '2026-27',
    edition: 'NCERT Latest Edition',
    isCurrent: false,
    isPublic: true,
  },
];

// Preload all 20 classes (Kerala State SCERT Class 1–10 and CBSE NCERT Class 1–10)
export const SEED_CLASSES: ClassLevel[] = (['kerala_scert', 'cbse_ncert'] as CurriculumId[]).flatMap((curriculumId) =>
  Array.from({ length: 10 }, (_, idx) => {
    const classNumber = idx + 1;
    return {
      id: `${curriculumId}_class_${classNumber}`,
      curriculumId,
      academicYear: DEFAULT_ACADEMIC_YEAR,
      classNumber,
      name: `Class ${classNumber}`,
      isPublic: true,
    };
  })
);
