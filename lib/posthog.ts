import "server-only";

type SearchParamValue = string | string[] | undefined;

type PostHogConfig = {
  host: string;
  projectId: string;
  personalApiKey: string;
  missing: string[];
};

type QueryResponse = {
  results?: unknown[][];
  error?: string;
  detail?: string;
};

export type RangeKey =
  | "7d"
  | "14d"
  | "30d"
  | "90d"
  | "180d"
  | "365d"
  | "custom"
  | "all";

export type IntervalKey = "day" | "week" | "month";
export type BreakdownKey = "event" | "page" | "person" | "browser" | "os" | "referrer";
export type MetricKey = "events" | "users" | "pageviews";

export type DashboardFilters = {
  range: RangeKey;
  from: string;
  to: string;
  interval: IntervalKey;
  event: string;
  eventSearch: string;
  page: string;
  person: string;
  breakdown: BreakdownKey;
  sortBy: MetricKey;
  limit: number;
};

export type DashboardMetric = {
  label: string;
  value: number;
  previousValue: number;
  help: string;
};

export type ActivityPoint = {
  bucket: string;
  label: string;
  events: number;
  users: number;
  pageviews: number;
};

export type BreakdownRow = {
  label: string;
  events: number;
  users: number;
  pageviews: number;
};

export type OptionRow = {
  label: string;
  count: number;
};

export type RecentEvent = {
  event: string;
  personId: string;
  timestamp: string;
  url: string;
  browser: string;
  os: string;
};

export type HeatmapCell = {
  weekday: number;
  hour: number;
  count: number;
};

export type DashboardData =
  | {
      status: "not_configured";
      missing: string[];
      host: string;
      filters: DashboardFilters;
    }
  | {
      status: "error";
      message: string;
      host: string;
      projectId: string;
      filters: DashboardFilters;
    }
  | {
      status: "ready";
      host: string;
      projectId: string;
      filters: DashboardFilters;
      windowLabel: string;
      comparisonLabel: string;
      refreshedAt: string;
      metrics: DashboardMetric[];
      activity: ActivityPoint[];
      breakdown: BreakdownRow[];
      topEvents: OptionRow[];
      topPages: BreakdownRow[];
      recentEvents: RecentEvent[];
      heatmap: HeatmapCell[];
      insights: string[];
    };

const rangeDays: Record<Exclude<RangeKey, "custom" | "all">, number> = {
  "7d": 7,
  "14d": 14,
  "30d": 30,
  "90d": 90,
  "180d": 180,
  "365d": 365,
};

export const rangeOptions: Array<{ value: RangeKey; label: string }> = [
  { value: "7d", label: "Last 7 days" },
  { value: "14d", label: "Last 14 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "180d", label: "Last 180 days" },
  { value: "365d", label: "Last 365 days" },
  { value: "custom", label: "Custom" },
  { value: "all", label: "All time" },
];

export const intervalOptions: Array<{ value: IntervalKey; label: string }> = [
  { value: "day", label: "Daily" },
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
];

export const breakdownOptions: Array<{ value: BreakdownKey; label: string }> = [
  { value: "event", label: "Event" },
  { value: "page", label: "Page URL" },
  { value: "person", label: "Person" },
  { value: "browser", label: "Browser" },
  { value: "os", label: "OS" },
  { value: "referrer", label: "Referrer" },
];

export const metricOptions: Array<{ value: MetricKey; label: string }> = [
  { value: "events", label: "Events" },
  { value: "users", label: "Users" },
  { value: "pageviews", label: "Pageviews" },
];

function firstParam(value: SearchParamValue) {
  if (Array.isArray(value)) {
    return value[0] || "";
  }

  return value || "";
}

function allowed<T extends string>(value: string, options: readonly T[], fallback: T) {
  return options.includes(value as T) ? (value as T) : fallback;
}

function boundedInt(value: string, fallback: number, min: number, max: number) {
  const parsed = Number.parseInt(value, 10);

  if (Number.isNaN(parsed)) {
    return fallback;
  }

  return Math.min(Math.max(parsed, min), max);
}

function trimFilter(value: string, maxLength = 160) {
  return value.trim().slice(0, maxLength);
}

export function parseDashboardFilters(
  searchParams: Record<string, SearchParamValue>,
): DashboardFilters {
  return {
    range: allowed(
      firstParam(searchParams.range),
      rangeOptions.map((option) => option.value),
      "30d",
    ),
    from: trimFilter(firstParam(searchParams.from), 10),
    to: trimFilter(firstParam(searchParams.to), 10),
    interval: allowed(
      firstParam(searchParams.interval),
      intervalOptions.map((option) => option.value),
      "day",
    ),
    event: trimFilter(firstParam(searchParams.event)),
    eventSearch: trimFilter(firstParam(searchParams.eventSearch)),
    page: trimFilter(firstParam(searchParams.page)),
    person: trimFilter(firstParam(searchParams.person), 80),
    breakdown: allowed(
      firstParam(searchParams.breakdown),
      breakdownOptions.map((option) => option.value),
      "event",
    ),
    sortBy: allowed(
      firstParam(searchParams.sortBy),
      metricOptions.map((option) => option.value),
      "events",
    ),
    limit: boundedInt(firstParam(searchParams.limit), 10, 5, 50),
  };
}

function getConfig(): PostHogConfig {
  const host = process.env.POSTHOG_HOST || "https://us.posthog.com";
  const projectId = process.env.POSTHOG_PROJECT_ID || "";
  const personalApiKey = process.env.POSTHOG_PERSONAL_API_KEY || "";
  const missing: string[] = [];

  if (!projectId) {
    missing.push("POSTHOG_PROJECT_ID");
  }

  if (!personalApiKey) {
    missing.push("POSTHOG_PERSONAL_API_KEY");
  }

  return {
    host: host.replace(/\/$/, ""),
    projectId,
    personalApiKey,
    missing,
  };
}

function dateDaysAgo(days: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date;
}

function startOfUtcDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function endOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 23, 59, 59),
  );
}

