import { AlertIcon } from "@/components/icons/AlertIcon";
import { InfoIcon } from "@/components/icons/InfoIcon";
import { severityName, severityTone } from "@/lib/labels";

interface Props {
	/** MAVLink severity, 0 (emergency) to 7 (debug). */
	severity: number;
}

const TONE_CLASS = { critical: "sev crit", warning: "sev warn", info: "sev" } as const;

/** Severity as an icon and its word: red alert for 0 to 3, mustard alert for 4, info for 5 to 7. */
export function SeverityLabel(props: Props) {
	const tone = severityTone(props.severity);
	return (
		<span className={TONE_CLASS[tone]}>
			{tone === "info" ? <InfoIcon /> : <AlertIcon />}
			{severityName(props.severity)}
		</span>
	);
}
