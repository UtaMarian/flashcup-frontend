import React from "react";

// Code-split: these are secondary screens (not the auth/dashboard critical
// path), so most users shouldn't pay for their bundle weight on every load.
// Named exports need the `.then(m => ({ default: m.X }))` shape since
// React.lazy only resolves a module's `default`.
export const Stadium = React.lazy(() => import("../features/match/Stadium.jsx"));

export const PlayerMatches = React.lazy(() => import("../features/match/PlayerMatches.jsx").then(m => ({ default: m.PlayerMatches })));

export const ClubPage = React.lazy(() => import("../features/profile/ProfilePages.jsx").then(m => ({ default: m.ClubPage })));

export const PlayerProfilePage = React.lazy(() => import("../features/profile/ProfilePages.jsx").then(m => ({ default: m.PlayerProfilePage })));

export const TrophyCase = React.lazy(() => import("../features/profile/ProfilePages.jsx").then(m => ({ default: m.TrophyCase })));

export const SeasonHistoryTable = React.lazy(() => import("../features/profile/ProfilePages.jsx").then(m => ({ default: m.SeasonHistoryTable })));

export const SocialPage = React.lazy(() => import("../features/social/Social.jsx"));

export const ContactPage = React.lazy(() => import("../features/support/SupportPages.jsx").then(m => ({ default: m.ContactPage })));

export const LegalPage = React.lazy(() => import("../features/support/SupportPages.jsx").then(m => ({ default: m.LegalPage })));

export const ChangelogPage = React.lazy(() => import("../features/support/SupportPages.jsx").then(m => ({ default: m.ChangelogPage })));

export const Predictions = React.lazy(() => import("../features/predictions/Predictions.jsx"));

// Full-screen admin dashboard (BoardUI). Lazy: its code and stylesheet only
// load for admins who open it. Deep links use #/admin/<section>.
export const AdminApp = React.lazy(() => import("../admin/AdminApp.jsx"));

export const isAdminHash = () => window.location.hash === "#/admin" || window.location.hash.startsWith("#/admin/");

export const Lineup = React.lazy(() => import("../features/manager/Lineup.jsx"));

export const TransferHub = React.lazy(() => import("../features/manager/TransferHub.jsx"));

export const MyCardEditor = React.lazy(() => import("../features/profile/PlayerCard.jsx").then(m => ({ default: m.MyCardEditor })));

export const Training = React.lazy(() => import("../features/training/TrainingPage.jsx"));

export const Shop = React.lazy(() => import("../features/shop/ShopPage.jsx"));

export const Competitions = React.lazy(() => import("../features/competitions/CompetitionsPage.jsx"));
