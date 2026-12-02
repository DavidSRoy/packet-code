import { DeliveryLink } from "@/components/flight/DeliveryLink";
import { FlightCharts } from "@/components/flight/FlightCharts";
import { FlightLayout } from "@/components/flight/FlightLayout";
import { FlightPathMap } from "@/components/flight/FlightPathMap";
import { FlightSummary } from "@/components/flight/FlightSummary";
import { MessageList } from "@/components/flight/MessageList";
import { ModeTripTimeline } from "@/components/flight/ModeTripTimeline";
import { PageHeader } from "@/components/shell/PageHeader";

interface Props {
	id: string;
}

const ERROR = { status: "error" } as const;

/** The flight page when the flight's own row could not be read: every panel needs it, so each shows its error. */
export function FlightUnavailable(props: Props) {
	return (
		<FlightLayout
			header={<PageHeader title={`Flight ${props.id}`} />}
			path={<FlightPathMap variant="flight" state={ERROR} startedAt={0} isInFlight={false} />}
			summary={<FlightSummary state={ERROR} />}
			delivery={<DeliveryLink state={ERROR} />}
			timeline={<ModeTripTimeline state={ERROR} />}
			charts={<FlightCharts state={ERROR} />}
			messages={<MessageList state={ERROR} variant={{ kind: "flight", startedAt: 0 }} />}
		/>
	);
}
