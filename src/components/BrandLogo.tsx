export function BrandLogo({ className = '', showText = true }: { className?: string; showText?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="10" fill="#059669" />
        {/* Botanical leaf combined with crisp neural nutrition node */}
        <path
          d="M11 24.5C11 16.5 16.5 10.5 25.5 10C25.5 19.5 19.8 25 11 24.5Z"
          fill="#FFFFFF"
          fillOpacity="0.95"
        />
        <path
          d="M11.5 24.5C15.5 20.5 19 16.5 24 11.5"
          stroke="#059669"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="17.5" cy="18" r="1.9" fill="#F59E0B" />
        <circle cx="21.5" cy="14" r="1.4" fill="#059669" />
      </svg>
      {showText && (
        <span className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-[17px]">
          NutriGuide <span className="text-emerald-600 dark:text-emerald-400">AI</span>
        </span>
      )}
    </span>
  );
}
