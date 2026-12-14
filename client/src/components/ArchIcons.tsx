import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Sovereign Ministry of Finance RE-01 Geometric Crest
 * Combines Egyptian architectural dome/spire, geospatial grid, and golden sovereign rim.
 */
export function MinistryRe01Crest({ className = 'w-11 h-11' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="crestBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f3d3e" />
          <stop offset="55%" stopColor="#0b2236" />
          <stop offset="100%" stopColor="#071324" />
        </linearGradient>
        <linearGradient id="crestGold" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="48%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="crestTeal" x1="20" y1="14" x2="46" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5eead4" />
          <stop offset="100%" stopColor="#0d9488" />
        </linearGradient>
      </defs>
      {/* Shield / Octagonal Sovereign Frame */}
      <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#crestBg)" stroke="url(#crestGold)" strokeWidth="1.6" />
      <rect x="6.5" y="6.5" width="51" height="51" rx="13" stroke="rgba(94,234,212,0.22)" strokeWidth="0.9" />
      {/* Subtle Geospatial Grid */}
      <path d="M12 45L32 53L52 45" stroke="#14b8a6" strokeOpacity="0.4" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M16 49L32 55.5L48 49" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="0.9" strokeLinecap="round" />
      {/* Left Architectural Wing */}
      <path d="M16 43V27L23 23.5V43H16Z" fill="#0f766e" fillOpacity="0.55" stroke="#5eead4" strokeWidth="1.1" />
      <path d="M18.5 29.5H20.8M18.5 33.5H20.8M18.5 37.5H20.8" stroke="#99f6e4" strokeWidth="1.1" strokeLinecap="round" />
      {/* Right Architectural Wing */}
      <path d="M41 43V24.5L48 28V43H41Z" fill="#0f766e" fillOpacity="0.45" stroke="#5eead4" strokeWidth="1.1" />
      <path d="M43.2 30H45.6M43.2 34H45.6M43.2 38H45.6" stroke="#99f6e4" strokeWidth="1.1" strokeLinecap="round" />
      {/* Central Stepped Iconic Sovereign Tower + Crown */}
      <path d="M25 43V18.5L32 13L39 18.5V43H25Z" fill="url(#crestTeal)" fillOpacity="0.24" stroke="url(#crestGold)" strokeWidth="1.4" />
      <path d="M32 9.5V13" stroke="#fde68a" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="32" cy="9" r="1.5" fill="#fde68a" />
      {/* Interior Lit Floor Bands */}
      <path d="M28 22.5H36M28 26.8H36M28 31.1H36M28 35.4H36" stroke="#fde68a" strokeOpacity="0.88" strokeWidth="1.25" strokeLinecap="round" />
      {/* Sovereign Base Pedestal */}
      <path d="M13 43H51" stroke="url(#crestGold)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/* ==================== DUOTONE EXECUTIVE NAVIGATION ICONS ==================== */

export function NavRealMapSvg({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={`arch-icon-crisp ${className}`} aria-hidden="true">
      <path d="M3.5 18.5L14 23.5L24.5 18.5L14 13.5L3.5 18.5Z" fill="#0d9488" fillOpacity="0.28" stroke="#14b8a6" strokeWidth="1.65" strokeLinejoin="round" />
      <path d="M6.5 18.5L14 22L21.5 18.5" stroke="#0f766e" strokeOpacity="0.7" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M14 4C10.7 4 8 6.6 8 9.9C8 14.1 14 19.3 14 19.3C14 19.3 20 14.1 20 9.9C20 6.6 17.3 4 14 4Z" fill="#f59e0b" fillOpacity="0.32" stroke="#d97706" strokeWidth="1.7" />
      <circle cx="14" cy="9.8" r="2.4" fill="#f59e0b" />
    </svg>
  );
}

export function NavAiValuationSvg({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={`arch-icon-crisp ${className}`} aria-hidden="true">
      <rect x="4" y="4" width="20" height="20" rx="6" fill="#0d9488" fillOpacity="0.26" stroke="#14b8a6" strokeWidth="1.65" />
      <path d="M14 7.5L15.7 12.3L20.5 14L15.7 15.7L14 20.5L12.3 15.7L7.5 14L12.3 12.3L14 7.5Z" fill="#f59e0b" fillOpacity="0.42" stroke="#d97706" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="14" cy="14" r="1.9" fill="#0f766e" />
      <path d="M7.5 8.5H9.5M18.5 19.5H20.5" stroke="#14b8a6" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function NavDigitalTwin3DSvg({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={`arch-icon-crisp ${className}`} aria-hidden="true">
      {/* Left Tower */}
      <path d="M4.5 12L9.5 9.5L14.5 12V22.5L9.5 25L4.5 22.5V12Z" fill="#0d9488" fillOpacity="0.3" stroke="#14b8a6" strokeWidth="1.55" strokeLinejoin="round" />
      <path d="M9.5 14.5V25" stroke="#0f766e" strokeWidth="1.3" />
      {/* Tall Hero Right Tower */}
      <path d="M13 6.5L18.5 3.8L24 6.5V21L18.5 23.8L13 21V6.5Z" fill="#f59e0b" fillOpacity="0.3" stroke="#d97706" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M13 6.5L18.5 9.2L24 6.5M18.5 9.2V23.8" stroke="#d97706" strokeWidth="1.3" />
      {/* Sightline Ray */}
      <path d="M7 11.2L17 8.5" stroke="#0284c7" strokeWidth="1.6" strokeDasharray="2.2 1.8" strokeLinecap="round" />
    </svg>
  );
}

export function NavGovernanceHubSvg({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={`arch-icon-crisp ${className}`} aria-hidden="true">
      <path d="M4 10.5L14 4.5L24 10.5H4Z" fill="#f59e0b" fillOpacity="0.32" stroke="#d97706" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M7 10.5V19.5M11.7 10.5V19.5M16.3 10.5V19.5M21 10.5V19.5" stroke="#0d9488" strokeWidth="1.7" strokeLinecap="round" />
      <rect x="4" y="19.8" width="20" height="3.2" rx="1.2" fill="#0d9488" fillOpacity="0.3" stroke="#14b8a6" strokeWidth="1.5" />
      <circle cx="14" cy="8" r="1.4" fill="#d97706" />
    </svg>
  );
}

/* ==================== 6 HANDCRAFTED ISOMETRIC ARCHITECTURAL ASSET SVGs ==================== */

/** 1. U-Shaped International School w/ Green Soccer Pitch & Rooftop Solar */
export function IsoSchoolSvg({ className = 'w-12 h-12' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Isometric Ground Pad */}
      <path d="M32 58L6 45L32 32L58 45L32 58Z" fill="#0f2942" stroke="#38bdf8" strokeOpacity="0.45" strokeWidth="1.2" />
      {/* Green Courtyard Soccer Pitch */}
      <path d="M32 51L19 44.5L32 38L45 44.5L32 51Z" fill="#10b981" fillOpacity="0.72" stroke="#6ee7b7" strokeWidth="0.9" />
      <path d="M25.5 41.2L38.5 47.8" stroke="#ecfdf5" strokeOpacity="0.75" strokeWidth="0.8" />
      {/* Back Main Building Wing */}
      <path d="M14 34L32 25L50 34V24L32 15L14 24V34Z" fill="#f5deb3" stroke="#d97706" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M32 25V15L50 24V34L32 25Z" fill="#e2b97e" />
      <path d="M14 24L32 15L50 24L32 33L14 24Z" fill="#fef3c7" stroke="#f59e0b" strokeWidth="0.9" />
      {/* Left & Right Classroom Wings */}
      <path d="M14 24L22 28V39L14 35V24Z" fill="#38bdf8" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="1" />
      <path d="M50 24L42 28V39L50 35V24Z" fill="#0284c7" fillOpacity="0.45" stroke="#7dd3fc" strokeWidth="1" />
      {/* Rooftop Solar Panels */}
      <path d="M25 22L31 19L37 22L31 25L25 22Z" fill="#0369a1" stroke="#38bdf8" strokeWidth="0.9" />
      {/* Tiny Egyptian Flag on Mast */}
      <path d="M32 18V9.5" stroke="#cbd5e1" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="32.5" y="9.5" width="7" height="1.6" fill="#ef4444" />
      <rect x="32.5" y="11.1" width="7" height="1.6" fill="#ffffff" />
      <rect x="32.5" y="12.7" width="7" height="1.6" fill="#0f172a" />
      {/* Yellow School Bus */}
      <path d="M40 50.5L46 47.5L49 49L43 52L40 50.5Z" fill="#fbbf24" stroke="#92400e" strokeWidth="0.8" />
    </svg>
  );
}

/** 2. Monumental Domed University Campus w/ Classical Columns & Fountain */
export function IsoUniversitySvg({ className = 'w-12 h-12' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="uniDome" x1="22" y1="8" x2="42" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      {/* Marble Plaza Base */}
      <path d="M32 58L6 45L32 32L58 45L32 58Z" fill="#1e293b" stroke="#fbbf24" strokeOpacity="0.5" strokeWidth="1.2" />
      {/* Central Fountain */}
      <ellipse cx="32" cy="48.5" rx="6" ry="3" fill="#0ea5e9" fillOpacity="0.6" stroke="#7dd3fc" strokeWidth="1" />
      {/* Monumental Facade Body */}
      <path d="M12 37V26L32 16L52 26V37L32 47L12 37Z" fill="#f8fafc" fillOpacity="0.92" stroke="#cbd5e1" strokeWidth="1" />
      <path d="M32 47V36L52 26V37L32 47Z" fill="#cbd5e1" />
      <path d="M12 26L32 16L52 26L32 36L12 26Z" fill="#fef3c7" stroke="#f59e0b" strokeWidth="0.9" />
      {/* Fluted Classical Columns */}
      <path d="M18 39V30M23 41.5V32.5M28 44V35M36 44V35M41 41.5V32.5M46 39V30" stroke="#94a3b8" strokeWidth="1.6" strokeLinecap="round" />
      {/* Iconic Ribbed Golden Dome */}
      <path d="M22 24C22 15.5 26.5 11 32 11C37.5 11 42 15.5 42 24Z" fill="url(#uniDome)" stroke="#fde68a" strokeWidth="1.1" />
      <path d="M32 11V24M27 12.5C28.5 16 28.5 20 27 24M37 12.5C35.5 16 35.5 20 37 24" stroke="#92400e" strokeOpacity="0.45" strokeWidth="0.9" />
      <path d="M32 7V11" stroke="#fde68a" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="32" cy="6.5" r="1.4" fill="#fef08a" />
    </svg>
  );
}

/** 3. Stepped Glass Iconic Skyscraper w/ Sky Gardens & Helipad */
export function IsoSkyscraperSvg({ className = 'w-12 h-12' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="twrLeft" x1="18" y1="10" x2="32" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0f766e" />
        </linearGradient>
        <linearGradient id="twrRight" x1="32" y1="10" x2="48" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0284c7" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
      </defs>
      {/* Podium Plaza */}
      <path d="M32 59L10 48L32 37L54 48L32 59Z" fill="#0f293a" stroke="#2dd4bf" strokeOpacity="0.45" strokeWidth="1.1" />
      {/* Lower Podium */}
      <path d="M16 46V38L32 30L48 38V46L32 54L16 46Z" fill="#1e3a5f" stroke="#5eead4" strokeWidth="0.9" />
      {/* Main Glass Curtain-Wall Tower Shaft */}
      <path d="M21 44V16L32 10.5V49.5L21 44Z" fill="url(#twrLeft)" stroke="#7dd3fc" strokeWidth="1" />
      <path d="M43 44V16L32 10.5V49.5L43 44Z" fill="url(#twrRight)" stroke="#38bdf8" strokeWidth="1" />
      {/* Rooftop Helipad Crown */}
      <path d="M21 16L32 10.5L43 16L32 21.5L21 16Z" fill="#0f172a" stroke="#fde68a" strokeWidth="1.1" />
      <ellipse cx="32" cy="16" rx="4.5" ry="2.2" stroke="#fde68a" strokeWidth="1" />
      {/* Twin Communication Spires */}
      <path d="M30 12V4.5M34 12V6" stroke="#e2e8f0" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="30" cy="4" r="1.2" fill="#ef4444" />
      {/* Warm Lit Curtain-Wall Floor Bands + Emerald Sky-Garden */}
      <path d="M23 22L30 25.5M23 27L30 30.5M23 36L30 39.5M23 41L30 44.5" stroke="#fef08a" strokeOpacity="0.82" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M41 22L34 25.5M41 27L34 30.5M41 36L34 39.5" stroke="#bae6fd" strokeOpacity="0.6" strokeWidth="1.1" strokeLinecap="round" />
      {/* Cantilevered Green Sky-Garden Terrace */}
      <path d="M20 31.5L32 37.5L44 31.5" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 4. Elevated Cairo Monorail Smart Station & 3-Car Streamlined Train */
export function IsoMonorailSvg({ className = 'w-12 h-12' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Ground Base */}
      <path d="M32 58L6 45L32 32L58 45L32 58Z" fill="#0b2236" stroke="#22d3ee" strokeOpacity="0.4" strokeWidth="1.1" />
      {/* Viaduct Concrete Pillars */}
      <path d="M16 47V34M32 55V42M48 47V34" stroke="#94a3b8" strokeWidth="3.2" strokeLinecap="round" />
      {/* Elevated Guideway Beam */}
      <path d="M8 38L56 14" stroke="#cbd5e1" strokeWidth="5.2" strokeLinecap="round" />
      <path d="M8 38L56 14" stroke="#0891b2" strokeWidth="1.6" strokeLinecap="round" />
      {/* Glass Curved Station Canopy */}
      <path d="M20 26C26 17 38 14 46 21L38 29C31 24 25 26 20 26Z" fill="#38bdf8" fillOpacity="0.35" stroke="#7dd3fc" strokeWidth="1.2" />
      {/* Aerodynamic Silver + Cyan Monorail Train */}
      <path d="M14 33L46 17C49 15.5 52 17.5 50 20.5L18 36.5C15 38 12 34.5 14 33Z" fill="#f8fafc" stroke="#06b6d4" strokeWidth="1.3" />
      <path d="M19 32.5L44 20" stroke="#0284c7" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="5 2.5" />
      {/* Glowing Cyan Headlight */}
      <circle cx="48.5" cy="18.2" r="2" fill="#22d3ee" />
    </svg>
  );
}

/** 5. Lifestyle Vaulted Glass Shopping Mall w/ Golden Colonnade */
export function IsoMallSvg({ className = 'w-12 h-12' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Plaza Pad */}
      <path d="M32 58L6 45L32 32L58 45L32 58Z" fill="#1a1630" stroke="#c084fc" strokeOpacity="0.45" strokeWidth="1.1" />
      {/* Main Mall Volume */}
      <path d="M11 40V27L32 16.5L53 27V40L32 50.5L11 40Z" fill="#312e81" fillOpacity="0.85" stroke="#a78bfa" strokeWidth="1.1" />
      <path d="M32 50.5V37.5L53 27V40L32 50.5Z" fill="#1e1b4b" />
      {/* Warm Illuminated Retail Storefronts */}
      <path d="M15 39V33L28 39.5V45.5L15 39Z" fill="#f59e0b" fillOpacity="0.72" stroke="#fde68a" strokeWidth="0.9" />
      <path d="M49 39V33L36 39.5V45.5L49 39Z" fill="#d97706" fillOpacity="0.65" stroke="#fcd34d" strokeWidth="0.9" />
      {/* Glass Barrel-Vault Skylight Arch */}
      <path d="M15 26C19 16 30 13 38 17L49 23C43 29 33 34 25 32L15 26Z" fill="#38bdf8" fillOpacity="0.45" stroke="#bae6fd" strokeWidth="1.2" />
      <path d="M21 28C24 20 33 17 41 20" stroke="#e0f2fe" strokeWidth="1" />
      <path d="M27 31C30 23 38 20 46 23" stroke="#e0f2fe" strokeWidth="1" />
    </svg>
  );
}

/** 6. Central Botanical Park, Reflecting Fountain & Clubhouse */
export function IsoParkSvg({ className = 'w-12 h-12' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      {/* Lush Lawn Diamond */}
      <path d="M32 58L5 44.5L32 31L59 44.5L32 58Z" fill="#065f46" stroke="#34d399" strokeWidth="1.3" />
      <path d="M32 54L11 43.5L32 33L53 43.5L32 54Z" fill="#10b981" fillOpacity="0.45" />
      {/* Curved Stone Promenade */}
      <path d="M16 46C24 42 40 42 48 46" stroke="#fde68a" strokeOpacity="0.7" strokeWidth="2.2" strokeLinecap="round" />
      {/* Turquoise Reflecting Pool */}
      <ellipse cx="32" cy="44.5" rx="9" ry="4.5" fill="#0ea5e9" fillOpacity="0.72" stroke="#bae6fd" strokeWidth="1.1" />
      <ellipse cx="32" cy="44" rx="3.5" ry="1.6" fill="#e0f2fe" fillOpacity="0.85" />
      {/* Architectural Butterfly-Roof Pavilion */}
      <path d="M24 30L32 27L40 30L32 33L24 30Z" fill="#fef3c7" stroke="#f59e0b" strokeWidth="1" />
      <path d="M28 31.5V36M36 31.5V36" stroke="#cbd5e1" strokeWidth="1.3" />
      {/* Sculpted Palm & Park Trees */}
      <circle cx="17" cy="36" r="5.5" fill="#34d399" stroke="#a7f3d0" strokeWidth="1" />
      <path d="M17 41.5V45" stroke="#92400e" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="47" cy="35" r="5" fill="#10b981" stroke="#6ee7b7" strokeWidth="1" />
      <path d="M47 40V44" stroke="#92400e" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="24" cy="24" r="4" fill="#059669" stroke="#6ee7b7" strokeWidth="0.9" />
      <circle cx="42" cy="25" r="4" fill="#34d399" stroke="#a7f3d0" strokeWidth="0.9" />
    </svg>
  );
}

/* ==================== COMPACT PROPERTY STYLE MINI ICONS ==================== */

export function ArchVillaSvg({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M3 12L12 5L21 12V20H3V12Z" fill="#f59e0b" fillOpacity="0.2" stroke="#fbbf24" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M9 20V14H15V20" stroke="#5eead4" strokeWidth="1.5" />
      <circle cx="12" cy="9.5" r="1.2" fill="#fde68a" />
    </svg>
  );
}

export function ArchApartmentSvg({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="3" width="14" height="18" rx="2" fill="#14b8a6" fillOpacity="0.2" stroke="#2dd4bf" strokeWidth="1.5" />
      <path d="M8.5 7H10.5M13.5 7H15.5M8.5 11H10.5M13.5 11H15.5M8.5 15H10.5M13.5 15H15.5" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10.5 21V18H13.5V21" stroke="#5eead4" strokeWidth="1.3" />
    </svg>
  );
}

export function ArchCommercialSvg({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M3 9L5 4H19L21 9H3Z" fill="#c084fc" fillOpacity="0.25" stroke="#c084fc" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x="4.5" y="9" width="15" height="11" rx="1.5" fill="#14b8a6" fillOpacity="0.16" stroke="#38bdf8" strokeWidth="1.4" />
      <path d="M9 20V13H15V20" stroke="#fbbf24" strokeWidth="1.4" />
    </svg>
  );
}

/* ==================== LOGIN EXECUTIVE PANORAMIC ARCHITECTURAL SKYLINE ==================== */

export function SovereignSkylineBackdrop({ className = 'w-full h-64' }: IconProps) {
  return (
    <svg viewBox="0 0 1440 300" fill="none" preserveAspectRatio="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="skyBack" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.45" />
          <stop offset="65%" stopColor="#0f2942" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#050b16" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="skyFront" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#0d9488" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#050b16" stopOpacity="0.02" />
        </linearGradient>
        <linearGradient id="goldArc" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0" />
          <stop offset="30%" stopColor="#fbbf24" stopOpacity="0.6" />
          <stop offset="70%" stopColor="#2dd4bf" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Distant Atmospheric Silhouette */}
      <path
        d="M0,300 L0,210 L85,210 L85,155 L145,140 L195,155 L195,195 L290,195 L290,105 L355,82 L415,105 L415,175 L510,175 L510,125 L590,125 L590,185 L685,185 L685,55 L745,28 L805,55 L805,165 L920,165 L920,112 L1000,112 L1000,175 L1110,175 L1110,92 L1190,65 L1255,95 L1255,190 L1365,190 L1365,125 L1440,125 L1440,300 Z"
        fill="url(#skyBack)"
      />
      {/* Foreground Architectural Landmarks (Iconic Tower + Domed Ministry + Stepped Towers) */}
      <path
        d="M0,300 L0,245 L115,245 L115,195 L175,182 L225,195 L225,235 L335,235 L335,145 L385,120 L435,145 L435,220 L545,220 L545,175 C570,138 625,138 650,175 L650,220 L730,220 L730,85 L775,52 L820,85 L820,210 L965,210 L965,152 L1035,132 L1095,152 L1095,225 L1215,225 L1215,162 L1295,162 L1295,235 L1440,235 L1440,300 Z"
        fill="url(#skyFront)"
        stroke="#2dd4bf"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />
      {/* Elevated Cairo Monorail Sweep Arc */}
      <path d="M0,228 Q420,185 780,212 T1440,188" stroke="url(#goldArc)" strokeWidth="2.2" fill="none" />
      <path d="M0,235 Q420,192 780,219 T1440,195" stroke="url(#goldArc)" strokeWidth="0.9" strokeDasharray="6 6" fill="none" />
      {/* Illuminated Spire Beacons */}
      <circle cx="775" cy="48" r="3" fill="#fde68a" />
      <circle cx="385" cy="116" r="2.2" fill="#5eead4" />
      <circle cx="1035" cy="128" r="2.2" fill="#38bdf8" />
    </svg>
  );
}