function parseDateInput(value: string, endOfDay = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return endOfDay ? endOfUtcDay(date) : startOfUtcDay(date);
}

function toHogQLDateTime(date: Date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

function sqlString(value: string) {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

function sqlLike(value: string) {
  return sqlString(`%${value.toLowerCase().replace(/[%_]/g, "\\$&")}%`);
}

function asNumber(value: unknown) {
  if (typeof value === "number") {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
}

function asString(value: unknown) {
  if (typeof value === "string") {
    return value;
  }

  if (value == null) {
    return "";
  }

  return String(value);
}

function pageLabel(url: string) {
  if (!url) {
    return "Unknown page";
  }

  try {
    const parsed = new URL(url);
    return parsed.pathname === "/" ? parsed.host : parsed.pathname;
  } catch {
    return url;
  }
}

async function runHogQL(
  config: PostHogConfig,
  query: string,
): Promise<unknown[][]> {
  const response = await fetch(
    `${config.host}/api/projects/${config.projectId}/query/`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.personalApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: {
          kind: "HogQLQuery",
          query,
        },
      }),
      cache: "no-store",
    },
  );

  const body = (await response.json().catch(() => null)) as QueryResponse | null;

  if (!response.ok) {
    throw new Error(
      body?.detail ||
        body?.error ||
        `PostHog returned ${response.status} ${response.statusText}`,
    );
  }

  if (body?.error) {
    throw new Error(body.detail || body.error);
  }

  return body?.results || [];
}

function resolveWindow(filters: DashboardFilters) {
  if (filters.range === "all") {
    return {
      since: null,
      until: null,
      label: "All time",
      comparisonLabel: "No previous period",
    };
  }

  if (filters.range === "custom") {
    const since = parseDateInput(filters.from) || dateDaysAgo(30);
    const until = parseDateInput(filters.to, true) || new Date();

    return {
      since,
      until,
      label: `${since.toISOString().slice(0, 10)} to ${until
        .toISOString()
        .slice(0, 10)}`,
      comparisonLabel: "Previous matching period",
    };
  }

  const days = rangeDays[filters.range];

  return {
    since: dateDaysAgo(days),
    until: new Date(),
    label: `Last ${days} days`,
    comparisonLabel: `Previous ${days} days`,
  };
}

function previousWindow(since: Date | null, until: Date | null) {
  if (!since || !until) {
    return null;
  }

  const duration = until.getTime() - since.getTime();

  return {
    since: new Date(since.getTime() - duration),
    until: since,
  };
}

function timeConditions(since: Date | null, until: Date | null) {
  const conditions = [];

  if (since) {
    conditions.push(`timestamp >= toDateTime(${sqlString(toHogQLDateTime(since))}, 'UTC')`);
  }

  if (until) {
    conditions.push(`timestamp <= toDateTime(${sqlString(toHogQLDateTime(until))}, 'UTC')`);
  }

  return conditions;
}

function filterConditions(
  filters: DashboardFilters,
  options: { omitEvent?: boolean; pageviewsOnly?: boolean } = {},
) {
  const conditions = [];

  if (options.pageviewsOnly) {
    conditions.push("event = '$pageview'");
  } else if (filters.event && !options.omitEvent) {
    conditions.push(`event = ${sqlString(filters.event)}`);
  }

  if (filters.eventSearch) {
    conditions.push(`lower(event) LIKE ${sqlLike(filters.eventSearch)}`);
  }

  if (filters.page) {
    conditions.push(
      `properties.$current_url IS NOT NULL AND lower(toString(properties.$current_url)) LIKE ${sqlLike(
        filters.page,
      )}`,
    );
  }

  if (filters.person) {
    conditions.push(`lower(toString(person_id)) LIKE ${sqlLike(filters.person)}`);
  }

  return conditions;
}

