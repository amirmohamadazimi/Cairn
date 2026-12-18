import React from 'react';
import type { CelestialSkinId, CelestialType, FocusSession } from '../types/focus';
import { getCelestialSkin, type CelestialSkinDefinition } from '../utils/celestialSkins';
import { CELESTIAL_CATALOG } from '../utils/focusEngine';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const SKY_ANCHORS: readonly [number, number][] = [
  [0.5, 0.48],
  [0.26, 0.34],
  [0.76, 0.36],
  [0.34, 0.68],
  [0.72, 0.67],
  [0.52, 0.24],
  [0.19, 0.56],
  [0.83, 0.52],
  [0.5, 0.78],
];

const BACKGROUND_STARS: readonly { x: number; y: number; r: number; o: number; delay: number; dur: number }[] = [
  { x: 0.08, y: 0.14, r: 0.9, o: 0.45, delay: 0.2, dur: 3.6 },
  { x: 0.16, y: 0.22, r: 1.2, o: 0.6, delay: 1.1, dur: 4.4 },
  { x: 0.24, y: 0.11, r: 0.8, o: 0.35, delay: 2.0, dur: 3.2 },
  { x: 0.37, y: 0.16, r: 1.1, o: 0.5, delay: 0.6, dur: 5.1 },
  { x: 0.46, y: 0.09, r: 0.9, o: 0.4, delay: 2.8, dur: 4.0 },
  { x: 0.62, y: 0.13, r: 1.3, o: 0.65, delay: 1.4, dur: 4.8 },
  { x: 0.74, y: 0.18, r: 0.9, o: 0.4, delay: 3.1, dur: 3.8 },
  { x: 0.88, y: 0.12, r: 1.1, o: 0.55, delay: 0.4, dur: 4.2 },
  { x: 0.92, y: 0.28, r: 0.8, o: 0.35, delay: 2.3, dur: 3.5 },
  { x: 0.11, y: 0.44, r: 1.0, o: 0.45, delay: 1.7, dur: 4.7 },
  { x: 0.14, y: 0.78, r: 1.2, o: 0.5, delay: 0.9, dur: 3.9 },
  { x: 0.27, y: 0.85, r: 0.8, o: 0.35, delay: 2.6, dur: 4.5 },
  { x: 0.43, y: 0.86, r: 1.0, o: 0.4, delay: 1.2, dur: 3.4 },
  { x: 0.64, y: 0.84, r: 1.1, o: 0.5, delay: 3.4, dur: 4.9 },
  { x: 0.85, y: 0.79, r: 0.9, o: 0.45, delay: 0.7, dur: 3.7 },
  { x: 0.91, y: 0.62, r: 1.1, o: 0.55, delay: 2.1, dur: 4.3 },
  { x: 0.57, y: 0.38, r: 0.8, o: 0.35, delay: 1.5, dur: 5.0 },
  { x: 0.39, y: 0.49, r: 0.9, o: 0.4, delay: 2.9, dur: 3.6 },
];

interface RenderBodyProps {
  type: CelestialType;
  cx: number;
  cy: number;
  scale: number;
  uid: string;
  skin: CelestialSkinDefinition;
  animate?: boolean;
  floatDelay?: number;
}

