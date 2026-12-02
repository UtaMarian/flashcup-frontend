import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";

/** Leagues (+ teams, + season readiness) for the leagues and teams pages. */
export function useLeagueData({ withTeams = false, withReadiness = false } = {}) {
  const [leagues, setLeagues] = useState([]);
  const [teams, setTeams] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    setError("");
    const jobs = [api.listLeagues().then(({ leagues }) => setLeagues(leagues))];
    if (withTeams) jobs.push(api.listTeams().then(({ teams }) => setTeams(teams)));
    if (withReadiness) jobs.push(api.getSeasonReadiness().then(setReadiness).catch(() => setReadiness(null)));
    return Promise.all(jobs).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [withTeams, withReadiness]);
  useEffect(() => { load(); }, [load]);

  return { leagues, teams, readiness, loading, error, load };
}