function whereClause(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
  options?: { omitEvent?: boolean; pageviewsOnly?: boolean },
) {
  const conditions = [
    ...timeConditions(since, until),
    ...filterConditions(filters, options),
  ];

  return conditions.length ? `WHERE ${conditions.join("\n      AND ")}` : "";
}

function bucketExpression(interval: IntervalKey) {
  if (interval === "week") {
    return "toStartOfWeek(timestamp)";
  }

  if (interval === "month") {
    return "toStartOfMonth(timestamp)";
  }

  return "toDate(timestamp)";
}

function breakdownExpression(breakdown: BreakdownKey) {
  switch (breakdown) {
    case "page":
      return "if(properties.$current_url IS NULL, 'Unknown page', toString(properties.$current_url))";
    case "person":
      return "toString(person_id)";
    case "browser":
      return "if(properties.$browser IS NULL, 'Unknown browser', toString(properties.$browser))";
    case "os":
      return "if(properties.$os IS NULL, 'Unknown OS', toString(properties.$os))";
    case "referrer":
      return "if(properties.$referrer IS NULL, 'Direct / none', toString(properties.$referrer))";
    case "event":
    default:
      return "event";
  }
}

function metricQuery(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
) {
  return `
    SELECT
      count() AS events,
      count(DISTINCT person_id) AS users,
      sum(if(event = '$pageview', 1, 0)) AS pageviews,
      count(DISTINCT if(properties.$current_url IS NULL, NULL, properties.$current_url)) AS urls,
      count(DISTINCT event) AS event_types
    FROM events
    ${whereClause(filters, since, until)}
  `;
}

function activityQuery(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
) {
  const bucket = bucketExpression(filters.interval);

  return `
    SELECT
      toString(${bucket}) AS bucket,
      count() AS events,
      count(DISTINCT person_id) AS users,
      sum(if(event = '$pageview', 1, 0)) AS pageviews
    FROM events
    ${whereClause(filters, since, until)}
    GROUP BY bucket
    ORDER BY bucket ASC
    LIMIT 500
  `;
}

function breakdownQuery(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
) {
  const expression = breakdownExpression(filters.breakdown);

  return `
    SELECT
      ${expression} AS label,
      count() AS events,
      count(DISTINCT person_id) AS users,
      sum(if(event = '$pageview', 1, 0)) AS pageviews
    FROM events
    ${whereClause(filters, since, until)}
    GROUP BY label
    ORDER BY ${filters.sortBy} DESC
    LIMIT ${filters.limit}
  `;
}

function eventOptionsQuery(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
) {
  return `
    SELECT event, count() AS count
    FROM events
    ${whereClause(filters, since, until, { omitEvent: true })}
    GROUP BY event
    ORDER BY count DESC
    LIMIT 50
  `;
}

function topPagesQuery(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
) {
  return `
    SELECT
      if(properties.$current_url IS NULL, 'Unknown page', toString(properties.$current_url)) AS label,
      count() AS events,
      count(DISTINCT person_id) AS users,
      sum(if(event = '$pageview', 1, 0)) AS pageviews
    FROM events
    ${whereClause(filters, since, until)}
    GROUP BY label
    ORDER BY ${filters.sortBy} DESC
    LIMIT ${filters.limit}
  `;
}

function recentEventsQuery(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
) {
  return `
    SELECT
      event,
      person_id,
      timestamp,
      properties.$current_url AS url,
      properties.$browser AS browser,
      properties.$os AS os
    FROM events
    ${whereClause(filters, since, until)}
    ORDER BY timestamp DESC
    LIMIT ${filters.limit}
  `;
}

function heatmapQuery(
  filters: DashboardFilters,
  since: Date | null,
  until: Date | null,
) {
  return `
    SELECT
      toDayOfWeek(timestamp) AS weekday,
      toHour(timestamp) AS hour,
      count() AS count
    FROM events
    ${whereClause(filters, since, until)}
    GROUP BY weekday, hour
    ORDER BY weekday ASC, hour ASC
  `;
}

function mapActivity(rows: unknown[][]): ActivityPoint[] {
  return rows.map((row) => {
    const bucket = asString(row[0]).slice(0, 10);

    return {
      bucket,
      label: bucket,
      events: asNumber(row[1]),
      users: asNumber(row[2]),
      pageviews: asNumber(row[3]),
    };
  });
}

