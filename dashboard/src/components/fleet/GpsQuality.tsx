import { AlertIcon } from "@/components/icons/AlertIcon";
import { CheckIcon } from "@/components/icons/CheckIcon";
import { CrossIcon } from "@/components/icons/CrossIcon";
import { gpsQuality, gpsQualityLabel } from "@/lib/labels";

interface Props {
	/** The GPS quality as the drone sends it: `good`, `poor` or `bad`. */
	quality: string | null;
}

/** GPS quality as an icon and a word, never colour alone. */
export function GpsQuality(props: Props) {
	if (props.quality === null) return <span className="muted">Not reported</span>;
	const quality = gpsQuality(props.quality);
	// A value outside the three known ones is shown as sent, as React text.
	if (quality === null) return <span>{props.quality}</span>;
	return (
		<span className={`gps ${quality}`}>
			{quality === "good" ? <CheckIcon /> : quality === "poor" ? <AlertIcon /> : <CrossIcon />}
			{gpsQualityLabel(quality)}
		</span>
	);
}
