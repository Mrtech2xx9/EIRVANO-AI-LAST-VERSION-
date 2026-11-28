import React from 'react';
import {
  Atom,
  BookOpen,
  Calculator,
  Compass,
  Dna,
  FlaskConical,
  Globe2,
  Languages,
  Laptop,
  Leaf,
  Palette,
  Sparkles,
} from 'lucide-react';
import { CloudMediaImg } from './CloudMediaImg';

export const SUBJECT_ICON_OPTIONS = [
  { key: 'BookOpen', label: 'Book' },
  { key: 'Calculator', label: 'Mathematics' },
  { key: 'Atom', label: 'Physics / Science' },
  { key: 'FlaskConical', label: 'Chemistry' },
  { key: 'Dna', label: 'Biology' },
  { key: 'Globe2', label: 'Social Science' },
  { key: 'Languages', label: 'Languages' },
  { key: 'Leaf', label: 'EVS / Nature' },
  { key: 'Laptop', label: 'ICT / Computer' },
  { key: 'Compass', label: 'Geography / Geometry' },
  { key: 'Palette', label: 'Arts' },
  { key: 'Sparkles', label: 'General' },
] as const;

export function SubjectIcon({
  iconName,
  imageUrl,
  alt,
  className = 'w-5 h-5',
  boxClassName = 'w-10 h-10 rounded-xl',
}: {
  iconName?: string;
  imageUrl?: string;
  alt: string;
  className?: string;
  boxClassName?: string;
}) {
  if (imageUrl) {
    return (
      <CloudMediaImg
        src={imageUrl}
        alt={alt}
        className={`${boxClassName} object-cover border border-slate-200 dark:border-[#45C8FF]/30 shrink-0`}
      />
    );
  }

  const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
    BookOpen,
    Calculator,
    Atom,
    FlaskConical,
    Dna,
    Globe2,
    Languages,
    Leaf,
    Laptop,
    Compass,
    Palette,
    Sparkles,
  };

  const IconComp = (iconName && iconMap[iconName]) || BookOpen;

  return (
    <span
      className={`${boxClassName} inline-flex items-center justify-center bg-sky-50 dark:bg-gradient-to-br dark:from-[#4F8CFF]/25 dark:to-[#A855F7]/20 border border-sky-200 dark:border-[#45C8FF]/30 text-sky-700 dark:text-[#45C8FF] shrink-0`}
    >
      <IconComp className={className} />
    </span>
  );
}