function mapBreakdown(rows: unknown[][]): BreakdownRow[] {
  return rows.map((row) => ({
    label: asString(row[0]) || "Unknown",
    events: asNumber(row[1]),
    users: asNumber(row[2]),
    pageviews: asNumber(row[3]),
  }));
}

function createInsights(
  metrics: DashboardMetric[],
  activity: ActivityPoint[],
  breakdown: BreakdownRow[],
  filters: DashboardFilters,
) {
  const insights = [];
  const events = metrics[0]?.value || 0;
  const pageviews = metrics[2]?.value || 0;
  const peak = [...activity].sort((a, b) => b.events - a.events)[0];
  const top = breakdown[0];

  if (peak && peak.events > 0) {
    insights.push(`${peak.label} is the busiest ${filters.interval} with ${peak.events} events.`);
  }

  if (top && events > 0) {
    const share = ((top.events / events) * 100).toFixed(1);
    insights.push(`${top.label} contributes ${share}% of filtered event volume.`);
  }

  if (events > 0) {
    const share = ((pageviews / events) * 100).toFixed(1);
    insights.push(`${share}% of filtered events are pageviews.`);
  }

  if (insights.length === 0) {
    insights.push("No events match the current filter set.");
  }

  return insights;
}

export async function getPostHogDashboard(
  filters: DashboardFilters,
): Promise<DashboardData> {
  const config = getConfig();

  if (config.missing.length > 0) {
    return {
      status: "not_configured",
      missing: config.missing,
      host: config.host,
      filters,
    };
  }

  const window = resolveWindow(filters);
  const previous = previousWindow(window.since, window.until);

  try {
    const [
      metricRows,
      previousMetricRows,
      activityRows,
      breakdownRows,
      eventOptionRows,
      topPageRows,
      recentEventRows,
      heatmapRows,
    ] = await Promise.all([
      runHogQL(config, metricQuery(filters, window.since, window.until)),
      previous
        ? runHogQL(config, metricQuery(filters, previous.since, previous.until))
        : Promise.resolve([]),
      runHogQL(config, activityQuery(filters, window.since, window.until)),
      runHogQL(config, breakdownQuery(filters, window.since, window.until)),
      runHogQL(config, eventOptionsQuery(filters, window.since, window.until)),
      runHogQL(config, topPagesQuery(filters, window.since, window.until)),
      runHogQL(config, recentEventsQuery(filters, window.since, window.until)),
      runHogQL(config, heatmapQuery(filters, window.since, window.until)),
    ]);

    const metricRow = metricRows[0] || [];
    const previousMetricRow = previousMetricRows[0] || [];
    const metrics: DashboardMetric[] = [
      {
        label: "Events",
        value: asNumber(metricRow[0]),
        previousValue: asNumber(previousMetricRow[0]),
        help: "Filtered event volume",
      },
      {
        label: "Users",
        value: asNumber(metricRow[1]),
        previousValue: asNumber(previousMetricRow[1]),
        help: "Distinct people",
      },
      {
        label: "Pageviews",
        value: asNumber(metricRow[2]),
        previousValue: asNumber(previousMetricRow[2]),
        help: "Filtered $pageview events",
      },
      {
        label: "URLs",
        value: asNumber(metricRow[3]),
        previousValue: asNumber(previousMetricRow[3]),
        help: "Distinct current URLs",
      },
      {
        label: "Event types",
        value: asNumber(metricRow[4]),
        previousValue: asNumber(previousMetricRow[4]),
        help: "Distinct event names",
      },
    ];
    const activity = mapActivity(activityRows);
    const breakdown = mapBreakdown(breakdownRows);

    return {
      status: "ready",
      host: config.host,
      projectId: config.projectId,
      filters,
      windowLabel: window.label,
      comparisonLabel: window.comparisonLabel,
      refreshedAt: new Date().toISOString(),
      metrics,
      activity,
      breakdown,
      topEvents: eventOptionRows.map((row) => ({
        label: asString(row[0]),
        count: asNumber(row[1]),
      })),
      topPages: mapBreakdown(topPageRows).map((row) => ({
        ...row,
        label: pageLabel(row.label),
      })),
      recentEvents: recentEventRows.map((row) => ({
        event: asString(row[0]),
        personId: asString(row[1]),
        timestamp: asString(row[2]),
        url: asString(row[3]),
        browser: asString(row[4]),
        os: asString(row[5]),
      })),
      heatmap: heatmapRows.map((row) => ({
        weekday: asNumber(row[0]),
        hour: asNumber(row[1]),
        count: asNumber(row[2]),
      })),
      insights: createInsights(metrics, activity, breakdown, filters),
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "PostHog analytics could not be loaded.",
      host: config.host,
      projectId: config.projectId,
      filters,
    };
  }
}
