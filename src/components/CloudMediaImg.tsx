import React from 'react';
import { useCloudFileUrl } from '../lib/cloudFileStorage';

interface CloudMediaImgProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  fallbackSrc?: string;
}

export function CloudMediaImg({ src, fallbackSrc = '', alt = '', className = '', ...rest }: CloudMediaImgProps) {
  const { url } = useCloudFileUrl(src);
  const finalSrc = url || (!src?.startsWith('cloudfile://') ? src || fallbackSrc : fallbackSrc);

  if (!finalSrc) {
    return <span className={`inline-block bg-slate-800/40 animate-pulse ${className}`} aria-label={alt} />;
  }

  return <img src={finalSrc} alt={alt} referrerPolicy="no-referrer" className={className} {...rest} />;
}
