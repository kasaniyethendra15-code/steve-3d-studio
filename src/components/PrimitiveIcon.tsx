import type { PrimitiveType } from '../types/studio';

interface PrimitiveIconProps {
  type: PrimitiveType;
  size?: number;
}

export function PrimitiveIcon({ type, size = 20 }: PrimitiveIconProps) {
  const stroke = 'currentColor';
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke,
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (type) {
    case 'cube':
      return (
        <svg {...common}>
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
          <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
        </svg>
      );
    case 'uv_sphere':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <ellipse cx="12" cy="12" rx="4" ry="8.5" />
          <path d="M3.8 10h16.4M3.8 14h16.4" />
        </svg>
      );
    case 'icosphere':
      return (
        <svg {...common}>
          <polygon points="12 3 20 8 20 16 12 21 4 16 4 8" />
          <path d="M12 3l-4 7h8l-4-7z" />
          <path d="M8 10l4 5 4-5M8 10l-4 6M16 10l4 6M12 15v6M4 8l4 2M20 8l-4 2" />
        </svg>
      );
    case 'cylinder':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="6" rx="7" ry="2.8" />
          <path d="M5 6v12c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8V6" />
        </svg>
      );
    case 'cone':
      return (
        <svg {...common}>
          <path d="M12 3.5L4.8 17.8" />
          <path d="M12 3.5l7.2 14.3" />
          <ellipse cx="12" cy="18" rx="7.2" ry="2.6" />
        </svg>
      );
    case 'plane':
      return (
        <svg {...common}>
          <polygon points="3 15 12 10 21 15 12 20" />
          <path d="M7.5 12.5l9 5M16.5 12.5l-9 5" strokeOpacity="0.45" />
        </svg>
      );
    case 'torus':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="12" rx="9" ry="5.5" />
          <ellipse cx="12" cy="12" rx="3.8" ry="2.1" />
        </svg>
      );
    case 'circle':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="13" rx="8.5" ry="4.5" />
        </svg>
      );
  }
}
