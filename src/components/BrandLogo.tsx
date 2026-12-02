import React from 'react';

export const BRAND_NAME = 'MEDICARE PLUS';
export const BRAND_LOGO_URL = '/assets/aistudio/istockphoto-1321617070-612x612_7b2513a2.jpg';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showText?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-6 h-6 rounded-md',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-14 h-14 rounded-2xl',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  showText = false,
  subtitle,
  className = '',
}) => {
  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <span
        className={`${SIZE_CLASSES[size]} bg-white border border-slate-200 dark:border-slate-700 overflow-hidden inline-flex items-center justify-center shrink-0 aspect-square`}
      >
        <img
          src={BRAND_LOGO_URL}
          alt="MEDICARE PLUS"
          className="w-full h-full object-contain block"
          loading="eager"
        />
      </span>
      {showText && (
        <span className="flex flex-col text-left leading-tight min-w-0">
          <span className="font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            {BRAND_NAME}
          </span>
          {subtitle && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
};
