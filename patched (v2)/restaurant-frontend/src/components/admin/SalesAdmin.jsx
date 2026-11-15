import ErrorMessage from "../ErrorMessage";
import Spinner from "../Spinner";
import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../../api/client";
import { money, toDateInputValue } from "../../utils/format";

function defaultRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 29);
  return { from: toDateInputValue(from), to: toDateInputValue(to) };
}

export default function SalesAdmin() {
  const [range, setRange] = useState(defaultRange);
  const [result, setResult] = useState({ key: null, stats: null, error: "" });
  const key = `${range.from}|${range.to}`;

  useEffect(() => {
    if (!range.from || !range.to) return undefined;
    const controller = new AbortController();
    api
      .get("/admin/stats/daily", {
        params: {
          date_from: range.from,
          date_to: range.to,
          // so "a day" means the day on the admin's own clock
          utc_offset_minutes: -new Date().getTimezoneOffset(),
        },
        signal: controller.signal,
      })
      .then((res) => setResult({ key, stats: res.data, error: "" }))
      .catch((err) => {
        if (!controller.signal.aborted) {
          setResult({ key, stats: null, error: getErrorMessage(err) });
        }
      });
    return () => controller.abort();
  }, [key, range.from, range.to]);

  const loading = result.key !== key;
  const stats = loading ? null : result.stats;
  const maxRevenue = stats ? Math.max(0, ...stats.days.map((d) => d.revenue)) : 0;

  return (
    <div>
      <div className="toolbar">
        <label className="inline-label">
          From
          <input
            type="date"
            value={range.from}
            max={range.to || undefined}
            onChange={(e) => setRange({ ...range, from: e.target.value })}
          />
        </label>
        <label className="inline-label">
          To
          <input
            type="date"
            value={range.to}
            min={range.from || undefined}
            onChange={(e) => setRange({ ...range, to: e.target.value })}
          />
        </label>
      </div>

      {loading && <Spinner label="Loading sales…" />}
      {!loading && <ErrorMessage message={result.error} />}

      {stats && (
        <>
          <div className="stat-cards">
            <div className="panel stat-card">
              <span className="muted">Orders</span>
              <strong className="stat-value">{stats.total_orders}</strong>
            </div>
            <div className="panel stat-card">
              <span className="muted">Revenue</span>
              <strong className="stat-value">{money(stats.total_revenue)}</strong>
            </div>
          </div>
          <p className="muted live-note">Cancelled orders are not counted.</p>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Day</th>
                  <th>Orders</th>
                  <th>Revenue</th>
                  <th className="bar-column">Revenue chart</th>
                </tr>
              </thead>
              <tbody>
                {[...stats.days].reverse().map((d) => (
                  <tr key={d.day}>
                    <td>{d.day}</td>
                    <td>{d.orders}</td>
                    <td>{money(d.revenue)}</td>
                    <td className="bar-column">
                      <div
                        className="bar"
                        style={{ width: maxRevenue ? `${(d.revenue / maxRevenue) * 100}%` : "0%" }}
                        role="img"
                        aria-label={`${money(d.revenue)}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
