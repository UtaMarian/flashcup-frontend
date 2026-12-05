import { Dumbbell, Zap, Gift, Sparkles, Target, MapPin, Megaphone, Trophy, Flame } from "lucide-react";
import evErling from "../img_background/events/erling.jpg";
import evMessi from "../img_background/events/messi.webp";
import evWall from "../img_background/events/wall.jpg";
import evBall from "../img_background/events/wp8255680.webp";
import evPitch from "../img_background/events/photo-1434648957308-5e6a859697e8.avif";
import { C } from "./theme.js";

/* ---------------------------------------------------------
   EVENT METADATA — label / blurb / icon / colours per event
   type, shared by the admin panel, the banner and the
   player Evenimente page.
--------------------------------------------------------- */
export const EVENT_META = {
  DOUBLE_TRAINING_XP:        { label: "XP dublu la antrenament",     icon: Dumbbell,  accent: "#1F6F4A", tint: "#E4F1E9", cover: evErling, link: "training",    linkLabel: "Mergi la antrenament" },
  DOUBLE_MATCH_XP:           { label: "XP dublu din meciuri",        icon: Zap,       accent: "#1F6F4A", tint: "#E4F1E9", cover: evMessi,  link: "match",       linkLabel: "Vezi meciurile" },
  DOUBLE_MATCH_REWARDS:      { label: "Recompense duble per meci",   icon: Gift,      accent: "#B4791C", tint: "#FCEED2", cover: evBall,   link: "match",       linkLabel: "Vezi meciurile" },
  DOUBLE_GOAL_ASSIST_REWARDS:{ label: "Recompense duble gol/assist", icon: Trophy,    accent: "#B4791C", tint: "#FCEED2", cover: evErling, link: "match",       linkLabel: "Vezi meciurile" },
  DOUBLE_CHOREO_INFLUENCE:   { label: "Influență dublă în meci",     icon: Megaphone, accent: "#2E6BC6", tint: "#E3ECF9", cover: evWall,   link: "match",       linkLabel: "Vezi meciurile" },
  FAST_ENERGY_REGEN:         { label: "Regenerare energie rapidă",   icon: Zap,       accent: "#1F6F4A", tint: "#E4F1E9", cover: evBall,   link: "training",    linkLabel: "Mergi la antrenament" },
  REWARD_WHEEL:              { label: "Roata recompenselor",         icon: Sparkles,  accent: "#B4791C", tint: "#FCEED2", cover: evWall,   link: "events",      linkLabel: "Învârte roata" },
  POSITION_CHANGE:           { label: "Schimbă poziția jucătorului", icon: MapPin,    accent: "#2E6BC6", tint: "#E3ECF9", cover: evPitch,  link: "events",      linkLabel: "Schimbă poziția" },
  DERBY_WEEK:                { label: "Săptămâna derby-urilor",      icon: Flame,     accent: "#C4483C", tint: "#F6E1DF", cover: evWall,   link: "match",       linkLabel: "Vezi meciurile" },
  SUPERBET:                  { label: "Superpariu ×10",              icon: Target,    accent: "#C4483C", tint: "#F6E1DF", cover: evMessi,  link: "predictions", linkLabel: "Mergi la predicții" },
};

export function eventMeta(type) {
  return EVENT_META[type] || { label: type, icon: Sparkles, accent: C.amberDeep, tint: "#F1F3F0", cover: evPitch, link: "events", linkLabel: "Vezi evenimentele" };
}

/** Translated event label — pass the `t` from useI18n(). Falls back to the raw type. */
export function eventLabel(type, t) {
  return EVENT_META[type] ? t(`event.${type}`) : (type || "");
}

/** Translated CTA label for the page an event links to — pass the `t` from useI18n(). */
export function eventLinkLabel(type, t) {
  return EVENT_META[type] ? t(`event.link.${type}`) : t("event.link.fallback");
}

/** Fallback page cover for the Evenimente screen itself. */
export const EVENTS_PAGE_COVER = evWall;
