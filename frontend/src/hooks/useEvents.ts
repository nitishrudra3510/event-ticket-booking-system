import { useCallback, useEffect, useState } from "react";
import { getApiErrorMessage } from "../services/api";
import { listEvents } from "../services/events.service";
import type { Event, EventFilters } from "../types/api";

interface UseEventsResult {
  events: Event[];
  isLoading: boolean;
  error: string | null;
  reload: () => void;
}

export function useEvents(filters: EventFilters = {}): UseEventsResult {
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

    void listEvents(filters)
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
  }, [filterKey, revision]);

  return { events, isLoading, error, reload };
}
