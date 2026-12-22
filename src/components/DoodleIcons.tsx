import React from 'react';

interface DoodleProps {
  className?: string;
}

/**
 * Hand-drawn biscuit cloud with raindrops and coral squiggle,
 * inspired by the warm pastel Korean stationery palette.
 */
export const DoodleCloudRain: React.FC<DoodleProps> = ({ className = 'w-20 h-16' }) => (
  <svg
    viewBox="0 0 120 92"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Soft biscuit cloud body */}
    <path
      d="M27 50C17 50 11 43 13 34C15 26 22 22 30 23C33 14 42 9 52 11C59 7 69 9 74 16C84 14 95 20 96 31C103 33 106 41 102 48C98 54 90 56 83 54C77 58 68 58 61 54C54 57 45 57 39 53C35 55 30 53 27 50Z"
      fill="#EABD86"
      fillOpacity="0.92"
    />
    {/* Tiny cream raindrops */}
    <ellipse cx="32" cy="64" rx="4.5" ry="7.5" transform="rotate(28 32 64)" fill="#F9E5CC" />
    <ellipse cx="48" cy="62" rx="4" ry="7" transform="rotate(28 48 62)" fill="#FFD283" fillOpacity="0.8" />
    <ellipse cx="22" cy="76" rx="4.5" ry="7" transform="rotate(28 22 76)" fill="#FBC9AE" fillOpacity="0.85" />
    <ellipse cx="39" cy="78" rx="4.5" ry="7.5" transform="rotate(28 39 78)" fill="#F9E5CC" />
    {/* Playful coral loop squiggle */}
    <path
      d="M66 56C72 44 89 44 92 55C95 66 86 78 78 74C71 70 74 59 83 58C92 57 101 64 103 74"
      stroke="#F97940"
      strokeWidth="6.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Compact cute sage cloud for Archive / Review empty or streak headers.
 */
