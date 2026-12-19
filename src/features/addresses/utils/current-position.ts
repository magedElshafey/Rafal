import type { AddressMapPoint } from "@/features/addresses/types/address-map.types";

export type CurrentPositionFailure = "unsupported" | "permission" | "timeout" | "unavailable" | "invalid";

// The browser callback cannot be aborted; a generation guards closed forms and late results.
export function createCurrentPositionRequest(
  geolocation: Pick<Geolocation, "getCurrentPosition"> | undefined,
  onPosition: (point: AddressMapPoint) => void,
  onFailure: (failure: CurrentPositionFailure) => void,
) {
  let generation = 0;
  let pending = false;
  return {
    get pending() { return pending; },
    cancel() { generation++; pending = false; },
    request() {
      if (pending) return false;
      if (!geolocation) { onFailure("unsupported"); return false; }
      const current = ++generation;
      pending = true;
      try {
        geolocation.getCurrentPosition(
          position => {
            if (current !== generation) return;
            pending = false;
            const { latitude: lat, longitude: lng } = position.coords;
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
              onFailure("invalid");
              return;
            }
            onPosition({ lat, lng });
          },
          error => {
            if (current !== generation) return;
            pending = false;
            onFailure(error.code === 1 ? "permission" : error.code === 3 ? "timeout" : "unavailable");
          },
          { timeout: 10_000, maximumAge: 0, enableHighAccuracy: false },
        );
      } catch {
        if (current === generation) { pending = false; onFailure("unavailable"); }
      }
      return true;
    },
  };
}
