'use client';

import * as React from 'react';
import { Fragment, ReactNode, useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  title?: string;
  description?: string;
}

export function Dialog({ open, onOpenChange, children, title, description }: DialogProps) {
  if (!open) return null;

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') onOpenChange(false);
  };

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onOpenChange(false);
  };

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onOpenChange]);

  return (
    <Fragment>
      <div
        className="fixed inset-0 z-50 bg-black/50 animate-fade-in"
        onClick={handleOverlayClick}
        aria-hidden="true"
      />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="relative w-full max-w-lg rounded-lg bg-card p-6 shadow-lg animate-slide-up">
          <button
            onClick={() => onOpenChange(false)}
            className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
          {(title || description) && (
            <div className="mb-4">
              {title && <h2 className="text-lg font-semibold">{title}</h2>}
              {description && <p className="text-sm text-muted-foreground">{description}</p>}
            </div>
          )}
          {children}
        </div>
      </div>
    </Fragment>
  );
}

interface DialogTriggerProps {
  children: ReactNode;
  dialogRef: React.RefObject<HTMLDivElement>;
}

export function DialogTrigger({ children, dialogRef }: DialogTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Fragment>
      {React.Children.map(children, (child) => {
        if (React.isValidElement(child)) {
          return React.cloneElement(child, {
            onClick: (e: React.MouseEvent) => {
              setOpen(!open);
              if (child.props.onClick) child.props.onClick(e);
            },
          });
        }
        return child;
      })}
      <Dialog open={open} onOpenChange={setOpen}>
        {children}
      </Dialog>
    </Fragment>
  );
}

// Alternative: Simple DialogTrigger that just toggles open state
interface SimpleDialogTriggerProps {
  children: ReactNode;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

export function SimpleDialogTrigger({ children, onOpenChange, open }: SimpleDialogTriggerProps) {
  return (
    <>
      {React.Children.map(children, (child) => {
        if (React.isValidElement(child)) {
          return React.cloneElement(child, {
            onClick: (e: React.MouseEvent) => {
              onOpenChange(!open);
              if (child.props.onClick) child.props.onClick(e);
            },
          });
        }
        return child;
      })}
    </>
  );
}