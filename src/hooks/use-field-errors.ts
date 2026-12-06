import { useEffect, useSyncExternalStore } from "react";

import { DOMAIN_IDS, type DomainId, domainOfField } from "@/lib/domains";

/** The ids of the fields that show an error now. A field mounts in the panel of its part. */
const invalid = new Set<string>();
const listeners = new Set<() => void>();
let snapshot = "";

function emit() {
  const parts = new Set([...invalid].map(domainOfField));
  snapshot = [...parts].filter(Boolean).toSorted().join(" ");
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reports the error state of one field. The tile of its part shows a mark while it has an error. */
export function useReportFieldError(id: string, error: boolean): void {
  useEffect(() => {
    if (!error) return;
    invalid.add(id);
    emit();
    return () => {
      invalid.delete(id);
      emit();
    };
  }, [id, error]);
}

/** The parts with a field that shows an error. */
export function useInvalidDomains(): ReadonlySet<DomainId> {
  const text = useSyncExternalStore(subscribe, () => snapshot);
  return parse(text);
}

const cache = new Map<string, ReadonlySet<DomainId>>();

function parse(text: string): ReadonlySet<DomainId> {
  let set = cache.get(text);
  if (!set) {
    const words = text.split(" ");
    set = new Set(DOMAIN_IDS.filter((d) => words.includes(d)));
    cache.set(text, set);
  }
  return set;
}
