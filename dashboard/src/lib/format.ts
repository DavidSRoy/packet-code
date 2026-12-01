const MISSING = "—";

export function formatDuration(seconds: number | null): string {
	if (seconds === null || !Number.isFinite(seconds)) return MISSING;
	const total = Math.round(seconds);
	if (total < 60) return `${total} s`;
	if (total < 3600) {
		const minutes = Math.floor(total / 60);
		const rest = total % 60;
		return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
	}
	const hours = Math.floor(total / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`;
}

export function formatDistance(metres: number | null): string {
	if (metres === null || !Number.isFinite(metres)) return MISSING;
	if (metres < 1000) return `${Math.round(metres)} m`;
	return `${(metres / 1000).toFixed(1)} km`;
}

export function formatPercentUsed(start: number | null, end: number | null): string {
	if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end)) return MISSING;
	return `${Math.max(0, Math.round(start - end))}%`;
}
