import { useCallback, useEffect, useState } from "react";
import { getApiErrorMessage } from "../services/api";
import {
  type AdminEventHistoryPage,
  listAdminEvents,
  listEvents
} from "../services/events.service";
import type { AdminEventHistoryQuery } from "../services/events.service";
import type { Event, EventFilters } from "../types/api";

interface UseEventsResult {
  events: Event[];
  isLoading: boolean;
  error: string | null;
  reload: () => void;
}

function useEventList(
  loadEvents: (filters: EventFilters) => Promise<Event[]>,
  filters: EventFilters
): UseEventsResult {
  const [events, setEvents] = useState<Event[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);

    void loadEvents(filters)
      .then((result) => {
        if (active) setEvents(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getApiErrorMessage(requestError, "Events could not be loaded."));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filterKey, revision, loadEvents]);

  return { events, isLoading, error, reload };
}

export function useEvents(filters: EventFilters = {}): UseEventsResult {
  return useEventList(listEvents, filters);
}

export function useAdminEventHistory(
  filters: EventFilters,
  timeframe: AdminEventHistoryQuery["timeframe"],
  limit = 10
): UseEventsResult & {
  page: number;
  setPage: (update: number | ((currentPage: number) => number)) => void;
  pagination: AdminEventHistoryPage["pagination"] | null;
} {
  const [events, setEvents] = useState<Event[]>([]);
  const [pagination, setPagination] =
    useState<AdminEventHistoryPage["pagination"] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const requestKey = JSON.stringify({ filters, timeframe });
  const [pageState, setPageState] = useState({ requestKey, page: 1 });
  const page = pageState.requestKey === requestKey ? pageState.page : 1;
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const setPage = useCallback(
    (update: number | ((currentPage: number) => number)) => {
      setPageState((current) => {
        const currentPage =
          current.requestKey === requestKey ? current.page : 1;
        const nextPage =
          typeof update === "function" ? update(currentPage) : update;
        return { requestKey, page: Math.max(1, nextPage) };
      });
    },
    [requestKey]
  );

  useEffect(() => {
    setPageState((current) =>
      current.requestKey === requestKey
        ? current
        : { requestKey, page: 1 }
    );
  }, [requestKey]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setIsLoading(true);
    setError(null);

    void listAdminEvents(
      { ...filters, page, limit, timeframe },
      { signal: controller.signal }
    )
      .then((result) => {
        if (active) {
          setEvents(result.events);
          setPagination(result.pagination);
        }
      })
      .catch((requestError: unknown) => {
        if (active && !controller.signal.aborted) {
          setError(
            getApiErrorMessage(
              requestError,
              "Events could not be loaded."
            )
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [requestKey, page, limit, revision]);

  return { events, page, setPage, pagination, isLoading, error, reload };
}
