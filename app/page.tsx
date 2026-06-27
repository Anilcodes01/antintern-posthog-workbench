import Link from "next/link";
import { connection } from "next/server";
import {
  breakdownOptions,
  getPostHogDashboard,
  intervalOptions,
  metricOptions,
  parseDashboardFilters,
  rangeOptions,
  type ActivityPoint,
  type BreakdownKey,
  type DashboardData,
  type DashboardFilters,
  type MetricKey,
} from "@/lib/posthog";

type ReadyDashboardData = Extract<DashboardData, { status: "ready" }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata = {
  title: "Vanguard Analyze",
  description: "PostHog analytics dashboard for Vanguard analysis.",
};

const numberFormat = new Intl.NumberFormat("en");

function formatNumber(value: number) {
  return numberFormat.format(value);
}

function formatPercent(current: number, previous: number) {
  if (previous === 0) {
    return current > 0 ? "+100%" : "0%";
  }

  const change = ((current - previous) / previous) * 100;
  const sign = change > 0 ? "+" : "";

  return `${sign}${change.toFixed(1)}%`;
}

function formatDateTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function readableLabel(value: string) {
  if (value.length <= 64) {
    return value;
  }

  return `${value.slice(0, 61)}...`;
}

function hasActiveFilters(filters: DashboardFilters) {
  return Boolean(filters.event || filters.eventSearch || filters.page || filters.person);
}

