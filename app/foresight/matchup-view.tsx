import Link from "next/link";
import { ColumnsChart } from "@/components/columns-chart";
import { TeamLogo } from "@/components/face";
import { MatchupForm, type MatchupQuestion } from "@/components/matchup-form";
import { formatDate, tipOff } from "@/lib/dates";
import { MATCHUP, homeEdge, matchup, normal, rate, type Rating } from "@/lib/matchup";
import { text } from "@/lib/params";
import { getLastPlayed, getNextMeeting, getResults, getSeasons, getTeams, today, type Team } from "@/lib/queries";
import { addDays } from "@/lib/season";
import type { SearchParams } from "@/lib/params";

const signed = (n: number, digits = 1) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)}`;
/** The model is well calibrated, but a single game is never certain. */
const percent = (p: number) => (p < 0.01 ? "<1%" : p > 0.99 ? ">99%" : `${Math.round(p * 100)}%`);
const BIN = 5, BINS = 6;

export async function MatchupView({ params }: { params: SearchParams }) {
  const teams = await getTeams();
  const find = (v: string) => teams.find((t) => String(t.id) === v) ?? null;
  const a = find(text(params.a)), b = find(text(params.b));
  const asked = text(params.at);
  const at = asked === "a" || asked === "b" || asked === "n" ? asked : "";
  const question: MatchupQuestion = { a: a ? String(a.id) : "", b: b ? String(b.id) : "", at };
  const page = (result: React.ReactNode) => (
    <MatchupForm asked={question} teams={teams.map((t) => ({ id: t.id, name: t.name }))}>{result}</MatchupForm>
  );
  if (!a || !b || a.id === b.id) return page(<p className="empty">Choose two teams, then press Calculate.</p>);

  const date = today();
  const [season] = await getSeasons();
  const [these, last, meeting] = await Promise.all([getResults(season), getResults(season - 1), getNextMeeting(a.id, b.id, date)]);
  const home = homeEdge([...last, ...these]);
  const lastSeason = rate(last, last.at(-1)?.date ?? date, homeEdge(last), new Map(), { ...MATCHUP, priorGames: 0, halfLife: 1e9 });
  const ratings = rate(these, date, home, new Map([...lastSeason].map(([id, r]) => [id, r.rating])));
  const ra = ratings.get(a.id), rb = ratings.get(b.id);
  if (!ra || !rb) return page(<p className="empty">There are no results yet for one of these teams.</p>);

  const scheduled: -1 | 1 | null = meeting ? (meeting.home_id === a.id ? 1 : -1) : null;
  const venue: -1 | 0 | 1 = at === "a" ? 1 : at === "b" ? -1 : at === "n" ? 0 : scheduled ?? 0;
  // Rest is known only for the scheduled game, so it counts only when the venue is that game's.
  const forMeeting = !!meeting && venue === scheduled;
  const rested = forMeeting ? await getLastPlayed(a.id, b.id, meeting.date) : [];
  const tired = (id: number) => rested.some((r) => r.team_id === id && r.date === addDays(meeting!.date, -1));
  const result = matchup(ra.rating, rb.rating, { venue, home, aTired: tired(a.id), bTired: tired(b.id) });
  const other = (v: -1 | 0 | 1) => matchup(ra.rating, rb.rating, { venue: v, home }).chance;

  const favorite = result.margin >= 0 ? a : b;
  const where = venue === 1 ? `at ${a.name}` : venue === -1 ? `at ${b.name}` : "on a neutral court";
  const record = (id: number) => {
    const won = these.filter((g) => (g.home_id === id && g.home_score > g.away_score) || (g.away_id === id && g.away_score > g.home_score)).length;
    const played = these.filter((g) => g.home_id === id || g.away_id === id).length;
    return `${won}–${played - won}`;
  };
  const meetings = these.filter((g) => (g.home_id === a.id && g.away_id === b.id) || (g.home_id === b.id && g.away_id === a.id));
  const short = (t: Team) => t.short_name;

  // Chance of each final margin, from team A's side, in bands of five points. The end bands hold the tails.
  const band = (lo: number, hi: number) => normal((hi - result.margin) / MATCHUP.sd) - normal((lo - result.margin) / MATCHUP.sd);
  const columns = [
    ...Array.from({ length: BINS }, (_, i) => BINS - i).map((k) => ({ k: -k, lo: k === BINS ? -Infinity : -k * BIN, hi: -(k - 1) * BIN })),
    ...Array.from({ length: BINS }, (_, i) => i + 1).map((k) => ({ k, lo: (k - 1) * BIN, hi: k === BINS ? Infinity : k * BIN })),
  ].map(({ k, lo, hi }) => {
    const winner = k > 0 ? short(a) : short(b), n = Math.abs(k);
    const by = n === BINS ? `${(n - 1) * BIN + 1} or more` : `${(n - 1) * BIN + 1} to ${n * BIN}`;
    const p = band(lo, hi);
    return {
      label: `${k > 0 ? "+" : "−"}${n * BIN}${n === BINS ? "+" : ""}`, value: p * 100, strong: k > 0,
      title: `${winner} win by ${by}`, rows: [["Chance", `${(p * 100).toFixed(1)}%`]] as [string, string][],
    };
  });

  const ratingRows: [string, (r: Rating) => string][] = [
    ["Record this season", (r) => record(r.team_id)],
    ["Average margin", (r) => signed(r.margin)],
    ["Strength of schedule", (r) => signed(r.schedule)],
    [`Last season's rating × ${MATCHUP.carryover}`, (r) => signed(r.prior)],
    ["Weight on this season", (r) => `${Math.round(r.weight * 100)}%`],
  ];

  return page(
    <>
      {!meeting && at === "" && <p className="notice">These teams have no scheduled meeting left this season, so this assumes a neutral court.</p>}
      <section className="panel answer">
        <div className="matchup-chances">
          <p><b>{a.name}</b> vs <b>{b.name}</b>, {where}</p>
          <div className="pair">
            <div><span className="who"><TeamLogo src={a.logo} size={26} />{short(a)}</span><p className="chance">{percent(result.chance)}</p></div>
            <div><span className="who"><TeamLogo src={b.logo} size={26} />{short(b)}</span><p className="chance muted">{percent(1 - result.chance)}</p></div>
          </div>
          <p className="muted">Expected margin: <b style={{ color: "var(--ink)" }}>{favorite.short_name} by {Math.abs(result.margin).toFixed(1)}</b></p>
          {meeting && <p className="muted"><Link href={`/games/${meeting.id}`}>Next meeting: {meeting.away} at {meeting.home}, {formatDate(meeting.date)}, {tipOff(meeting.start_utc)}</Link></p>}
        </div>
        <ColumnsChart unit="%" height={230} label={`Chance of each final margin for the ${a.name}`} columns={columns} />
      </section>

      <div className="columns">
        <section className="section">
          <h2>Why it is {percent(result.chance)}</h2>
          <ol className="steps">
            <li>
              <b>Rate each team.</b> A rating is how many points per game better than an average team it is on a neutral court.
              It starts from the average scoring margin, then credits a team that has faced strong opponents (strength of schedule) and
              discounts one that has not. Recent games count for more: a game&apos;s weight halves every {MATCHUP.halfLife} days.
              Early in a season there is little to go on, so {MATCHUP.carryover * 100}% of last season&apos;s rating is mixed in as if it were {MATCHUP.priorGames} extra games.
            </li>
            <li>
              <b>Turn the gap into an expected margin.</b> The difference in ratings, plus home court: this season and last, home teams have won
              by {home.toFixed(1)} points on average. A team on the second night of a back-to-back loses about {MATCHUP.backToBack} points.
            </li>
            <li>
              <b>Turn the margin into a chance.</b> Real results scatter around the expected margin like a bell curve about {MATCHUP.sd} points wide
              (one standard deviation). The chance of winning is the share of that curve above zero: Φ({result.margin.toFixed(1)} ÷ {MATCHUP.sd}) = {percent(result.chance)} for the {short(a)}.
              A 10-point favorite wins about {percent(normal(10 / MATCHUP.sd))} of the time; a 3-point favorite about {percent(normal(3 / MATCHUP.sd))}.
            </li>
          </ol>
          <div className="table">
            <table>
              <thead><tr><th className="l">Team rating</th><th>{short(a)}</th><th>{short(b)}</th></tr></thead>
              <tbody>
                {ratingRows.map(([label, f]) => <tr key={label}><td className="l">{label}</td><td>{f(ra)}</td><td>{f(rb)}</td></tr>)}
                <tr><td className="l"><b>Rating</b></td><td><b>{signed(ra.rating)}</b></td><td><b>{signed(rb.rating)}</b></td></tr>
              </tbody>
            </table>
          </div>
        </section>
        <section className="section">
          <h2>Expected margin for the {short(a)}</h2>
          <div className="table">
            <table>
              <tbody>
                <tr><td className="l">Rating gap ({short(a)} minus {short(b)})</td><td>{signed(result.ratings)}</td></tr>
                <tr><td className="l">{venue === 0 ? "Neutral court" : `Home court (${venue === 1 ? short(a) : short(b)})`}</td><td>{signed(result.venue)}</td></tr>
                {forMeeting && (tired(a.id) || tired(b.id)) && (
                  <tr><td className="l">Back-to-back ({[a, b].filter((t) => tired(t.id)).map(short).join(" and ")})</td><td>{signed(result.rest)}</td></tr>
                )}
                <tr><td className="l"><b>Expected margin</b></td><td><b>{signed(result.margin)}</b></td></tr>
                <tr><td className="l"><b>Chance the {short(a)} win</b></td><td><b>{percent(result.chance)}</b></td></tr>
              </tbody>
            </table>
          </div>
          <h2>At each venue</h2>
          <div className="table">
            <table>
              <thead><tr><th className="l">Venue</th><th>{short(a)}</th><th>{short(b)}</th></tr></thead>
              <tbody>
                {([[1, `At ${a.name}`], [-1, `At ${b.name}`], [0, "Neutral court"]] as const).map(([v, label]) => (
                  <tr key={v}><td className="l">{v === venue ? <b>{label}</b> : label}</td><td>{percent(other(v))}</td><td>{percent(1 - other(v))}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          {meetings.length > 0 && (
            <>
              <h2>Meetings this season</h2>
              <div className="table">
                <table>
                  <tbody>
                    {meetings.map((g) => (
                      <tr key={g.id}>
                        <td className="l"><Link href={`/games/${g.id}`}>{formatDate(g.date)}</Link></td>
                        <td className="l">{g.home_id === a.id ? `vs ${short(b)}` : `at ${short(b)}`}</td>
                        <td>{(g.home_id === a.id) === (g.home_score > g.away_score) ? "W" : "L"} {g.home_id === a.id ? `${g.home_score}–${g.away_score}` : `${g.away_score}–${g.home_score}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="small muted">
            These games already count in the ratings like any other; past meetings get no extra weight, because they predict little beyond team strength.
            On 3,058 games from 2024-25 to now that the model was not tuned on, it picked the winner 67% of the time, and teams it gave
            about 65% won 63% of the time. It does not know about injuries or rest days other than back-to-backs. For interest, not betting.
          </p>
        </section>
      </div>
    </>,
  );
}
