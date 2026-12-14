import React from 'react';

export function ChunkLoadFallback({ label = 'Loading module...' }: { label?: string }) {
  return (
    <div className="flex min-h-[260px] w-full items-center justify-center p-8 text-xs text-muted-foreground">
      <div className="flex items-center gap-2.5">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <span className="font-medium">{label}</span>
      </div>
    </div>
  );
}
