import { cn } from '../utils';

export default function LoadingSpinner({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-4 flex-shrink-0 animate-spin rounded-full border-2 border-text-secondary border-t-transparent',
        className
      )}
    />
  );
}
