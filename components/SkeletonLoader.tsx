import React from 'react';

const SkeletonLoader: React.FC = () => {
  const widths = ['w-3/5', 'w-4/5', 'w-2/3', 'w-11/12', 'w-1/2', 'w-3/4'];
  return (
    <div className="space-y-3 py-1" role="status" aria-label="Generating snippet">
      {widths.map((w, idx) => (
        <div key={idx} className="flex items-center gap-4">
          <div className="w-6 h-3.5 rounded bg-[var(--bg-subtle)] shrink-0" />
          <div className={`h-3.5 rounded bg-[var(--bg-subtle)] ${w}`} />
        </div>
      ))}
    </div>
  );
};

export default SkeletonLoader;