function MetricCard({
  metric,
  comparisonLabel,
}: {
  metric: ReadyDashboardData["metrics"][number];
  comparisonLabel: string;
}) {
  const hasPrevious = metric.previousValue > 0;
  const trend = formatPercent(metric.value, metric.previousValue);
  const positive = !trend.startsWith("-");

  return (
    <article className="rounded-lg border border-[#d8ded1] bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#5f675a]">{metric.label}</p>
          <p className="mt-3 font-mono text-3xl font-semibold text-[#182016]">
            {formatNumber(metric.value)}
          </p>
        </div>
        <span
          className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold ${
            positive
              ? "bg-[#e3f4df] text-[#256532]"
              : "bg-[#fde8e6] text-[#9f2f25]"
          }`}
        >
          {hasPrevious ? trend : "live"}
        </span>
      </div>
      <p className="mt-5 text-sm text-[#70786a]">
        {metric.help}
        {hasPrevious ? ` vs ${comparisonLabel.toLowerCase()}` : ""}
      </p>
    </article>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-2 text-sm font-medium text-[#4d5748]">
      <span>{label}</span>
      {children}
    </label>
  );
}

function SelectField<T extends string>({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <Field label={label}>
      <select
        name={name}
        defaultValue={value}
        className="h-11 rounded-md border border-[#cbd3c4] bg-white px-3 text-sm text-[#172018] outline-none focus:border-[#4f7cc8]"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

function TextField({
  name,
  label,
  value,
  placeholder,
  list,
}: {
  name: string;
  label: string;
  value: string;
  placeholder?: string;
  list?: string;
}) {
  return (
    <Field label={label}>
      <input
        name={name}
        defaultValue={value}
        placeholder={placeholder}
        list={list}
        className="h-11 rounded-md border border-[#cbd3c4] bg-white px-3 text-sm text-[#172018] outline-none placeholder:text-[#9aa393] focus:border-[#4f7cc8]"
      />
    </Field>
  );
}

function FilterPanel({
  filters,
  eventOptions,
}: {
  filters: DashboardFilters;
  eventOptions: ReadyDashboardData["topEvents"];
}) {
  return (
    <form
      method="get"
      className="rounded-lg border border-[#d8ded1] bg-white p-5 shadow-sm"
    >
      <datalist id="event-options">
        {eventOptions.map((event) => (
          <option key={event.label} value={event.label} />
        ))}
      </datalist>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <SelectField name="range" label="Window" value={filters.range} options={rangeOptions} />
        <Field label="From">
          <input
            name="from"
            type="date"
            defaultValue={filters.from}
            className="h-11 rounded-md border border-[#cbd3c4] bg-white px-3 text-sm text-[#172018] outline-none focus:border-[#4f7cc8]"
          />
        </Field>
        <Field label="To">
          <input
            name="to"
            type="date"
            defaultValue={filters.to}
            className="h-11 rounded-md border border-[#cbd3c4] bg-white px-3 text-sm text-[#172018] outline-none focus:border-[#4f7cc8]"
          />
        </Field>
        <SelectField
          name="interval"
          label="Interval"
          value={filters.interval}
          options={intervalOptions}
        />
        <SelectField
          name="limit"
          label="Rows"
          value={String(filters.limit)}
          options={[
            { value: "5", label: "5 rows" },
            { value: "10", label: "10 rows" },
            { value: "25", label: "25 rows" },
            { value: "50", label: "50 rows" },
          ]}
        />
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <TextField
          name="event"
          label="Event"
          value={filters.event}
          placeholder="$pageview"
          list="event-options"
        />
        <TextField
          name="eventSearch"
          label="Event contains"
          value={filters.eventSearch}
          placeholder="checkout"
        />
        <TextField
          name="page"
          label="URL contains"
          value={filters.page}
          placeholder="/pricing"
        />
        <TextField
          name="person"
          label="Person contains"
          value={filters.person}
          placeholder="person id"
        />
        <SelectField<BreakdownKey>
          name="breakdown"
          label="Breakdown"
          value={filters.breakdown}
          options={breakdownOptions}
        />
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <SelectField<MetricKey>
          name="sortBy"
          label="Rank by"
          value={filters.sortBy}
          options={metricOptions}
        />
        <div className="flex gap-3">
          <Link
            href="/"
            className="inline-flex h-11 items-center rounded-md border border-[#cbd3c4] px-4 text-sm font-semibold text-[#4d5748]"
          >
            Reset
          </Link>
          <button
            type="submit"
            className="h-11 rounded-md bg-[#172018] px-5 text-sm font-semibold text-white"
          >
            Apply
          </button>
        </div>
      </div>
    </form>
  );
}

function QuerySummary({
  data,
}: {
  data: ReadyDashboardData;
}) {
  const filters = data.filters;
  const chips = [
    data.windowLabel,
    filters.interval,
    `breakdown: ${filters.breakdown}`,
    `rank: ${filters.sortBy}`,
    filters.event ? `event: ${filters.event}` : "",
    filters.eventSearch ? `event contains: ${filters.eventSearch}` : "",
    filters.page ? `url contains: ${filters.page}` : "",
    filters.person ? `person contains: ${filters.person}` : "",
  ].filter(Boolean);

  return (
    <div className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <span
          key={chip}
          className="rounded-md border border-[#d8ded1] bg-white px-3 py-1.5 text-xs font-medium text-[#4d5748]"
        >
          {chip}
        </span>
      ))}
    </div>
  );
}

function ActivityChart({ activity }: { activity: ActivityPoint[] }) {
  const maxEvents = Math.max(...activity.map((point) => point.events), 1);
  const maxUsers = Math.max(...activity.map((point) => point.users), 1);
  const maxPageviews = Math.max(...activity.map((point) => point.pageviews), 1);

  if (activity.length === 0) {
    return (
      <div className="flex h-96 items-center justify-center rounded-lg border border-[#d8ded1] bg-white text-sm text-[#70786a] shadow-sm">
        No activity matches this filter set.
      </div>
    );
  }

  return (
    <section className="rounded-lg border border-[#d8ded1] bg-white p-5 shadow-sm">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#172018]">Activity</h2>
          <p className="mt-1 text-sm text-[#70786a]">Events, users, and pageviews over time.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs font-medium">
          <span className="rounded-md bg-[#e7f0ff] px-2 py-1 text-[#28558f]">Events</span>
          <span className="rounded-md bg-[#e3f4df] px-2 py-1 text-[#256532]">Users</span>
          <span className="rounded-md bg-[#fff0d5] px-2 py-1 text-[#8a5c00]">Pageviews</span>
        </div>
      </div>
      <div
        className="grid h-72 items-end gap-2 overflow-x-auto"
        style={{ gridTemplateColumns: `repeat(${activity.length}, minmax(18px, 1fr))` }}
      >
        {activity.map((point) => (
          <div key={point.bucket} className="flex h-full min-w-[18px] flex-col justify-end gap-1">
            <div className="flex h-56 items-end gap-1">
              <div
                className="w-full rounded-t-sm bg-[#4f7cc8]"
                style={{ height: `${Math.max((point.events / maxEvents) * 100, point.events ? 3 : 1)}%` }}
                title={`${point.label}: ${formatNumber(point.events)} events`}
              />
              <div
                className="w-full rounded-t-sm bg-[#2f7d57]"
                style={{ height: `${Math.max((point.users / maxUsers) * 100, point.users ? 3 : 1)}%` }}
                title={`${point.label}: ${formatNumber(point.users)} users`}
              />
              <div
                className="w-full rounded-t-sm bg-[#d79a22]"
                style={{ height: `${Math.max((point.pageviews / maxPageviews) * 100, point.pageviews ? 3 : 1)}%` }}
                title={`${point.label}: ${formatNumber(point.pageviews)} pageviews`}
              />
            </div>
            <p className="truncate text-center font-mono text-[10px] text-[#70786a]">
              {point.label.slice(5)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

function BreakdownTable({
  title,
  rows,
  sortBy,
}: {
  title: string;
  rows: ReadyDashboardData["breakdown"];
  sortBy: MetricKey;
}) {
  const maxValue = Math.max(...rows.map((row) => row[sortBy]), 1);

  return (
    <section className="rounded-lg border border-[#d8ded1] bg-white shadow-sm">
      <div className="border-b border-[#d8ded1] px-5 py-4">
        <h2 className="text-base font-semibold text-[#172018]">{title}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-[#f5f7f1] text-xs uppercase text-[#70786a]">
            <tr>
              <th className="px-5 py-3 font-semibold">Value</th>
              <th className="px-5 py-3 font-semibold">Events</th>
              <th className="px-5 py-3 font-semibold">Users</th>
              <th className="px-5 py-3 font-semibold">Pageviews</th>
              <th className="px-5 py-3 font-semibold">Share</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf0e9]">
            {rows.length === 0 ? (
              <tr>
                <td className="px-5 py-8 text-[#70786a]" colSpan={5}>
                  No rows match this filter set.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.label}>
                  <td className="max-w-sm px-5 py-4 font-medium text-[#172018]">
                    <span title={row.label}>{readableLabel(row.label)}</span>
                  </td>
                  <td className="px-5 py-4 font-mono text-[#172018]">
                    {formatNumber(row.events)}
                  </td>
                  <td className="px-5 py-4 font-mono text-[#172018]">
                    {formatNumber(row.users)}
                  </td>
                  <td className="px-5 py-4 font-mono text-[#172018]">
                    {formatNumber(row.pageviews)}
                  </td>
                  <td className="px-5 py-4">
                    <div className="h-2 w-28 overflow-hidden rounded-sm bg-[#edf0e9]">
                      <div
                        className="h-full rounded-sm bg-[#4f7cc8]"
                        style={{ width: `${(row[sortBy] / maxValue) * 100}%` }}
                      />
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TopEvents({ rows }: { rows: ReadyDashboardData["topEvents"] }) {
  const maxCount = Math.max(...rows.map((row) => row.count), 1);

  return (
    <section className="rounded-lg border border-[#d8ded1] bg-white shadow-sm">
      <div className="border-b border-[#d8ded1] px-5 py-4">
        <h2 className="text-base font-semibold text-[#172018]">Event catalog</h2>
      </div>
      <div className="divide-y divide-[#edf0e9]">
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#70786a]">No events found.</p>
        ) : (
          rows.map((row) => (
            <div key={row.label} className="px-5 py-4">
              <div className="flex items-center justify-between gap-4">
                <p className="min-w-0 truncate font-medium text-[#172018]">{row.label}</p>
                <p className="font-mono text-sm text-[#172018]">{formatNumber(row.count)}</p>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-sm bg-[#edf0e9]">
                <div
                  className="h-full rounded-sm bg-[#2f7d57]"
                  style={{ width: `${(row.count / maxCount) * 100}%` }}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

function Heatmap({ cells }: { cells: ReadyDashboardData["heatmap"] }) {
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const hours = Array.from({ length: 24 }, (_, hour) => hour);
  const maxCount = Math.max(...cells.map((cell) => cell.count), 1);
  const byCell = new Map(cells.map((cell) => [`${cell.weekday}-${cell.hour}`, cell.count]));

  return (
    <section className="rounded-lg border border-[#d8ded1] bg-white p-5 shadow-sm">
      <div className="mb-5">
        <h2 className="text-base font-semibold text-[#172018]">Hourly heatmap</h2>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[760px] grid-cols-[44px_repeat(24,minmax(24px,1fr))] gap-1">
          <div />
          {hours.map((hour) => (
            <div key={hour} className="text-center font-mono text-[10px] text-[#70786a]">
              {hour}
            </div>
          ))}
          {weekdays.map((day, index) => (
            <div key={day} className="contents">
              <div className="flex h-6 items-center text-xs font-medium text-[#70786a]">
                {day}
              </div>
              {hours.map((hour) => {
                const count = byCell.get(`${index + 1}-${hour}`) || 0;
                const opacity = count === 0 ? 0.08 : Math.max(count / maxCount, 0.18);

                return (
                  <div
                    key={`${day}-${hour}`}
                    className="h-6 rounded-sm bg-[#4f7cc8]"
                    style={{ opacity }}
                    title={`${day} ${hour}:00, ${formatNumber(count)} events`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function RecentEvents({ events }: { events: ReadyDashboardData["recentEvents"] }) {
  return (
    <section className="rounded-lg border border-[#d8ded1] bg-white shadow-sm">
      <div className="border-b border-[#d8ded1] px-5 py-4">
        <h2 className="text-base font-semibold text-[#172018]">Recent events</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-[#f5f7f1] text-xs uppercase text-[#70786a]">
            <tr>
              <th className="px-5 py-3 font-semibold">Event</th>
              <th className="px-5 py-3 font-semibold">Person</th>
              <th className="px-5 py-3 font-semibold">Time</th>
              <th className="px-5 py-3 font-semibold">Browser</th>
              <th className="px-5 py-3 font-semibold">OS</th>
              <th className="px-5 py-3 font-semibold">URL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf0e9]">
            {events.length === 0 ? (
              <tr>
                <td className="px-5 py-8 text-[#70786a]" colSpan={6}>
                  No recent events match this filter set.
                </td>
              </tr>
            ) : (
              events.map((event, index) => (
                <tr key={`${event.event}-${event.timestamp}-${index}`}>
                  <td className="px-5 py-4 font-medium text-[#172018]">{event.event}</td>
                  <td className="px-5 py-4 font-mono text-xs text-[#5f675a]">
                    {event.personId || "unknown"}
                  </td>
                  <td className="px-5 py-4 text-[#5f675a]">
                    {formatDateTime(event.timestamp)}
                  </td>
                  <td className="px-5 py-4 text-[#5f675a]">{event.browser || "unknown"}</td>
                  <td className="px-5 py-4 text-[#5f675a]">{event.os || "unknown"}</td>
                  <td className="max-w-xs truncate px-5 py-4 text-[#5f675a]">
                    {event.url || "none"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Insights({ insights }: { insights: string[] }) {
  return (
    <section className="rounded-lg border border-[#d8ded1] bg-white p-5 shadow-sm">
      <h2 className="text-base font-semibold text-[#172018]">Signals</h2>
      <div className="mt-4 grid gap-3">
        {insights.map((insight) => (
          <p key={insight} className="rounded-md bg-[#f5f7f1] px-3 py-2 text-sm text-[#4d5748]">
            {insight}
          </p>
        ))}
      </div>
    </section>
  );
}

function ConfigState({ data }: { data: DashboardData & { status: "not_configured" } }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl items-center px-6 py-16">
      <section className="w-full rounded-lg border border-[#d8ded1] bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase text-[#4f7cc8]">
          PostHog connection
        </p>
        <h1 className="mt-4 text-3xl font-semibold text-[#172018]">
          Add your PostHog API settings
        </h1>
        <p className="mt-4 max-w-2xl text-[#5f675a]">
          The dashboard is ready, but the server needs these environment
          variables before it can request analytics from {data.host}.
        </p>
        <div className="mt-6 rounded-lg bg-[#172018] p-5 font-mono text-sm text-[#f5f7f1]">
          <p>POSTHOG_PROJECT_ID=your_project_id</p>
          <p>POSTHOG_PERSONAL_API_KEY=phx_your_personal_api_key</p>
          <p>POSTHOG_HOST={data.host}</p>
        </div>
        <p className="mt-5 text-sm text-[#70786a]">
          Missing: {data.missing.join(", ")}
        </p>
      </section>
    </div>
  );
}

function ErrorState({ data }: { data: DashboardData & { status: "error" } }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl items-center px-6 py-16">
      <section className="w-full rounded-lg border border-[#f0c4bd] bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase text-[#a33a2e]">
          PostHog request failed
        </p>
        <h1 className="mt-4 text-3xl font-semibold text-[#172018]">
          Analytics could not be loaded
        </h1>
        <p className="mt-4 text-[#5f675a]">{data.message}</p>
        <div className="mt-6 grid gap-3 text-sm text-[#70786a] sm:grid-cols-2">
          <p>
            Host <span className="font-mono text-[#172018]">{data.host}</span>
          </p>
          <p>
            Project{" "}
            <span className="font-mono text-[#172018]">{data.projectId}</span>
          </p>
        </div>
      </section>
    </div>
  );
}

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const filters = parseDashboardFilters(await searchParams);
  const data = await getPostHogDashboard(filters);

  if (data.status === "not_configured") {
    return <ConfigState data={data} />;
  }

  if (data.status === "error") {
    return <ErrorState data={data} />;
  }

  return (
    <div className="min-h-screen bg-[#f5f7f1] text-[#172018]">
      <header className="border-b border-[#d8ded1] bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-7 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase text-[#4f7cc8]">
              Vanguard Analyze
            </p>
            <h1 className="mt-3 text-4xl font-semibold text-[#172018]">
              PostHog workbench
            </h1>
          </div>
          <div className="grid gap-2 text-sm text-[#5f675a] sm:grid-cols-3 lg:text-right">
            <p>
              Window{" "}
              <span className="font-mono text-[#172018]">{data.windowLabel}</span>
            </p>
            <p>
              Project{" "}
              <span className="font-mono text-[#172018]">{data.projectId}</span>
            </p>
            <p>
              Updated{" "}
              <span className="font-mono text-[#172018]">
                {formatDateTime(data.refreshedAt)}
              </span>
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8">
        <FilterPanel filters={data.filters} eventOptions={data.topEvents} />
        <QuerySummary data={data} />

        {hasActiveFilters(data.filters) ? (
          <div className="rounded-lg border border-[#d8ded1] bg-white px-5 py-4 text-sm text-[#4d5748] shadow-sm">
            Filtered view across {data.windowLabel.toLowerCase()} from{" "}
            <span className="font-mono text-[#172018]">
              {data.host.replace("https://", "")}
            </span>
          </div>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {data.metrics.map((metric) => (
            <MetricCard
              key={metric.label}
              metric={metric}
              comparisonLabel={data.comparisonLabel}
            />
          ))}
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.5fr_0.8fr]">
          <ActivityChart activity={data.activity} />
          <Insights insights={data.insights} />
        </section>

        <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
          <BreakdownTable
            title={`Breakdown by ${data.filters.breakdown}`}
            rows={data.breakdown}
            sortBy={data.filters.sortBy}
          />
          <TopEvents rows={data.topEvents} />
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <BreakdownTable
            title="Top URLs"
            rows={data.topPages}
            sortBy={data.filters.sortBy}
          />
          <Heatmap cells={data.heatmap} />
        </section>

        <RecentEvents events={data.recentEvents} />
      </main>
    </div>
  );
}