const CelestialBodyGlyph: React.FC<RenderBodyProps> = ({
  type,
  cx,
  cy,
  scale,
  uid,
  skin,
  animate = true,
  floatDelay = 0,
}) => {
  const floatStyle = animate
    ? { animationDelay: `${floatDelay.toFixed(2)}s` }
    : undefined;

  switch (type) {
    case 'star': {
      const r = 13 * scale;
      const inner = 3.2 * scale;
      const diag = 6.2 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle
              r={r * 1.55}
              fill={`url(#${uid}-glow-star)`}
              className={animate ? 'cosmos-breathe' : ''}
            />
            <g className={animate ? 'cosmos-spin-slow' : ''}>
              <path
                d={`M 0 ${(-diag).toFixed(1)} L ${(inner * 0.65).toFixed(1)} ${(-inner * 0.65).toFixed(1)} L ${diag.toFixed(1)} 0 L ${(inner * 0.65).toFixed(1)} ${(inner * 0.65).toFixed(1)} L 0 ${diag.toFixed(1)} L ${(-inner * 0.65).toFixed(1)} ${(inner * 0.65).toFixed(1)} L ${(-diag).toFixed(1)} 0 L ${(-inner * 0.65).toFixed(1)} ${(-inner * 0.65).toFixed(1)} Z`}
                fill="#FDE047"
                opacity="0.6"
                transform="rotate(45)"
              />
            </g>
            <path
              d={`M 0 ${(-r).toFixed(1)} Q ${inner.toFixed(1)} ${(-inner).toFixed(1)} ${r.toFixed(1)} 0 Q ${inner.toFixed(1)} ${inner.toFixed(1)} 0 ${r.toFixed(1)} Q ${(-inner).toFixed(1)} ${inner.toFixed(1)} ${(-r).toFixed(1)} 0 Q ${(-inner).toFixed(1)} ${(-inner).toFixed(1)} 0 ${(-r).toFixed(1)} Z`}
              fill={`url(#${uid}-fill-star)`}
              className={animate ? 'cosmos-breathe' : ''}
              style={animate ? { animationDuration: '3.6s' } : undefined}
            />
            <circle r={2.2 * scale} fill="#FFFFFF" />
          </g>
        </g>
      );
    }

    case 'sun': {
      const r = 13 * scale;
      const rayInner = r + 3 * scale;
      const rayOuter = r + 8.5 * scale;
      const rays = Array.from({ length: 8 }, (_, i) => {
        const angle = (i * Math.PI) / 4;
        const len = i % 2 === 0 ? rayOuter : rayOuter - 2.2 * scale;
        return {
          x1: Math.cos(angle) * rayInner,
          y1: Math.sin(angle) * rayInner,
          x2: Math.cos(angle) * len,
          y2: Math.sin(angle) * len,
        };
      });
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle
              r={r * 2.2}
              fill={`url(#${uid}-glow-sun)`}
              className={animate ? 'cosmos-breathe' : ''}
            />
            <g className={animate ? 'cosmos-spin-slow' : ''}>
              {rays.map((ray, i) => (
                <line
                  key={i}
                  x1={ray.x1.toFixed(1)}
                  y1={ray.y1.toFixed(1)}
                  x2={ray.x2.toFixed(1)}
                  y2={ray.y2.toFixed(1)}
                  stroke={i % 2 === 0 ? skin.sun.rayA : skin.sun.rayB}
                  strokeWidth={Math.max(1, 1.5 * scale)}
                  strokeLinecap="round"
                  opacity={i % 2 === 0 ? 0.92 : 0.62}
                />
              ))}
            </g>
            {skin.sun.eclipseCore ? (
              <circle
                r={r}
                fill={skin.sun.core}
                stroke={skin.sun.edge}
                strokeWidth={Math.max(1.2, 1.8 * scale)}
              />
            ) : (
              <>
                <circle r={r} fill={`url(#${uid}-fill-sun)`} />
                <circle
                  cx={(-r * 0.25).toFixed(1)}
                  cy={(-r * 0.25).toFixed(1)}
                  r={r * 0.42}
                  fill={skin.sun.core}
                  opacity="0.55"
                />
              </>
            )}
          </g>
        </g>
      );
    }

    case 'jupiter': {
      const r = 17.5 * scale;
      const clipId = `${uid}-jup-${Math.round(cx)}-${Math.round(cy)}`;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <defs>
              <clipPath id={clipId}>
                <circle r={r} />
              </clipPath>
            </defs>
            <circle
              r={r * 1.58}
              fill={`url(#${uid}-glow-jupiter)`}
              className={animate ? 'cosmos-breathe' : ''}
            />
            {/* Tilted ring plane */}
            <ellipse
              rx={r * 1.65}
              ry={r * 0.36}
              fill="none"
              stroke={skin.jupiter.ring}
              strokeWidth={Math.max(0.8, 1.1 * scale)}
              opacity="0.58"
              transform="rotate(-16)"
            />
            {/* Gas giant sphere with curved atmospheric bands */}
            <circle r={r} fill={`url(#${uid}-fill-jupiter)`} />
            <g clipPath={`url(#${clipId})`} transform="rotate(-14)">
              <rect x={-r * 1.2} y={-r * 0.72} width={r * 2.4} height={r * 0.24} fill={skin.jupiter.bands[0]} />
              <rect x={-r * 1.2} y={-r * 0.34} width={r * 2.4} height={r * 0.26} fill={skin.jupiter.bands[1]} />
              <rect x={-r * 1.2} y={-r * 0.02} width={r * 2.4} height={r * 0.22} fill={skin.jupiter.bands[2]} />
              <rect x={-r * 1.2} y={r * 0.26} width={r * 2.4} height={r * 0.26} fill={skin.jupiter.bands[3]} />
              <rect x={-r * 1.2} y={r * 0.58} width={r * 2.4} height={r * 0.22} fill={skin.jupiter.bands[4]} />
              <ellipse
                cx={r * 0.26}
                cy={r * 0.35}
                rx={r * 0.26}
                ry={r * 0.14}
                fill={skin.jupiter.spot}
              />
              <circle cx={r * 0.45} cy={r * 0.2} r={r * 1.06} fill="#0F172A" opacity="0.24" />
            </g>
            {/* Orbiting Galilean moonlet */}
            <g transform="rotate(-16)">
              <g className={animate ? 'cosmos-spin-medium' : ''}>
                <circle
                  cx={(r * 1.56).toFixed(1)}
                  cy="0"
                  r={Math.max(1.6, 2.3 * scale)}
                  fill={skin.jupiter.moonA}
                  opacity="0.95"
                />
                <circle
                  cx={(-r * 1.32).toFixed(1)}
                  cy={(r * 0.18).toFixed(1)}
                  r={Math.max(1.1, 1.5 * scale)}
                  fill={skin.jupiter.moonB}
                  opacity="0.75"
                />
              </g>
            </g>
          </g>
        </g>
      );
    }

    case 'nebula': {
      const r = 19 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <ellipse
              rx={r * 1.6}
              ry={r * 0.96}
              fill={`url(#${uid}-glow-nebula)`}
              transform="rotate(-24)"
              className={animate ? 'cosmos-breathe' : ''}
            />
            <g className={animate ? 'cosmos-spin-slow' : ''}>
              <ellipse
                cx={(-r * 0.28).toFixed(1)}
                cy={(r * 0.12).toFixed(1)}
                rx={r * 0.96}
                ry={r * 0.56}
                fill={skin.nebula.cloudA}
                transform="rotate(22)"
              />
              <ellipse
                cx={(r * 0.24).toFixed(1)}
                cy={(-r * 0.14).toFixed(1)}
                rx={r * 0.9}
                ry={r * 0.5}
                fill={skin.nebula.cloudB}
                transform="rotate(-32)"
              />
              <path
                d={`M ${(-r * 1.05).toFixed(1)} ${(r * 0.35).toFixed(1)} C ${(-r * 0.35).toFixed(1)} ${(-r * 0.65).toFixed(1)}, ${(r * 0.35).toFixed(1)} ${(r * 0.65).toFixed(1)}, ${(r * 1.05).toFixed(1)} ${(-r * 0.35).toFixed(1)}`}
                fill="none"
                stroke={skin.nebula.filament}
                strokeWidth={Math.max(1, 1.4 * scale)}
                strokeLinecap="round"
              />
            </g>
            <circle
              cx={(-r * 0.16).toFixed(1)}
              cy={(-r * 0.06).toFixed(1)}
              r={3.2 * scale}
              fill={skin.nebula.starA}
              className={animate ? 'cosmos-twinkle' : ''}
            />
            <circle
              cx={(r * 0.28).toFixed(1)}
              cy={(r * 0.16).toFixed(1)}
              r={2.1 * scale}
              fill={skin.nebula.starB}
              className={animate ? 'cosmos-twinkle' : ''}
              style={animate ? { animationDelay: '1.2s' } : undefined}
            />
            <circle cx={(-r * 0.58).toFixed(1)} cy={(r * 0.24).toFixed(1)} r={1.3 * scale} fill={skin.nebula.starB} />
          </g>
        </g>
      );
    }

    case 'wormhole': {
      const r = 20 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle
              r={r * 1.7}
              fill={`url(#${uid}-glow-wormhole)`}
              className={animate ? 'cosmos-breathe' : ''}
            />
            <g className={animate ? 'cosmos-spin-medium' : ''}>
              <ellipse
                rx={r * 1.38}
                ry={r * 0.54}
                fill="none"
                stroke={skin.wormhole.diskPrimary}
                strokeWidth={Math.max(1, 1.6 * scale)}
                transform="rotate(-22)"
              />
              <path
                d={`M ${(-r * 1.15).toFixed(1)} ${(r * 0.18).toFixed(1)} A ${(r * 1.15).toFixed(1)} ${(r * 0.65).toFixed(1)} -20 0 1 ${(r * 0.95).toFixed(1)} ${(-r * 0.38).toFixed(1)}`}
                fill="none"
                stroke={skin.wormhole.diskAccent}
                strokeWidth={Math.max(0.9, 1.3 * scale)}
                strokeLinecap="round"
              />
              <circle cx={(-r * 1.18).toFixed(1)} cy={(-r * 0.36).toFixed(1)} r={1.7 * scale} fill={skin.wormhole.diskAccent} />
            </g>
            <g className={animate ? 'cosmos-spin-reverse' : ''}>
              <ellipse
                rx={r * 1.14}
                ry={r * 0.44}
                fill="none"
                stroke={skin.wormhole.diskSecondary}
                strokeWidth={Math.max(0.9, 1.35 * scale)}
                transform="rotate(24)"
              />
              <path
                d={`M ${(r * 1.15).toFixed(1)} ${(-r * 0.14).toFixed(1)} A ${(r * 1.1).toFixed(1)} ${(r * 0.62).toFixed(1)} -20 0 1 ${(-r * 0.92).toFixed(1)} ${(r * 0.4).toFixed(1)}`}
                fill="none"
                stroke={skin.wormhole.diskPrimary}
                strokeWidth={Math.max(0.9, 1.3 * scale)}
                strokeLinecap="round"
              />
              <circle cx={(r * 1.12).toFixed(1)} cy={(r * 0.44).toFixed(1)} r={1.5 * scale} fill={skin.wormhole.horizonRing} />
            </g>
            <circle
              r={r * 0.55}
              fill={skin.wormhole.horizonFill}
              stroke={skin.wormhole.horizonRing}
              strokeWidth={Math.max(1.2, 1.8 * scale)}
            />
            <circle
              r={r * 0.37}
              fill="none"
              stroke={skin.wormhole.innerRing}
              strokeWidth={Math.max(0.7, 1 * scale)}
            />
          </g>
        </g>
      );
    }

    case 'blue_dwarf': {
      const r = 13 * scale;
      const inner = 2.9 * scale;
      const diag = 6.8 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle r={r * 1.65} fill="#38BDF8" opacity="0.24" />
            <circle r={r * 1.05} fill="#7DD3FC" opacity="0.22" />
            <g className={animate ? 'cosmos-spin-slow' : ''}>
              <path
                d={`M 0 ${(-diag).toFixed(1)} L ${(inner * 0.6).toFixed(1)} ${(-inner * 0.6).toFixed(1)} L ${diag.toFixed(1)} 0 L ${(inner * 0.6).toFixed(1)} ${(inner * 0.6).toFixed(1)} L 0 ${diag.toFixed(1)} L ${(-inner * 0.6).toFixed(1)} ${(inner * 0.6).toFixed(1)} L ${(-diag).toFixed(1)} 0 L ${(-inner * 0.6).toFixed(1)} ${(-inner * 0.6).toFixed(1)} Z`}
                fill="#BAE6FD"
                opacity="0.72"
                transform="rotate(45)"
              />
            </g>
            <path
              d={`M 0 ${(-r).toFixed(1)} Q ${inner.toFixed(1)} ${(-inner).toFixed(1)} ${r.toFixed(1)} 0 Q ${inner.toFixed(1)} ${inner.toFixed(1)} 0 ${r.toFixed(1)} Q ${(-inner).toFixed(1)} ${inner.toFixed(1)} ${(-r).toFixed(1)} 0 Q ${(-inner).toFixed(1)} ${(-inner).toFixed(1)} 0 ${(-r).toFixed(1)} Z`}
              fill="#38BDF8"
            />
            <circle r={3.1 * scale} fill="#F0F9FF" />
          </g>
        </g>
      );
    }

    case 'red_sun': {
      const r = 13.5 * scale;
      const rayInner = r + 2.5 * scale;
      const rayOuter = r + 8.5 * scale;
      const rays = Array.from({ length: 10 }, (_, i) => {
        const angle = (i * Math.PI * 2) / 10;
        const len = i % 2 === 0 ? rayOuter : rayOuter - 2.6 * scale;
        return {
          x1: Math.cos(angle) * rayInner,
          y1: Math.sin(angle) * rayInner,
          x2: Math.cos(angle) * len,
          y2: Math.sin(angle) * len,
        };
      });
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle r={r * 2.15} fill="#DC2626" opacity="0.24" />
            <circle r={r * 1.5} fill="#EF4444" opacity="0.28" />
            <g className={animate ? 'cosmos-spin-slow' : ''}>
              {rays.map((ray, i) => (
                <line
                  key={i}
                  x1={ray.x1.toFixed(1)}
                  y1={ray.y1.toFixed(1)}
                  x2={ray.x2.toFixed(1)}
                  y2={ray.y2.toFixed(1)}
                  stroke={i % 2 === 0 ? '#FCA5A5' : '#EF4444'}
                  strokeWidth={Math.max(1.1, 1.7 * scale)}
                  strokeLinecap="round"
                />
              ))}
            </g>
            <circle r={r} fill="#DC2626" />
            <circle cx={(-r * 0.22).toFixed(1)} cy={(-r * 0.22).toFixed(1)} r={r * 0.62} fill="#F97316" opacity="0.72" />
            <circle cx={(r * 0.26).toFixed(1)} cy={(r * 0.18).toFixed(1)} r={r * 0.22} fill="#7F1D1D" opacity="0.75" />
            <circle cx={(-r * 0.28).toFixed(1)} cy={(-r * 0.3).toFixed(1)} r={r * 0.28} fill="#FEE2E2" opacity="0.75" />
          </g>
        </g>
      );
    }

    case 'white_dwarf': {
      const r = 10.5 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle r={r * 2.4} fill="#E0F2FE" opacity="0.22" />
            <circle r={r * 1.6} fill="#38BDF8" opacity="0.24" />
            <line x1={-r * 1.9} y1="0" x2={r * 1.9} y2="0" stroke="#F8FAFC" strokeWidth={Math.max(1, 1.3 * scale)} opacity="0.75" />
            <line x1="0" y1={-r * 1.9} x2="0" y2={r * 1.9} stroke="#F8FAFC" strokeWidth={Math.max(1, 1.3 * scale)} opacity="0.75" />
            <circle r={r} fill="#F8FAFC" stroke="#7DD3FC" strokeWidth={Math.max(1.2, 1.8 * scale)} />
            <circle r={r * 0.48} fill="#FFFFFF" />
          </g>
        </g>
      );
    }

    case 'red_earth': {
      const r = 16 * scale;
      const clipId = `${uid}-rede-${Math.round(cx)}-${Math.round(cy)}`;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <defs>
              <clipPath id={clipId}>
                <circle r={r} />
              </clipPath>
            </defs>
            <circle r={r * 1.55} fill="#DC2626" opacity="0.22" />
            <circle r={r} fill="#B91C1C" />
            <g clipPath={`url(#${clipId})`}>
              <ellipse cx={-r * 0.28} cy={-r * 0.2} rx={r * 0.72} ry={r * 0.56} fill="#EA580C" opacity="0.72" />
              <path d={`M ${-r * 0.8} ${r * 0.12} Q ${-r * 0.15} ${-r * 0.15} ${r * 0.45} ${r * 0.24} L ${r * 0.2} ${r * 0.65} Q ${-r * 0.4} ${r * 0.55} ${-r * 0.85} ${r * 0.35} Z`} fill="#7F1D1D" opacity="0.78" />
              <path d={`M ${r * 0.1} ${-r * 0.35} Q ${r * 0.55} ${-r * 0.1} ${r * 0.85} ${-r * 0.4} Z`} fill="#FCA5A5" opacity="0.38" />
              {/* Polar ice caps */}
              <ellipse cx="0" cy={-r * 0.92} rx={r * 0.56} ry={r * 0.22} fill="#FEF2F2" opacity="0.88" />
              <ellipse cx="0" cy={r * 0.96} rx={r * 0.42} ry={r * 0.16} fill="#FEE2E2" opacity="0.7" />
              <circle cx={r * 0.48} cy={r * 0.28} r={r * 1.04} fill="#0F172A" opacity="0.28" />
            </g>
            <circle cx={r * 1.38} cy={-r * 0.48} r={Math.max(1.8, 2.4 * scale)} fill="#E2E8F0" />
          </g>
        </g>
      );
    }

    case 'venus': {
      const r = 16.5 * scale;
      const clipId = `${uid}-ven-${Math.round(cx)}-${Math.round(cy)}`;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <defs>
              <clipPath id={clipId}>
                <circle r={r} />
              </clipPath>
            </defs>
            <circle r={r * 1.62} fill="#F59E0B" opacity="0.24" />
            <circle r={r} fill="#D97706" />
            <g clipPath={`url(#${clipId})`} transform="rotate(-18)">
              <rect x={-r * 1.2} y={-r * 0.85} width={r * 2.4} height={r * 0.48} fill="#FEF3C7" opacity="0.6" />
              <path d={`M ${-r * 1.1} ${-r * 0.25} Q 0 ${-r * 0.02} ${r * 1.1} ${-r * 0.35} L ${r * 1.1} ${r * 0.15} Q 0 ${r * 0.32} ${-r * 1.1} ${r * 0.05} Z`} fill="#FDE68A" opacity="0.78" />
              <path d={`M ${-r * 1.1} ${r * 0.28} Q ${-r * 0.2} ${r * 0.52} ${r * 1.1} ${r * 0.22} L ${r * 1.1} ${r * 0.72} L ${-r * 1.1} ${r * 0.72} Z`} fill="#B45309" opacity="0.65" />
              <circle cx={r * 0.48} cy={r * 0.2} r={r * 1.05} fill="#451A03" opacity="0.28" />
            </g>
            <circle r={r} fill="none" stroke="#FEF3C7" strokeWidth={Math.max(0.8, 1.2 * scale)} opacity="0.45" />
          </g>
        </g>
      );
    }

    case 'saturn': {
      const r = 14.5 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle r={r * 1.7} fill="#FCD34D" opacity="0.2" />
            <g transform="rotate(-22)">
              <ellipse rx={r * 2.0} ry={r * 0.48} fill="none" stroke="#FDE68A" strokeWidth={Math.max(1.8, 3.2 * scale)} opacity="0.62" />
              <ellipse rx={r * 1.62} ry={r * 0.36} fill="none" stroke="#D97706" strokeWidth={Math.max(0.9, 1.4 * scale)} opacity="0.72" />
            </g>
            <circle r={r} fill="#FDE68A" />
            <path d={`M ${-r * 0.96} ${-r * 0.1} A ${r} ${r} 0 0 1 ${r * 0.96} ${-r * 0.1} Z`} fill="#D97706" opacity="0.32" />
            <path d={`M ${-r * 0.98} ${r * 0.15} L ${r * 0.98} ${r * 0.15} L ${r * 0.86} ${r * 0.48} L ${-r * 0.86} ${r * 0.48} Z`} fill="#B45309" opacity="0.42" />
            <g transform="rotate(-22)">
              <path
                d={`M ${(-r * 2.0).toFixed(1)} 0 A ${(r * 2.0).toFixed(1)} ${(r * 0.48).toFixed(1)} 0 0 0 ${(r * 2.0).toFixed(1)} 0`}
                fill="none"
                stroke="#FEF3C7"
                strokeWidth={Math.max(1.8, 3.0 * scale)}
                opacity="0.88"
              />
            </g>
          </g>
        </g>
      );
    }

    case 'rose_nebula': {
      const r = 19 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <ellipse rx={r * 1.65} ry={r * 0.98} fill="#F43F5E" opacity="0.2" transform="rotate(-18)" />
            <g className={animate ? 'cosmos-spin-slow' : ''}>
              <ellipse cx={(-r * 0.28).toFixed(1)} cy={(r * 0.1).toFixed(1)} rx={r * 0.98} ry={r * 0.56} fill="#EC4899" opacity="0.45" transform="rotate(26)" />
              <ellipse cx={(r * 0.24).toFixed(1)} cy={(-r * 0.16).toFixed(1)} rx={r * 0.92} ry={r * 0.5} fill="#FB7185" opacity="0.48" transform="rotate(-34)" />
              <path
                d={`M ${(-r * 1.0).toFixed(1)} ${(r * 0.34).toFixed(1)} C ${(-r * 0.35).toFixed(1)} ${(-r * 0.65).toFixed(1)}, ${(r * 0.35).toFixed(1)} ${(r * 0.65).toFixed(1)}, ${(r * 1.0).toFixed(1)} ${(-r * 0.34).toFixed(1)}`}
                fill="none"
                stroke="#FDE047"
                strokeWidth={Math.max(1, 1.3 * scale)}
                opacity="0.72"
              />
            </g>
            <circle cx={(-r * 0.14).toFixed(1)} cy={(-r * 0.05).toFixed(1)} r={3.2 * scale} fill="#FFF1F2" />
            <circle cx={(r * 0.3).toFixed(1)} cy={(r * 0.14).toFixed(1)} r={2.2 * scale} fill="#FDE68A" />
          </g>
        </g>
      );
    }

    case 'pulsar': {
      const r = 17 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle r={r * 1.9} fill="#67E8F9" opacity="0.2" />
            <g transform="rotate(-30)">
              {/* Relativistic polar jets */}
              <polygon points={`0,${(-r * 0.3).toFixed(1)} ${(-r * 0.28).toFixed(1)},${(-r * 2.05).toFixed(1)} ${(r * 0.28).toFixed(1)},${(-r * 2.05).toFixed(1)}`} fill="#67E8F9" opacity="0.62" />
              <polygon points={`0,${(r * 0.3).toFixed(1)} ${(-r * 0.28).toFixed(1)},${(r * 2.05).toFixed(1)} ${(r * 0.28).toFixed(1)},${(r * 2.05).toFixed(1)}`} fill="#818CF8" opacity="0.58" />
              <ellipse rx={r * 1.45} ry={r * 0.36} fill="none" stroke="#38BDF8" strokeWidth={Math.max(1.2, 1.8 * scale)} opacity="0.85" />
            </g>
            <circle r={r * 0.52} fill="#ECFEFF" stroke="#22D3EE" strokeWidth={Math.max(1.2, 2 * scale)} />
            <circle r={r * 0.24} fill="#FFFFFF" />
          </g>
        </g>
      );
    }

    case 'galaxy': {
      const r = 20 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <ellipse rx={r * 1.55} ry={r * 0.9} fill="#A78BFA" opacity="0.24" transform="rotate(-18)" />
            <g transform="rotate(-18)">
              <g className={animate ? 'cosmos-spin-slow' : ''}>
                <path
                  d={`M 0 0 C ${(r * 0.45).toFixed(1)} ${(-r * 0.65).toFixed(1)}, ${(r * 1.25).toFixed(1)} ${(-r * 0.42).toFixed(1)}, ${(r * 1.42).toFixed(1)} ${(r * 0.25).toFixed(1)}`}
                  fill="none"
                  stroke="#C4B5FD"
                  strokeWidth={Math.max(1.8, 3.2 * scale)}
                  strokeLinecap="round"
                  opacity="0.82"
                />
                <path
                  d={`M 0 0 C ${(-r * 0.45).toFixed(1)} ${(r * 0.65).toFixed(1)}, ${(-r * 1.25).toFixed(1)} ${(r * 0.42).toFixed(1)}, ${(-r * 1.42).toFixed(1)} ${(-r * 0.25).toFixed(1)}`}
                  fill="none"
                  stroke="#F472B6"
                  strokeWidth={Math.max(1.8, 3.2 * scale)}
                  strokeLinecap="round"
                  opacity="0.78"
                />
                <circle cx={(r * 1.1).toFixed(1)} cy={(-r * 0.12).toFixed(1)} r={1.6 * scale} fill="#FEF08A" />
                <circle cx={(-r * 1.05).toFixed(1)} cy={(r * 0.18).toFixed(1)} r={1.5 * scale} fill="#67E8F9" />
              </g>
            </g>
            <ellipse rx={r * 0.48} ry={r * 0.34} fill="#FEF9C3" transform="rotate(-18)" />
            <circle r={r * 0.2} fill="#FFFFFF" />
          </g>
        </g>
      );
    }

    case 'hypernova': {
      const r = 19 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`}>
          <g className={animate ? 'cosmos-float' : ''} style={floatStyle}>
            <circle r={r * 1.95} fill="#FACC15" opacity="0.22" />
            <g className={animate ? 'cosmos-spin-medium' : ''}>
              <ellipse rx={r * 1.55} ry={r * 0.46} fill="none" stroke="#22D3EE" strokeWidth={Math.max(1.2, 2.0 * scale)} transform="rotate(-24)" opacity="0.9" />
              <ellipse rx={r * 1.55} ry={r * 0.46} fill="none" stroke="#FDE047" strokeWidth={Math.max(1.1, 1.8 * scale)} transform="rotate(34)" opacity="0.88" />
            </g>
            <path
              d={`M 0 ${(-r * 1.18).toFixed(1)} L ${(r * 0.26).toFixed(1)} ${(-r * 0.26).toFixed(1)} L ${(r * 1.18).toFixed(1)} 0 L ${(r * 0.26).toFixed(1)} ${(r * 0.26).toFixed(1)} L 0 ${(r * 1.18).toFixed(1)} L ${(-r * 0.26).toFixed(1)} ${(r * 0.26).toFixed(1)} L ${(-r * 1.18).toFixed(1)} 0 L ${(-r * 0.26).toFixed(1)} ${(-r * 0.26).toFixed(1)} Z`}
              fill="#FDE047"
            />
            <circle r={r * 0.42} fill="#FFFFFF" />
          </g>
        </g>
      );
    }

    case 'meteor':
    default: {
      const len = 18 * scale;
      return (
        <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)}) rotate(-32)`}>
          <g className={animate ? 'cosmos-breathe' : ''}>
            <line
              x1={(-len).toFixed(1)}
              y1="0"
              x2="0"
              y2="0"
              stroke={`url(#${uid}-fill-meteor)`}
              strokeWidth={Math.max(1.2, 2 * scale)}
              strokeLinecap="round"
            />
            <circle r={Math.max(1.6, 2.3 * scale)} fill="#E2E8F0" opacity="0.9" />
          </g>
        </g>
      );
    }
  }
};