export const DoodleSageCloud: React.FC<DoodleProps> = ({ className = 'w-14 h-12' }) => (
  <svg
    viewBox="0 0 96 76"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M23 43C14 43 10 36 13 28C16 21 24 19 30 22C34 12 48 9 57 17C66 14 77 19 79 29C85 32 86 40 80 45C75 49 67 49 61 46C55 50 45 50 38 46C33 48 27 46 23 43Z"
      fill="#B2D0B5"
    />
    <ellipse cx="29" cy="57" rx="3.2" ry="5.5" transform="rotate(26 29 57)" fill="#D9A373" />
    <ellipse cx="42" cy="59" rx="3" ry="5" transform="rotate(26 42 59)" fill="#AA695B" fillOpacity="0.65" />
    <ellipse cx="20" cy="67" rx="3" ry="5" transform="rotate(26 20 67)" fill="#EABD86" />
    <path
      d="M55 46C61 38 74 39 76 47C78 55 71 63 65 60C60 58 62 50 69 49C75 49 82 53 84 60"
      stroke="#FF9969"
      strokeWidth="5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Hand-drawn wavy horizontal divider matching the reference sheet.
 */
export const DoodleWavyDivider: React.FC<DoodleProps> = ({ className = 'w-40 h-3 text-[#EABD86]' }) => (
  <svg
    viewBox="0 0 240 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <path
      d="M3 8C13 2 23 2 33 8C43 14 53 14 63 8C73 2 83 2 93 8C103 14 113 14 123 8C133 2 143 2 153 8C163 14 173 14 183 8C193 2 203 2 213 8C223 14 233 14 237 8"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * Cute 4-point hand-drawn sparkle (muted sky blue or custom fill).
 */
export const DoodleSparkle: React.FC<DoodleProps & { color?: string }> = ({
  className = 'w-5 h-5',
  color = '#ADCCD1',
}) => (
  <svg
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M18 3C19.5 11.5 23.5 15.5 33 16.5C24.5 18.5 20.5 22.5 18.5 33C16.5 23.5 12.5 19.5 3 18C11.5 16 15.5 12 18 3Z"
      fill={color}
    />
  </svg>
);

/**
 * Playful pastel blossom / star-flower motif from the reference palette.
 */
export const DoodleFlower: React.FC<DoodleProps & { color?: string }> = ({
  className = 'w-7 h-7',
  color = '#FEA365',
}) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M20 5V35M5 20H35M9.5 9.5L30.5 30.5M30.5 9.5L9.5 30.5"
      stroke={color}
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    <circle cx="20" cy="20" r="4" fill="#FFD283" />
  </svg>
);

/**
 * Compact cute coral loop doodle accent.
 */
export const DoodleLoop: React.FC<DoodleProps & { color?: string }> = ({
  className = 'w-8 h-6',
  color = '#E8755B',
}) => (
  <svg
    viewBox="0 0 48 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M4 22C8 8 19 6 22 15C24 22 18 27 14 23C10 19 15 11 26 11C35 11 41 16 44 24"
      stroke={color}
      strokeWidth="4.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Playful brand mark for minhann — soft cream cloud badge with blush cheek & coral sparkle.
 */
export const DoodleMascotLogo: React.FC<DoodleProps> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 44 44"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Soft rounded pastel badge */}
    <rect x="2" y="2" width="40" height="40" rx="14" fill="#FEE8DD" />
    <rect x="3" y="3" width="38" height="38" rx="13" stroke="#EABD86" strokeWidth="2" />
    {/* Cute little cloud / mochi face */}
    <path
      d="M12 29C9 29 7.5 26 8.5 23C9.5 20.5 11.5 19.5 13.5 19.8C14.8 14.5 19.5 12 24.5 13.5C28.5 12 33 14.8 33.8 19.5C35.8 20.5 36.8 23.2 35.6 25.8C34.4 28.4 31.8 29.4 29 29H12Z"
      fill="#FFFBF5"
      stroke="#AA695B"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    {/* Tiny happy eyes */}
    <circle cx="18" cy="22.5" r="1.4" fill="#4E3629" />
    <circle cx="26.5" cy="22.5" r="1.4" fill="#4E3629" />
    {/* Cute blush cheeks */}
    <ellipse cx="14.5" cy="24.8" rx="2.1" ry="1.3" fill="#FFCCCC" />
    <ellipse cx="30" cy="24.8" rx="2.1" ry="1.3" fill="#FFCCCC" />
    {/* Smile */}
    <path
      d="M20.3 24.4C21.3 25.7 23.2 25.7 24.2 24.4"
      stroke="#4E3629"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    {/* Coral sparkle */}
    <path
      d="M32 9C32.5 11 33.5 12 35.5 12.5C33.5 13 32.5 14 32 16C31.5 14 30.5 13 28.5 12.5C30.5 12 31.5 11 32 9Z"
      fill="#F97940"
    />
  </svg>
);

/**
 * Hand-drawn pill cluster / leaf icon for subtle empty-state / archive cards.
 */
export const DoodleBlobCluster: React.FC<DoodleProps> = ({ className = 'w-16 h-12' }) => (
  <svg
    viewBox="0 0 88 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Blush cloud puff */}
    <path
      d="M20 44C12 44 8 36 12 28C15 22 22 20 27 22C31 12 44 9 53 16C61 13 71 19 72 28C78 32 77 41 70 44H20Z"
      fill="#FFCCCC"
      fillOpacity="0.88"
    />
    {/* Two cute butter triangles inside */}
    <path d="M29 33L35 23L41 33H29Z" fill="#FFB76D" />
    <path d="M43 33L49 23L55 33H43Z" fill="#FFD283" />
    {/* Squiggle tail */}
    <path
      d="M52 40C57 32 68 33 70 41C71 48 65 54 60 51C56 49 58 43 64 43C69 43 74 46 76 51"
      stroke="#F97940"
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
