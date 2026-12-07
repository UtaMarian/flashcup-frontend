import React from "react";
import seasonPassArt from "../../img_background/season_pass.webp";

/* ---------------------------------------------------------
   The "Season Pass completed" trophy with the season number in
   its red centre. Used everywhere the trophy shows: the pass page,
   the dashboard card, the rewards panel, the trophy cabinet and
   the admin panel.

   The art is 512×524; the red disc is centred at (50%, 48.6%) and
   is ~35% of the width across, so the number is sized from the
   width. `width` is in px; `style`/`className` go on the wrapper
   (a filter there greys out the number together with the art).
--------------------------------------------------------- */

export const SEASON_PASS_RATIO = 524 / 512; // height / width

export default function SeasonPassBadge({ season, width, className = "", style, title }) {
  const fontSize = Math.max(9, Math.round(width * (String(season ?? "").length > 2 ? 0.17 : 0.23)));
  return (
    <span className={`relative inline-block shrink-0 align-middle ${className}`}
      style={{ width, height: Math.round(width * SEASON_PASS_RATIO), ...style }} title={title}>
      <img src={seasonPassArt} alt="" draggable={false} className="block w-full h-full" />
      {season != null && (
        <span aria-label={`S${season}`} className="absolute inset-x-0 flex items-center justify-center pointer-events-none select-none"
          style={{ top: "48.6%", height: 0 }}>
          <span style={{
            fontFamily: "'Teko', 'Arial Narrow', sans-serif", fontWeight: 700, fontSize, lineHeight: 1,
            transform: "translateY(0.08em)",
            backgroundImage: "linear-gradient(180deg, #FFF8DC 0%, #FFD45E 50%, #D18A1E 100%)",
            WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
            filter: `drop-shadow(0 ${Math.max(1, Math.round(width / 90))}px 0 #5A0A0A) drop-shadow(0 0 ${Math.max(2, Math.round(width / 40))}px rgba(0,0,0,0.55))`,
          }}>
            {season}
          </span>
        </span>
      )}
    </span>
  );
}