interface SkyIllustrationProps {
  sessions: FocusSession[];
  selectedSessionId?: string | null;
  onSelectSession?: (session: FocusSession) => void;
  activePreview?: {
    celestialType: CelestialType;
    progress: number; // 0..1
    isRunning: boolean;
  } | null;
  skinId?: CelestialSkinId;
  compact?: boolean;
  className?: string;
}

export const SkyIllustration: React.FC<SkyIllustrationProps> = ({
  sessions,
  selectedSessionId,
  onSelectSession,
  activePreview = null,
  skinId = 'observatory',
  compact = false,
  className = '',
}) => {
  const skin = getCelestialSkin(skinId);
  const completed = [...sessions]
    .filter((s) => s.status === 'completed')
    .sort((a, b) => a.startedAtMs - b.startedAtMs);
  const abandoned = sessions.filter((s) => s.status === 'abandoned');

  const viewWidth = compact ? 180 : 380;
  const viewHeight = compact ? 148 : 290;
  const uid = React.useId().replace(/:/g, '');

  const positioned = completed.map((session, idx) => {
    const seed = hashString(session.id);
    const [baseX, baseY] = SKY_ANCHORS[idx % SKY_ANCHORS.length];
    const jitterX = (((seed % 11) - 5) / 100) * (compact ? 0.6 : 1.0);
    const jitterY = ((((seed >> 4) % 11) - 5) / 100) * (compact ? 0.5 : 0.9);
    const cx = Math.min(0.87, Math.max(0.13, baseX + jitterX)) * viewWidth;
    const cy = Math.min(0.82, Math.max(0.18, baseY + jitterY)) * viewHeight;
    const baseScale = compact ? 0.62 : 1.02;
    const crowdScale = completed.length > 5 ? 0.86 : 1;
    return {
      session,
      cx,
      cy,
      scale: baseScale * crowdScale,
      floatDelay: (seed % 50) / 10,
    };
  });

  const previewAnchor = SKY_ANCHORS[completed.length % SKY_ANCHORS.length];
  const previewCx = previewAnchor[0] * viewWidth;
  const previewCy = previewAnchor[1] * viewHeight;
  const previewRadius = compact ? 18 : 30;
  const previewCirc = 2 * Math.PI * previewRadius;
  const previewOffset =
    previewCirc * (1 - Math.min(1, Math.max(0, activePreview?.progress ?? 0)));

  return (
    <svg
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      className={`w-full h-full select-none rounded-lg ${className}`}
      role="img"
      aria-label={`Night sky with ${completed.length} illuminated celestial ${
        completed.length === 1 ? 'object' : 'objects'
      }${abandoned.length > 0 ? ` and ${abandoned.length} fading meteors` : ''}`}
      data-testid="sky-svg"
      data-object-count={completed.length}
    >
      <defs>
        <radialGradient id={`${uid}-sky-bg`} cx="50%" cy="32%" r="78%">
          <stop offset="0%" stopColor={skin.sky.center} />
          <stop offset="58%" stopColor={skin.sky.mid} />
          <stop offset="100%" stopColor={skin.sky.edge} />
        </radialGradient>

        <radialGradient id={`${uid}-glow-star`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.star.dark} stopOpacity="0.58" />
          <stop offset="100%" stopColor={skin.star.dark} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-fill-star`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={skin.star.light} />
          <stop offset="100%" stopColor={skin.star.dark} />
        </linearGradient>

        <radialGradient id={`${uid}-glow-sun`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.sun.mid} stopOpacity="0.62" />
          <stop offset="55%" stopColor={skin.sun.edge} stopOpacity="0.18" />
          <stop offset="100%" stopColor={skin.sun.edge} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-fill-sun`} cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor={skin.sun.core} />
          <stop offset="55%" stopColor={skin.sun.mid} />
          <stop offset="100%" stopColor={skin.sun.edge} />
        </radialGradient>

        <radialGradient id={`${uid}-glow-jupiter`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.jupiter.gradTop} stopOpacity="0.34" />
          <stop offset="100%" stopColor={skin.jupiter.gradTop} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-fill-jupiter`} x1="20%" y1="10%" x2="80%" y2="90%">
          <stop offset="0%" stopColor={skin.jupiter.gradTop} />
          <stop offset="50%" stopColor={skin.jupiter.gradMid} />
          <stop offset="100%" stopColor={skin.jupiter.gradBottom} />
        </linearGradient>

        <radialGradient id={`${uid}-glow-nebula`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.nebula.starB} stopOpacity="0.52" />
          <stop offset="55%" stopColor={skin.sky.accent} stopOpacity="0.22" />
          <stop offset="100%" stopColor={skin.sky.edge} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={`${uid}-glow-wormhole`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.wormhole.diskSecondary} stopOpacity="0.68" />
          <stop offset="48%" stopColor={skin.wormhole.diskPrimary} stopOpacity="0.32" />
          <stop offset="100%" stopColor={skin.wormhole.diskPrimary} stopOpacity="0" />
        </radialGradient>

        <linearGradient id={`${uid}-fill-meteor`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#94A3B8" stopOpacity="0" />
          <stop offset="100%" stopColor={skin.meteor.head} stopOpacity="0.88" />
        </linearGradient>
      </defs>

      {/* Deep observatory night-sky canvas */}
      <rect x="0" y="0" width={viewWidth} height={viewHeight} rx="8" fill={`url(#${uid}-sky-bg)`} />

      {/* Subtle astronomical meridian & celestial arcs */}
      {!compact && (
        <g opacity="0.14" stroke="#94A3B8" fill="none">
          <circle
            cx={viewWidth / 2}
            cy={viewHeight / 2}
            r={viewHeight * 0.42}
            strokeDasharray="2 6"
            className="cosmos-spin-slow"
            style={{ animationDuration: '90s' }}
          />
          <ellipse cx={viewWidth / 2} cy={viewHeight / 2} rx={viewWidth * 0.38} ry={viewHeight * 0.22} />
          <line x1="20" y1={viewHeight - 20} x2={viewWidth - 20} y2={viewHeight - 20} opacity="0.6" />
        </g>
      )}

      {/* Ambient twinkling starfield */}
      {BACKGROUND_STARS.map((st, idx) => (
        <circle
          key={idx}
          cx={(st.x * viewWidth).toFixed(1)}
          cy={(st.y * viewHeight).toFixed(1)}
          r={compact ? st.r * 0.72 : st.r}
          fill="#E2E8F0"
          opacity={st.o}
          className={compact ? '' : 'cosmos-twinkle'}
          style={{
            animationDelay: `${st.delay}s`,
            animationDuration: `${st.dur}s`,
          }}
        />
      ))}

      {/* Occasional serene ambient shooting star (non-compact only) */}
      {!compact && (
        <g className="cosmos-shoot" transform="translate(60, 34)">
          <line
            x1="-28"
            y1="-15"
            x2="0"
            y2="0"
            stroke={`url(#${uid}-fill-meteor)`}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="0" cy="0" r="1.5" fill="#FFFFFF" />
        </g>
      )}

      {/* Faint constellation threads connecting completed sessions */}
      {positioned.length > 1 && (
        <polyline
          points={positioned.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ')}
          fill="none"
          stroke="#94A3B8"
          strokeWidth={compact ? 0.65 : 0.9}
          strokeDasharray="3 5"
          opacity="0.34"
        />
      )}

      {/* Empty sky invitation */}
      {completed.length === 0 && !activePreview && !compact && (
        <g>
          <circle
            cx={viewWidth / 2}
            cy={viewHeight / 2 - 6}
            r="26"
            fill="none"
            stroke="#475569"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            className="cosmos-spin-slow"
          />
          <text
            x={viewWidth / 2}
            y={viewHeight / 2 + 44}
            textAnchor="middle"
            fill="#94A3B8"
            fontSize="12"
            fontFamily="var(--font-sans)"
          >
            Complete a focus block to illuminate your sky
          </text>
        </g>
      )}

      {/* Fading meteors for unfinished sessions */}
      {abandoned.slice(0, 3).map((meteor, idx) => {
        const mx = (0.18 + idx * 0.28) * viewWidth;
        const my = (0.16 + (idx % 2) * 0.08) * viewHeight;
        const isSelected = selectedSessionId === meteor.id;
        return (
          <g
            key={meteor.id}
            role={onSelectSession ? 'button' : undefined}
            tabIndex={onSelectSession ? 0 : undefined}
            aria-label={
              onSelectSession
                ? `Inspect Fading Meteor: ${meteor.taskTitle} (${meteor.durationMinutes}m)`
                : undefined
            }
            onClick={onSelectSession ? () => onSelectSession(meteor) : undefined}
            onKeyDown={
              onSelectSession
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSession(meteor);
                    }
                  }
                : undefined
            }
            className={onSelectSession ? 'cursor-pointer focus:outline-none' : ''}
          >
            {isSelected && (
              <circle
                cx={mx}
                cy={my}
                r={compact ? 9 : 14}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="1.2"
                strokeDasharray="2 3"
              />
            )}
            <CelestialBodyGlyph
              type="meteor"
              cx={mx}
              cy={my}
              scale={compact ? 0.6 : 0.9}
              uid={uid}
              skin={skin}
              animate={!compact}
            />
          </g>
        );
      })}

      {/* Illuminated Celestial Bodies */}
      {positioned.map((item) => {
        const meta = CELESTIAL_CATALOG[item.session.celestialType];
        const isSelected = selectedSessionId === item.session.id;
        return (
          <g
            key={item.session.id}
            role={onSelectSession ? 'button' : undefined}
            tabIndex={onSelectSession ? 0 : undefined}
            aria-label={
              onSelectSession
                ? `Inspect ${meta.name}: ${item.session.taskTitle} (${item.session.durationMinutes}m)`
                : undefined
            }
            onClick={onSelectSession ? () => onSelectSession(item.session) : undefined}
            onKeyDown={
              onSelectSession
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSession(item.session);
                    }
                  }
                : undefined
            }
            className={
              onSelectSession
                ? 'cursor-pointer transition-opacity hover:opacity-95 focus:outline-none'
                : ''
            }
          >
            {isSelected && !compact && (
              <circle
                cx={item.cx}
                cy={item.cy}
                r={27 * item.scale}
                fill="none"
                stroke={skin.sky.accent}
                strokeWidth="1.2"
                strokeDasharray="3 3"
                opacity="0.85"
                className="cosmos-spin-slow"
              />
            )}
            <CelestialBodyGlyph
              type={item.session.celestialType}
              cx={item.cx}
              cy={item.cy}
              scale={item.scale}
              uid={uid}
              skin={skin}
              animate={!compact}
              floatDelay={item.floatDelay}
            />
          </g>
        );
      })}

      {/* Coalescing celestial preview during an active timer */}
      {activePreview && (
        <g>
          <circle
            cx={previewCx}
            cy={previewCy}
            r={previewRadius}
            fill="none"
            stroke="#334155"
            strokeWidth="1.4"
            strokeDasharray="3 4"
            className={activePreview.isRunning ? 'cosmos-spin-slow' : ''}
          />
          <circle
            cx={previewCx}
            cy={previewCy}
            r={previewRadius}
            fill="none"
            stroke={skin.sky.accent}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeDasharray={previewCirc}
            strokeDashoffset={previewOffset}
            transform={`rotate(-90 ${previewCx.toFixed(1)} ${previewCy.toFixed(1)})`}
          />
          <g opacity={0.42 + Math.min(0.58, activePreview.progress * 0.58)}>
            <CelestialBodyGlyph
              type={activePreview.celestialType}
              cx={previewCx}
              cy={previewCy}
              scale={(compact ? 0.55 : 0.86) * (0.74 + activePreview.progress * 0.26)}
              uid={uid}
              skin={skin}
              animate={activePreview.isRunning}
            />
          </g>
        </g>
      )}
    </svg>
  );
};

