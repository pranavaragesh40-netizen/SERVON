import React, { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';

interface ServicePhotoProps {
  src: string;
  alt: string;
  className?: string;
  aspectClass?: string;
}

export const ServicePhoto: React.FC<ServicePhotoProps> = ({
  src,
  alt,
  className = '',
  aspectClass = 'aspect-[4/3]',
}) => {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setErrored(false);
  }, [src]);

  return (
    <div
      className={`relative overflow-hidden rounded-[18px] border border-white/75 dark:border-white/20 shadow-sm bg-slate-200/70 dark:bg-slate-800/70 ${aspectClass} ${className}`}
    >
      {!errored && src ? (
        <>
          {!loaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-200 via-slate-100 to-slate-200 dark:from-slate-800 dark:via-slate-700 dark:to-slate-800"
            />
          )}
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            loading="lazy"
            onLoad={() => setLoaded(true)}
            onError={() => setErrored(true)}
            className={`w-full h-full object-cover transition-all duration-500 ease-out group-hover:scale-[1.03] ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-sky-500/15 via-slate-500/10 to-indigo-500/15 text-slate-600 dark:text-slate-300 p-4 text-center">
          <Wrench className="w-6 h-6 opacity-70" />
          <span className="text-xs font-medium">{alt}</span>
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[18px] ring-1 ring-inset ring-white/40 dark:ring-white/10"
      />
    </div>
  );
};
