import type { CloseEvent } from "@/types/dbSchema.types";

/** A recorded break-even result is zero; an absent or invalid result is unknown. */
export function parseRealizedResult(value: unknown): number | undefined {
    if (typeof value !== "number" && typeof value !== "string") return undefined;
    if (typeof value === "string" && value.trim() === "") return undefined;
    const result = Number(value);
    return Number.isFinite(result) ? result : undefined;
}

export function getCloseEventResult(event: CloseEvent): number | undefined {
    const quantityChange = event.quantityChange ?? -(event.quantitySold ?? 0);
    if (event.eventType === "add" || !(quantityChange < 0)) return undefined;
    return parseRealizedResult(event.result);
}
