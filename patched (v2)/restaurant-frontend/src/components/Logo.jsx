// The Savoria logo: a plate with a fork on the left and a knife on the right.
// It is drawn with SVG, and takes its colour from the text colour around it.
export default function Logo({ size = 32, className }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="32" cy="32" r="12" />
      <circle cx="32" cy="32" r="7" strokeWidth="2" />
      {/* fork */}
      <path d="M12 16v10a3 3 0 0 0 3 3v19M9 16v8M15 16v8" />
      {/* knife */}
      <path d="M52 48V16c-4 2-6 8-6 14v3h6" />
    </svg>
  );
}
