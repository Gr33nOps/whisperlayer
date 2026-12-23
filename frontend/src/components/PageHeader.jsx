import React from 'react';

export default function PageHeader({ title, children, action }) {
  return (
    <div className="grid items-end gap-x-12 gap-y-4 pb-7 pt-8 sm:pb-9 sm:pt-12 lg:grid-cols-[auto_minmax(0,1fr)]">
      <h1 tabIndex={-1} className="page-title">
        {title}
      </h1>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 lg:pb-2">
        <p className="max-w-[46ch] text-lg leading-snug text-blush">{children}</p>
        {action}
      </div>
    </div>
  );
}
