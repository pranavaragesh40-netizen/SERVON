import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface SelectOption {
  value: string;
  label: string;
  meta?: string;
}

interface SearchableGlassSelectProps {
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  emptyText?: string;
}

export const SearchableGlassSelect: React.FC<SearchableGlassSelectProps> = ({
  label,
  placeholder,
  searchPlaceholder,
  options,
  value,
  onChange,
  disabled = false,
  emptyText = 'No matching results found',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.meta && o.meta.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [open]);

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
        {label}
      </label>

      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`w-full min-h-[46px] px-3.5 rounded-2xl text-left text-sm flex items-center justify-between gap-2 bg-white/65 dark:bg-white/10 border border-black/10 dark:border-white/15 backdrop-blur-md transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-white/85 dark:hover:bg-white/15'
        }`}
      >
        <span className={`truncate ${selectedOption ? '' : 'text-slate-500 dark:text-slate-400'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`w-4 h-4 opacity-60 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute z-50 left-0 right-0 mt-1.5 liquid-glass-strong rounded-2xl p-2 shadow-2xl border border-white/60 dark:border-white/20"
          >
            <div className="flex items-center gap-2 px-3 min-h-[42px] rounded-xl bg-white/70 dark:bg-white/10 border border-black/10 dark:border-white/15 mb-1.5">
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-xs sm:text-sm outline-none placeholder:text-slate-500 dark:placeholder:text-slate-400"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear filter"
                  className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
              {filtered.length > 0 ? (
                filtered.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-left text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-sky-600 text-white font-medium'
                          : 'hover:bg-black/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="block truncate">{opt.label}</span>
                        {opt.meta && (
                          <span
                            className={`block text-[10px] ${
                              isSelected ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {opt.meta}
                          </span>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 px-3 py-4 text-center">
                  {emptyText}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
