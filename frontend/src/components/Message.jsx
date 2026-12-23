import React from 'react';
import { AlertTriangle, CircleAlert } from 'lucide-react';

export function Problem({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="problem">
      <CircleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

export function Notice({ children }) {
  if (!children) return null;
  return (
    <p className="notice">
      <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}
