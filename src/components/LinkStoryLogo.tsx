import React from 'react';

interface LinkStoryLogoProps {
  size?: number;
  className?: string;
}

export const LinkStoryLogo: React.FC<LinkStoryLogoProps> = ({
  size = 40,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="LinkStory Logo"
      role="img"
    >
      <defs>
        <linearGradient id="lsLogoGradient" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4A7CE0" />
          <stop offset="100%" stopColor="#2D57A8" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="14" fill="url(#lsLogoGradient)" />
      {/* Tasselli pastello stile griglia Queens */}
      <rect x="40" y="8" width="14" height="14" rx="4" fill="#9CBCF8" fillOpacity="0.34" />
      <rect x="40" y="24" width="14" height="10" rx="3" fill="#BCDCA4" fillOpacity="0.30" />
      <rect x="8" y="42" width="12" height="12" rx="3.5" fill="#E8F094" fillOpacity="0.22" />
      {/* Incastri puzzle */}
      <circle cx="40" cy="15" r="3.2" fill="#9CBCF8" fillOpacity="0.50" />
      <circle cx="47" cy="24" r="2.8" fill="#BCDCA4" fillOpacity="0.50" />
      {/* Coroncina stilizzata Queens */}
      <path
        d="M19.5 21.5L17.5 14.5L22.5 17.5L26 12.5L29.5 17.5L34.5 14.5L32.5 21.5H19.5Z"
        fill="#E8F094"
        stroke="#2D57A8"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="11.5" r="1.3" fill="#F4CC98" />
      {/* Lettere "ls" stile LinkedIn */}
      <text
        x="15"
        y="49"
        fill="#FFFFFF"
        fontFamily="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif"
        fontWeight="800"
        fontSize="31"
        letterSpacing="-1.5"
      >
        ls
      </text>
    </svg>
  );
};
