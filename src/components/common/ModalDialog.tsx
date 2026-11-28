import React, { ReactNode, useEffect, useRef } from 'react';

interface ModalDialogProps {
  children: ReactNode;
  labelledBy: string;
  describedBy?: string;
  onDismiss: () => void;
  panelClassName?: string;
}

export function ModalDialog({
  children,
  labelledBy,
  describedBy,
  onDismiss,
  panelClassName = 'max-w-lg',
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Capture the opener during render, before React applies a child's autoFocus.
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  if (previouslyFocusedRef.current === null && typeof document !== 'undefined') {
    const activeElement = document.activeElement;
    if (activeElement instanceof HTMLElement) previouslyFocusedRef.current = activeElement;
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previouslyFocused = previouslyFocusedRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';

    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
      className="fixed inset-0 z-50 w-full h-full max-w-none max-h-none m-0 p-4 border-0 bg-transparent text-slate-900 flex items-center justify-center backdrop:bg-black/60 backdrop:backdrop-blur-xs"
    >
      <div className={`bg-white rounded-3xl w-full max-h-full overflow-y-auto p-6 md:p-8 shadow-2xl border border-slate-200 flex flex-col gap-4 animate-in fade-in zoom-in-95 ${panelClassName}`}>
        {children}
      </div>
    </dialog>
  );
}
