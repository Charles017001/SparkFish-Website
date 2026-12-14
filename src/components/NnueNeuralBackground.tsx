import React from 'react';

/**
 * Clean warm off-white (#FAF9F6) canvas backdrop layered beneath all page content (z-0).
 */
export const NnueNeuralBackground: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#FAF9F6]"
    />
  );
};
