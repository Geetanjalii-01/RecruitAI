import React from 'react';

const GlowCard = ({ children, className = '', onClick }) => {
  const handleKeyDown = (event) => {
    if (!onClick || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onClick(event);
  };

  return (
    <div
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={`surface-card ${onClick ? 'surface-card-interactive' : ''} ${className}`}
    >
      {children}
    </div>
  );
};

export default GlowCard;