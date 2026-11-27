'use client';

import React from 'react';

interface AppBackdropProps {
  grid?: boolean;
}

export function AppBackdrop({ grid = true }: AppBackdropProps) {
  return (
    <div className="tm-backdrop" aria-hidden="true">
      <div className="tm-orb tm-orb-1" />
      <div className="tm-orb tm-orb-2" />
      {grid && <div className="tm-iso-grid" />}
    </div>
  );
}