export const CelestialSwatch: React.FC<{
  type: CelestialType;
  size?: number;
  animate?: boolean;
  skinId?: CelestialSkinId;
}> = ({
  type,
  size = 24,
  animate = false,
  skinId = 'observatory',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const skin = getCelestialSkin(skinId);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      aria-hidden="true"
      className="shrink-0 rounded-md"
    >
      <defs>
        <radialGradient id={`${uid}-glow-star`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.star.dark} stopOpacity="0.55" />
          <stop offset="100%" stopColor={skin.star.dark} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-fill-star`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={skin.star.light} />
          <stop offset="100%" stopColor={skin.star.dark} />
        </linearGradient>
        <radialGradient id={`${uid}-glow-sun`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.sun.mid} stopOpacity="0.6" />
          <stop offset="100%" stopColor={skin.sun.edge} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-fill-sun`} cx="35%" cy="35%" r="70%">
          <stop offset="0%" stopColor={skin.sun.core} />
          <stop offset="55%" stopColor={skin.sun.mid} />
          <stop offset="100%" stopColor={skin.sun.edge} />
        </radialGradient>
        <radialGradient id={`${uid}-glow-jupiter`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.jupiter.gradTop} stopOpacity="0.35" />
          <stop offset="100%" stopColor={skin.jupiter.gradTop} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-fill-jupiter`} x1="20%" y1="10%" x2="80%" y2="90%">
          <stop offset="0%" stopColor={skin.jupiter.gradTop} />
          <stop offset="50%" stopColor={skin.jupiter.gradMid} />
          <stop offset="100%" stopColor={skin.jupiter.gradBottom} />
        </linearGradient>
        <radialGradient id={`${uid}-glow-nebula`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.nebula.starB} stopOpacity="0.6" />
          <stop offset="100%" stopColor={skin.sky.edge} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-glow-wormhole`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={skin.wormhole.diskSecondary} stopOpacity="0.68" />
          <stop offset="100%" stopColor={skin.wormhole.diskPrimary} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${uid}-fill-meteor`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#94A3B8" stopOpacity="0" />
          <stop offset="100%" stopColor={skin.meteor.head} stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <rect width="44" height="44" rx="8" fill={skin.sky.mid} />
      <CelestialBodyGlyph type={type} cx={22} cy={22} scale={0.76} uid={uid} skin={skin} animate={animate} />
    </svg>
  );
};
