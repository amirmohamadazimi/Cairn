import type { CelestialSkinId } from '../types/focus';

export interface CelestialSkinDefinition {
  id: CelestialSkinId;
  name: string;
  subtitle: string;
  previewGradient: [string, string];
  sky: {
    center: string;
    mid: string;
    edge: string;
    restCenter: string;
    restMid: string;
    hazeA: string;
    hazeB: string;
    accent: string;
  };
  star: {
    light: string;
    dark: string;
    cross: string;
    glow: string;
  };
  sun: {
    core: string;
    mid: string;
    edge: string;
    rayA: string;
    rayB: string;
    glow: string;
    eclipseCore?: boolean;
  };
  jupiter: {
    gradTop: string;
    gradMid: string;
    gradBottom: string;
    bands: [string, string, string, string, string];
    spot: string;
    ring: string;
    moonA: string;
    moonB: string;
    glow: string;
  };
  nebula: {
    cloudA: string;
    cloudB: string;
    filament: string;
    starA: string;
    starB: string;
    glowInner: string;
    glowMid: string;
  };
  wormhole: {
    auraInner: string;
    auraOuter: string;
    diskPrimary: string;
    diskAccent: string;
    diskSecondary: string;
    horizonFill: string;
    horizonRing: string;
    innerRing: string;
  };
  comet: {
    glow: string;
    trail: string;
    core: string;
  };
  meteor: {
    tail: string;
    head: string;
  };
}

