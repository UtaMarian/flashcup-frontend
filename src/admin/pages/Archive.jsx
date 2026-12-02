import React, { useEffect, useState } from "react";
import { RiMedalLine } from "@remixicon/react";
import { Select, SelectItem } from "@/components/base/select/select";
import { Accordion, AccordionItem } from "@/components/base/accordion/accordion";
import { api } from "../../lib/api";
import { Panel, EmptyState, ErrorBanner, SubHeading } from "../ui.jsx";

/* ---------------------------------------------------------
   ADMIN · ARHIVĂ — final standings and top scorers of every finished
   season, plus the all-time records.
--------------------------------------------------------- */

export default function ArchivePage() {
  const [seasons, setSeasons] = useState([]);
  const [seasonNumber, setSeasonNumber] = useState(null);
  const [archives, setArchives] = useState([]);
  const [records, setRecords] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listSeasons().then(({ seasons }) => {
      const finished = seasons.filter((s) => s.status === "FINISHED");
      setSeasons(finished);
      if (finished.length) setSeasonNumber(finished[0].number); else setLoading(false);
    }).catch((e) => { setError(e.message); setLoading(false); });
    api.getRecords().then(setRecords).catch(() => {});
  }, []);

  useEffect(() => {
    if (seasonNumber == null) return;
    setLoading(true);
    api.getSeasonArchive(seasonNumber).then(({ archives }) => setArchives(archives)).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [seasonNumber]);

  return (
    <div className="flex flex-col gap-5">
      <ErrorBanner>{error}</ErrorBanner>

      <Panel
        title="Arhivă sezoane"
        description="Clasamentele finale și golgheterii fiecărei competiții încheiate."
        actions={seasons.length > 0 && (
          <Select aria-label="Sezon" size="sm" selectedKey={String(seasonNumber)} onSelectionChange={(k) => setSeasonNumber(Number(k))} className="w-40">
            {seasons.map((s) => <SelectItem key={s.number} id={String(s.number)}>Sezonul {s.number}</SelectItem>)}
          </Select>
        )}
      >
        {loading ? <p className="text-body-2-regular text-text-tertiary">Se încarcă…</p>
          : seasons.length === 0 ? <EmptyState>Niciun sezon încheiat încă.</EmptyState>
            : archives.length === 0 ? <EmptyState>Niciun rezultat arhivat pentru acest sezon.</EmptyState> : (
              <Accordion variant="separated">
                {archives.map((a) => (
                  <AccordionItem
                    key={a.id}
                    id={a.id}
                    icon={RiMedalLine}
                    title={a.leagueName}
                    description={a.championTeamName ? `Campioană: ${a.championTeamName}` : undefined}
                  >
                    <ArchiveBody archive={a} />
                  </AccordionItem>
                ))}
              </Accordion>
            )}
      </Panel>

      {records && (
        <Panel title="Recorduri all-time">
          <div className="grid gap-6 md:grid-cols-3">
            <RecordList title="Golgheteri" rows={records.topScorers} valueKey="totalGoals" unit="goluri" />
            <RecordList title="Pase decisive" rows={records.topAssists} valueKey="totalAssists" unit="pase" />
            <RecordList title="Meciuri jucate" rows={records.topMatches} valueKey="totalMatches" unit="meciuri" />
          </div>
        </Panel>
      )}
    </div>
  );
}

function ArchiveBody({ archive }) {
  const isLeague = archive.leagueType === "LIGA";
  return (
    <div className="flex flex-col gap-5">
      <div className="overflow-x-auto">
        <table className="bui-table bui-table-sm">
          <thead>
            <tr>
              <th className="w-10">#</th><th>Echipă</th>
              {isLeague && ["MJ", "V", "E", "Î", "GM", "GP", "Pct"].map((h) => <th key={h} className="text-end">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {archive.standings.map((s) => (
              <tr key={s.id}>
                <td className="tabular-nums text-text-tertiary">{s.position}</td>
                <td className="font-medium">{s.teamName}</td>
                {isLeague && (
                  <>
                    {[s.played, s.wins, s.draws, s.losses, s.goalsFor, s.goalsAgainst].map((v, i) => <td key={i} className="text-end tabular-nums">{v}</td>)}
                    <td className="text-end font-semibold tabular-nums">{s.points}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {archive.topScorers.length > 0 && (
        <div className="flex flex-col gap-2">
          <SubHeading>Golgheteri</SubHeading>
          <ol className="divide-y divide-border-table">
            {archive.topScorers.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-1.5 text-body-2-regular">
                <span className="min-w-0 truncate text-text-primary">{s.playerName} <span className="text-text-tertiary">({s.teamName})</span></span>
                <span className="shrink-0 tabular-nums text-text-secondary">{s.goals} goluri · {s.assists} pase</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function RecordList({ title, rows, valueKey, unit }) {
  return (
    <div className="flex flex-col gap-2">
      <SubHeading>{title}</SubHeading>
      {rows.length === 0 ? <span className="text-body-2-regular text-text-tertiary">—</span> : (
        <ol className="flex flex-col gap-1.5">
          {rows.map((r, i) => (
            <li key={r.id} className="flex items-center justify-between gap-2 text-body-2-regular">
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-4 text-caption-1-semibold tabular-nums text-text-tertiary">{i + 1}</span>
                <span className="truncate text-text-primary">{r.firstName} {r.lastName}</span>
              </span>
              <span className="shrink-0 tabular-nums text-text-secondary">{r[valueKey]} {unit}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
