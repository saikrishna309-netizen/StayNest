import React, { useState } from 'react';

interface HeroIsometricBuildingProps {
  startingRentRupees?: number;
  freeBedsCount?: number;
}

export const HeroIsometricBuilding: React.FC<HeroIsometricBuildingProps> = ({
  startingRentRupees = 6500,
  freeBedsCount = 3,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 8).toFixed(2)),
      ry: Number((px * 10).toFixed(2)),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0 });

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      className="relative w-full max-w-[470px] mx-auto select-none flex items-center justify-center max-h-[260px] sm:max-h-[340px] lg:max-h-none py-2 sm:py-4"
      style={{ perspective: '1100px' }}
    >
      {/* Subtle Ambient Lighting Glow Behind 3D Building */}
      <div
        className="pointer-events-none absolute -inset-4 rounded-full blur-3xl opacity-70"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(234, 88, 12, 0.16) 0%, rgba(217, 119, 6, 0.11) 42%, rgba(16, 185, 129, 0.08) 70%, transparent 100%)',
        }}
      />

      {/* Interactive 3D Perspective Tilt Container */}
      <div
        className="relative w-full transition-transform duration-300 ease-out"
        style={{
          transformStyle: 'preserve-3d',
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        {/* Isometric Architectural Co-Living Cutaway Miniature SVG */}
        <svg
          viewBox="0 0 540 460"
          className="w-full h-auto max-h-[250px] sm:max-h-[330px] lg:max-h-[395px] drop-shadow-[0_24px_38px_rgba(26,26,26,0.12)]"
          role="img"
          aria-label="3D isometric cutaway showcase of a StayNests co-living PG building"
        >
          <defs>
            <linearGradient id="plinthTop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F3EFE8" />
            </linearGradient>
            <linearGradient id="wallLeft" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F7F3EC" />
              <stop offset="100%" stopColor="#E6DEC8" />
            </linearGradient>
            <linearGradient id="wallRight" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFDF9" />
              <stop offset="100%" stopColor="#EFE9DD" />
            </linearGradient>
            <linearGradient id="woodAccent" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <linearGradient id="roomGlow" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="100%" stopColor="#FDE68A" stopOpacity="0.65" />
            </linearGradient>
            <linearGradient id="glassPane" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="solarPanel" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E3A8A" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
          </defs>

          {/* Soft Ground Pedestal Shadow */}
          <ellipse cx="270" cy="404" rx="195" ry="42" fill="#D6CFC2" opacity="0.45" />

          {/* Isometric Base Plinth */}
          <polygon points="270,295 470,368 270,440 70,368" fill="url(#plinthTop)" stroke="#E5DEC9" strokeWidth="1.5" />
          <polygon points="70,368 270,440 270,452 70,380" fill="#E6DFD3" />
          <polygon points="270,440 470,368 470,380 270,452" fill="#D5CCB9" />

          {/* Entry Walkway Stones */}
          <polygon points="180,386 218,399 200,407 162,394" fill="#D97706" opacity="0.35" />
          <polygon points="154,398 188,410 172,418 138,405" fill="#D97706" opacity="0.28" />

          {/* Garden Bushes Around Base */}
          <g>
            <ellipse cx="115" cy="368" rx="18" ry="12" fill="#10B981" />
            <ellipse cx="129" cy="364" rx="14" ry="10" fill="#34D399" />
            <ellipse cx="425" cy="365" rx="17" ry="11" fill="#10B981" />
            <ellipse cx="412" cy="362" rx="13" ry="9" fill="#059669" />
          </g>

          {/* LEFT OUTER WALL (3 Stories) */}
          <polygon points="122,135 268,188 268,388 122,335" fill="url(#wallLeft)" stroke="#DFD6C5" strokeWidth="1.2" />

          {/* Wood Vertical Entrance Column & Canopy */}
          <polygon points="210,308 258,325 258,384 210,367" fill="#78350F" opacity="0.88" />
          <polygon points="217,316 250,328 250,380 217,368" fill="#FEF3C7" opacity="0.72" />
          <polygon points="198,295 266,320 245,332 178,307" fill="url(#woodAccent)" />

          {/* Left Facade Glass Balconies (Floor 2 & 3) */}
          <g>
            {/* Floor 2 Balcony */}
            <polygon points="132,232 200,256 200,295 132,271" fill="#334155" opacity="0.16" />
            <polygon points="140,224 195,244 195,286 140,266" fill="#FDE68A" opacity="0.5" />
            <polygon points="125,260 202,288 202,306 125,278" fill="url(#glassPane)" stroke="#94A3B8" strokeWidth="1" />
            <circle cx="145" cy="264" r="6" fill="#10B981" />
            <circle cx="155" cy="268" r="5" fill="#059669" />

            {/* Floor 3 Balcony */}
            <polygon points="132,166 200,190 200,229 132,205" fill="#334155" opacity="0.16" />
            <polygon points="140,158 195,178 195,220 140,200" fill="#FDE68A" opacity="0.52" />
            <polygon points="125,194 202,222 202,240 125,212" fill="url(#glassPane)" stroke="#94A3B8" strokeWidth="1" />
            <circle cx="146" cy="198" r="6" fill="#10B981" />
          </g>

          {/* Floor Divider Slabs (Left side) */}
          <polygon points="118,204 270,260 270,269 118,213" fill="#FFFFFF" stroke="#E5DEC9" strokeWidth="1" />
          <polygon points="118,271 270,327 270,336 118,280" fill="#FFFFFF" stroke="#E5DEC9" strokeWidth="1" />

          {/* RIGHT OPEN CUTAWAY SECTION (Showing Furnished Co-Living Rooms!) */}
          <polygon points="268,188 418,133 418,334 268,388" fill="url(#wallRight)" stroke="#DFD6C5" strokeWidth="1.2" />

          {/* Back Cutaway Interior Rooms Backing */}
          {/* Top Cutaway Room (3rd Floor Bedroom) */}
          <g>
            <polygon points="274,193 410,143 410,206 274,255" fill="url(#roomGlow)" />
            {/* Cozy Single Bed in 3rd Floor Room */}
            <polygon points="315,214 362,197 388,207 341,224" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
            <polygon points="315,214 341,224 341,234 315,224" fill="#E2E8F0" />
            <polygon points="341,224 388,207 388,217 341,234" fill="#CBD5E1" />
            <polygon points="354,198 370,192 383,197 367,203" fill="#EA580C" opacity="0.88" />
            {/* Warm Study Desk & Lamp */}
            <polygon points="282,228 308,218 320,223 294,233" fill="#B45309" />
            <circle cx="294" cy="210" r="5" fill="#F59E0B" />
            <circle cx="294" cy="210" r="10" fill="#FDE68A" opacity="0.45" />
          </g>

          {/* Middle Cutaway Room (2nd Floor Double Sharing + Sofa Lounge) */}
          <g>
            <polygon points="274,262 410,213 410,274 274,322" fill="url(#roomGlow)" />
            {/* Bed 1 */}
            <polygon points="282,284 320,270 342,279 304,293" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
            <polygon points="304,293 342,279 342,288 304,302" fill="#CBD5E1" />
            <polygon points="314,271 327,266 338,270 325,275" fill="#10B981" opacity="0.85" />
            {/* Bed 2 */}
            <polygon points="348,260 386,246 405,254 367,268" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
            <polygon points="367,268 405,254 405,263 367,277" fill="#CBD5E1" />
            <polygon points="378,247 391,242 401,246 388,251" fill="#EA580C" opacity="0.85" />
            {/* Framed Wall Art */}
            <polygon points="338,236 355,230 355,244 338,250" fill="#EA580C" opacity="0.35" stroke="#EA580C" strokeWidth="0.8" />
          </g>

          {/* Ground Cutaway Room (Lobby / Co-Working + Dining) */}
          <g>
            <polygon points="274,330 410,281 410,336 274,385" fill="#FFFBEB" />
            {/* Warm Lounge Sofa */}
            <polygon points="315,342 365,324 382,331 332,349" fill="#D97706" />
            <polygon points="332,349 382,331 382,343 332,361" fill="#B45309" />
            {/* Dining / Co-working Table */}
            <polygon points="282,358 312,347 326,353 296,364" fill="#1A1A1A" opacity="0.8" />
            {/* Indoor Potted Plant */}
            <circle cx="395" cy="316" r="8" fill="#10B981" />
            <rect x="392" y="322" width="6" height="8" rx="1" fill="#92400E" />
          </g>

          {/* Floor Divider Slabs (Right Cutaway Edge) */}
          <polygon points="268,256 420,201 420,210 268,265" fill="#FFFFFF" stroke="#DFD6C5" strokeWidth="1" />
          <polygon points="268,323 420,268 420,277 268,332" fill="#FFFFFF" stroke="#DFD6C5" strokeWidth="1" />

          {/* Corner Structural White Pillar */}
          <polygon points="263,184 274,184 274,390 263,390" fill="#FFFFFF" stroke="#E5DEC9" strokeWidth="1" />

          {/* ROOFTOP TERRACE */}
          <polygon points="270,82 424,136 270,192 116,136" fill="#F8F5EE" stroke="#DFD6C5" strokeWidth="1.5" />
          <polygon points="116,136 270,192 270,202 116,146" fill="#EBE4D6" />
          <polygon points="270,192 424,136 424,146 270,202" fill="#DFD6C5" />

          {/* Rooftop Wood Pergola Deck */}
          <polygon points="168,128 242,101 285,117 211,144" fill="#D97706" opacity="0.22" />
          <line x1="176" y1="125" x2="219" y2="141" stroke="#B45309" strokeWidth="2.5" />
          <line x1="196" y1="118" x2="239" y2="134" stroke="#B45309" strokeWidth="2.5" />
          <line x1="216" y1="111" x2="259" y2="127" stroke="#B45309" strokeWidth="2.5" />

          {/* Solar Panels on Roof */}
          <g>
            <polygon points="295,122 338,107 368,118 325,133" fill="url(#solarPanel)" stroke="#93C5FD" strokeWidth="1" />
            <line x1="316" y1="115" x2="346" y2="126" stroke="#93C5FD" strokeWidth="0.8" opacity="0.7" />
            <line x1="308" y1="127" x2="352" y2="112" stroke="#93C5FD" strokeWidth="0.8" opacity="0.7" />
          </g>

          {/* Rooftop Plants */}
          <circle cx="152" cy="134" r="9" fill="#10B981" />
          <circle cx="163" cy="129" r="7" fill="#34D399" />
          <circle cx="270" cy="170" r="8" fill="#10B981" />
          <circle cx="382" cy="136" r="8" fill="#059669" />
        </svg>

        {/* 4 Floating Frosted-Glass Badges */}
        {/* 1. Top-Left: Verified PG */}
        <div
          className="animate-float absolute top-2 sm:top-5 left-1 sm:left-2 backdrop-blur-md bg-white/90 border border-[#EAE6DF] shadow-lg rounded-full px-3 sm:px-3.5 py-1.5 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#1A1A1A]"
          style={{ transform: 'translateZ(26px)' }}
        >
          <span className="w-4 h-4 rounded-full bg-[#10B981]/15 text-[#10B981] flex items-center justify-center text-[10px]">
            <i className="fa-solid fa-check" />
          </span>
          <span>Verified PG</span>
        </div>

        {/* 2. Top-Right: 3 Beds Free */}
        <div
          className="animate-float-delayed absolute top-5 sm:top-9 right-1 sm:right-2 backdrop-blur-md bg-white/90 border border-[#EAE6DF] shadow-lg rounded-full px-3 sm:px-3.5 py-1.5 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#1A1A1A]"
          style={{ transform: 'translateZ(30px)' }}
        >
          <span className="text-[#EA580C] text-xs">
            <i className="fa-solid fa-bolt" />
          </span>
          <span className="tabular-nums">{freeBedsCount} Beds Free</span>
        </div>

        {/* 3. Bottom-Left: From ₹6,500/mo */}
        <div
          className="animate-float-delayed absolute bottom-6 sm:bottom-11 left-0 sm:left-3 backdrop-blur-md bg-white/90 border border-[#EAE6DF] shadow-lg rounded-full px-3 sm:px-3.5 py-1.5 flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#1A1A1A] tabular-nums"
          style={{ transform: 'translateZ(24px)' }}
        >
          <span className="w-2 h-2 rounded-full bg-[#EA580C]" />
          <span>From ₹{startingRentRupees.toLocaleString('en-IN')}/mo</span>
        </div>

        {/* 4. Bottom-Right: Food Included */}
        <div
          className="animate-float absolute bottom-8 sm:bottom-14 right-1 sm:right-2 backdrop-blur-md bg-white/90 border border-[#EAE6DF] shadow-lg rounded-full px-3 sm:px-3.5 py-1.5 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#1A1A1A]"
          style={{ transform: 'translateZ(28px)' }}
        >
          <span className="text-[#D97706] text-xs">
            <i className="fa-solid fa-utensils" />
          </span>
          <span>Food Included</span>
        </div>
      </div>
    </div>
  );
};