export const CELESTIAL_SKINS: readonly CelestialSkinDefinition[] = [
  {
    id: 'observatory',
    name: 'Observatory',
    subtitle: 'Classic gold & deep indigo',
    previewGradient: ['#FBBF24', '#38BDF8'],
    sky: {
      center: '#142244',
      mid: '#0B1328',
      edge: '#050914',
      restCenter: '#1D1842',
      restMid: '#0E132B',
      hazeA: 'rgba(56, 189, 248, 0.09)',
      hazeB: 'rgba(129, 140, 248, 0.09)',
      accent: '#2DD4BF',
    },
    star: {
      light: '#FEFCE8',
      dark: '#FBBF24',
      cross: 'rgba(253, 224, 71, 0.55)',
      glow: 'rgba(254, 240, 138, 0.62)',
    },
    sun: {
      core: '#FEF9C3',
      mid: '#FB923C',
      edge: '#EA580C',
      rayA: 'rgba(253, 186, 116, 0.92)',
      rayB: 'rgba(253, 224, 71, 0.56)',
      glow: 'rgba(251, 146, 60, 0.64)',
    },
    jupiter: {
      gradTop: '#FEF3C7',
      gradMid: '#E6A96B',
      gradBottom: '#9A3412',
      bands: [
        'rgba(254, 243, 199, 0.6)',
        'rgba(194, 65, 12, 0.58)',
        'rgba(253, 230, 138, 0.55)',
        'rgba(154, 52, 18, 0.54)',
        'rgba(253, 186, 116, 0.45)',
      ],
      spot: 'rgba(220, 38, 38, 0.85)',
      ring: 'rgba(253, 230, 138, 0.55)',
      moonA: '#FEF3C7',
      moonB: '#93C5FD',
      glow: 'rgba(253, 230, 138, 0.34)',
    },
    nebula: {
      cloudA: 'rgba(45, 212, 191, 0.36)',
      cloudB: 'rgba(192, 132, 252, 0.38)',
      filament: 'rgba(165, 243, 252, 0.72)',
      starA: '#FFFFFF',
      starB: '#E0E7FF',
      glowInner: 'rgba(129, 140, 248, 0.58)',
      glowMid: 'rgba(45, 212, 191, 0.26)',
    },
    wormhole: {
      auraInner: 'rgba(168, 85, 247, 0.62)',
      auraOuter: 'rgba(56, 189, 248, 0.28)',
      diskPrimary: 'rgba(56, 189, 248, 0.86)',
      diskAccent: 'rgba(253, 230, 138, 0.88)',
      diskSecondary: 'rgba(192, 132, 252, 0.78)',
      horizonFill: '#020617',
      horizonRing: '#E0F2FE',
      innerRing: 'rgba(168, 85, 247, 0.85)',
    },
    comet: {
      glow: 'rgba(94, 234, 212, 0.85)',
      trail: 'rgba(94, 234, 212, 0.65)',
      core: '#FFFFFF',
    },
    meteor: {
      tail: 'rgba(226, 232, 240, 0.85)',
      head: '#F1F5F9',
    },
  },
  {
    id: 'aurora',
    name: 'Aurora',
    subtitle: 'Emerald borealis & glacier',
    previewGradient: ['#34D399', '#38BDF8'],
    sky: {
      center: '#0C2D36',
      mid: '#071B26',
      edge: '#040C14',
      restCenter: '#132842',
      restMid: '#091829',
      hazeA: 'rgba(52, 211, 153, 0.13)',
      hazeB: 'rgba(56, 189, 248, 0.11)',
      accent: '#34D399',
    },
    star: {
      light: '#ECFDF5',
      dark: '#34D399',
      cross: 'rgba(110, 231, 183, 0.65)',
      glow: 'rgba(52, 211, 153, 0.62)',
    },
    sun: {
      core: '#ECFEFF',
      mid: '#2DD4BF',
      edge: '#0284C7',
      rayA: 'rgba(94, 234, 212, 0.92)',
      rayB: 'rgba(125, 211, 252, 0.62)',
      glow: 'rgba(45, 212, 191, 0.62)',
    },
    jupiter: {
      gradTop: '#E0F2FE',
      gradMid: '#38BDF8',
      gradBottom: '#0F766E',
      bands: [
        'rgba(207, 250, 254, 0.62)',
        'rgba(13, 148, 136, 0.56)',
        'rgba(167, 243, 208, 0.52)',
        'rgba(3, 105, 161, 0.55)',
        'rgba(103, 232, 249, 0.45)',
      ],
      spot: 'rgba(45, 212, 191, 0.9)',
      ring: 'rgba(165, 243, 252, 0.68)',
      moonA: '#A7F3D0',
      moonB: '#E0F2FE',
      glow: 'rgba(56, 189, 248, 0.36)',
    },
    nebula: {
      cloudA: 'rgba(16, 185, 129, 0.42)',
      cloudB: 'rgba(56, 189, 248, 0.36)',
      filament: 'rgba(167, 243, 208, 0.85)',
      starA: '#ECFEFF',
      starB: '#6EE7B7',
      glowInner: 'rgba(52, 211, 153, 0.58)',
      glowMid: 'rgba(14, 165, 233, 0.28)',
    },
    wormhole: {
      auraInner: 'rgba(16, 185, 129, 0.65)',
      auraOuter: 'rgba(34, 211, 238, 0.3)',
      diskPrimary: 'rgba(52, 211, 153, 0.9)',
      diskAccent: 'rgba(207, 250, 254, 0.9)',
      diskSecondary: 'rgba(56, 189, 248, 0.82)',
      horizonFill: '#021218',
      horizonRing: '#A7F3D0',
      innerRing: 'rgba(34, 211, 238, 0.85)',
    },
    comet: {
      glow: 'rgba(52, 211, 153, 0.9)',
      trail: 'rgba(110, 231, 183, 0.72)',
      core: '#ECFDF5',
    },
    meteor: {
      tail: 'rgba(165, 243, 252, 0.88)',
      head: '#ECFEFF',
    },
  },
  {
    id: 'crimson',
    name: 'Supernova',
    subtitle: 'Crimson flare & magma',
    previewGradient: ['#F43F5E', '#FB923C'],
    sky: {
      center: '#2D1022',
      mid: '#190B1A',
      edge: '#09040C',
      restCenter: '#251232',
      restMid: '#130B21',
      hazeA: 'rgba(244, 63, 94, 0.12)',
      hazeB: 'rgba(251, 146, 60, 0.10)',
      accent: '#FB7185',
    },
    star: {
      light: '#FFF1F2',
      dark: '#FB7185',
      cross: 'rgba(253, 164, 175, 0.65)',
      glow: 'rgba(244, 63, 94, 0.65)',
    },
    sun: {
      core: '#FEF08A',
      mid: '#F43F5E',
      edge: '#9F1239',
      rayA: 'rgba(251, 113, 133, 0.95)',
      rayB: 'rgba(251, 146, 60, 0.65)',
      glow: 'rgba(244, 63, 94, 0.66)',
    },
    jupiter: {
      gradTop: '#FFE4E6',
      gradMid: '#E11D48',
      gradBottom: '#4C0519',
      bands: [
        'rgba(254, 205, 211, 0.56)',
        'rgba(159, 18, 57, 0.65)',
        'rgba(253, 186, 116, 0.52)',
        'rgba(136, 19, 55, 0.62)',
        'rgba(251, 113, 133, 0.45)',
      ],
      spot: 'rgba(251, 191, 36, 0.9)',
      ring: 'rgba(253, 164, 175, 0.6)',
      moonA: '#FFE4E6',
      moonB: '#FDBA74',
      glow: 'rgba(244, 63, 94, 0.36)',
    },
    nebula: {
      cloudA: 'rgba(244, 63, 94, 0.4)',
      cloudB: 'rgba(251, 146, 60, 0.36)',
      filament: 'rgba(254, 215, 170, 0.85)',
      starA: '#FFF1F2',
      starB: '#FDBA74',
      glowInner: 'rgba(244, 63, 94, 0.6)',
      glowMid: 'rgba(249, 115, 22, 0.28)',
    },
    wormhole: {
      auraInner: 'rgba(225, 29, 72, 0.65)',
      auraOuter: 'rgba(251, 146, 60, 0.3)',
      diskPrimary: 'rgba(251, 113, 133, 0.9)',
      diskAccent: 'rgba(254, 240, 138, 0.9)',
      diskSecondary: 'rgba(249, 115, 22, 0.8)',
      horizonFill: '#0D0208',
      horizonRing: '#FFE4E6',
      innerRing: 'rgba(244, 63, 94, 0.88)',
    },
    comet: {
      glow: 'rgba(251, 113, 133, 0.9)',
      trail: 'rgba(253, 164, 175, 0.72)',
      core: '#FFF1F2',
    },
    meteor: {
      tail: 'rgba(253, 164, 175, 0.88)',
      head: '#FFE4E6',
    },
  },
  {
    id: 'cyber',
    name: 'Neon Astral',
    subtitle: 'Ultraviolet & electric cyan',
    previewGradient: ['#22D3EE', '#E879F9'],
    sky: {
      center: '#1E1145',
      mid: '#11092C',
      edge: '#060314',
      restCenter: '#231350',
      restMid: '#120A30',
      hazeA: 'rgba(34, 211, 238, 0.12)',
      hazeB: 'rgba(232, 121, 249, 0.12)',
      accent: '#22D3EE',
    },
    star: {
      light: '#ECFEFF',
      dark: '#22D3EE',
      cross: 'rgba(232, 121, 249, 0.75)',
      glow: 'rgba(34, 211, 238, 0.7)',
    },
    sun: {
      core: '#FDF4FF',
      mid: '#E879F9',
      edge: '#7E22CE',
      rayA: 'rgba(34, 211, 238, 0.95)',
      rayB: 'rgba(240, 171, 252, 0.72)',
      glow: 'rgba(217, 70, 239, 0.66)',
    },
    jupiter: {
      gradTop: '#F5D0FE',
      gradMid: '#A855F7',
      gradBottom: '#0E7490',
      bands: [
        'rgba(165, 243, 252, 0.65)',
        'rgba(192, 38, 211, 0.6)',
        'rgba(103, 232, 249, 0.56)',
        'rgba(107, 33, 168, 0.62)',
        'rgba(240, 171, 252, 0.5)',
      ],
      spot: 'rgba(34, 211, 238, 0.95)',
      ring: 'rgba(34, 211, 238, 0.78)',
      moonA: '#67E8F9',
      moonB: '#F0ABFC',
      glow: 'rgba(217, 70, 239, 0.38)',
    },
    nebula: {
      cloudA: 'rgba(34, 211, 238, 0.42)',
      cloudB: 'rgba(232, 121, 249, 0.42)',
      filament: 'rgba(245, 208, 254, 0.9)',
      starA: '#FFFFFF',
      starB: '#67E8F9',
      glowInner: 'rgba(217, 70, 239, 0.62)',
      glowMid: 'rgba(34, 211, 238, 0.32)',
    },
    wormhole: {
      auraInner: 'rgba(232, 121, 249, 0.7)',
      auraOuter: 'rgba(34, 211, 238, 0.36)',
      diskPrimary: 'rgba(34, 211, 238, 0.95)',
      diskAccent: 'rgba(240, 171, 252, 0.92)',
      diskSecondary: 'rgba(168, 85, 247, 0.88)',
      horizonFill: '#050214',
      horizonRing: '#67E8F9',
      innerRing: 'rgba(232, 121, 249, 0.95)',
    },
    comet: {
      glow: 'rgba(232, 121, 249, 0.92)',
      trail: 'rgba(34, 211, 238, 0.8)',
      core: '#FFFFFF',
    },
    meteor: {
      tail: 'rgba(103, 232, 249, 0.92)',
      head: '#ECFEFF',
    },
  },
  {
    id: 'eclipse',
    name: 'Silver Eclipse',
    subtitle: 'Monochrome pearl & corona',
    previewGradient: ['#F8FAFC', '#94A3B8'],
    sky: {
      center: '#181E2B',
      mid: '#0D121B',
      edge: '#04060A',
      restCenter: '#1E2436',
      restMid: '#101521',
      hazeA: 'rgba(226, 232, 240, 0.08)',
      hazeB: 'rgba(148, 163, 184, 0.08)',
      accent: '#E2E8F0',
    },
    star: {
      light: '#FFFFFF',
      dark: '#CBD5E1',
      cross: 'rgba(241, 245, 249, 0.65)',
      glow: 'rgba(248, 250, 252, 0.6)',
    },
    sun: {
      core: '#090D16',
      mid: '#1E293B',
      edge: '#F8FAFC',
      rayA: 'rgba(248, 250, 252, 0.95)',
      rayB: 'rgba(148, 163, 184, 0.65)',
      glow: 'rgba(248, 250, 252, 0.58)',
      eclipseCore: true,
    },
    jupiter: {
      gradTop: '#F8FAFC',
      gradMid: '#94A3B8',
      gradBottom: '#1E293B',
      bands: [
        'rgba(248, 250, 252, 0.65)',
        'rgba(51, 65, 85, 0.62)',
        'rgba(226, 232, 240, 0.55)',
        'rgba(30, 41, 59, 0.62)',
        'rgba(203, 213, 225, 0.5)',
      ],
      spot: 'rgba(248, 250, 252, 0.9)',
      ring: 'rgba(226, 232, 240, 0.65)',
      moonA: '#FFFFFF',
      moonB: '#94A3B8',
      glow: 'rgba(226, 232, 240, 0.34)',
    },
    nebula: {
      cloudA: 'rgba(203, 213, 225, 0.35)',
      cloudB: 'rgba(100, 116, 139, 0.42)',
      filament: 'rgba(248, 250, 252, 0.85)',
      starA: '#FFFFFF',
      starB: '#CBD5E1',
      glowInner: 'rgba(226, 232, 240, 0.5)',
      glowMid: 'rgba(148, 163, 184, 0.25)',
    },
    wormhole: {
      auraInner: 'rgba(226, 232, 240, 0.55)',
      auraOuter: 'rgba(148, 163, 184, 0.25)',
      diskPrimary: 'rgba(248, 250, 252, 0.92)',
      diskAccent: 'rgba(148, 163, 184, 0.88)',
      diskSecondary: 'rgba(203, 213, 225, 0.8)',
      horizonFill: '#020408',
      horizonRing: '#FFFFFF',
      innerRing: 'rgba(203, 213, 225, 0.85)',
    },
    comet: {
      glow: 'rgba(248, 250, 252, 0.88)',
      trail: 'rgba(226, 232, 240, 0.72)',
      core: '#FFFFFF',
    },
    meteor: {
      tail: 'rgba(248, 250, 252, 0.9)',
      head: '#FFFFFF',
    },
  },
];

export function getCelestialSkin(skinId: CelestialSkinId): CelestialSkinDefinition {
  return CELESTIAL_SKINS.find((s) => s.id === skinId) || CELESTIAL_SKINS[0];
}
