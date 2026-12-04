export default function WizardHat({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M4 26h24"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M7 26 17.2 5.4c.5-1.1 2-1.1 2.5 0l2 4.8 4.2-1.2c1-.3 1.9.8 1.3 1.8L20.4 26H7Z"
        fill="currentColor"
      />
      <path
        d="M18.2 12.6l1.2 2.5 2.7.4-2 1.8.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.8 2.7-.4 1.2-2.5Z"
        fill="var(--color-paper)"
      />
    </svg>
  );
}