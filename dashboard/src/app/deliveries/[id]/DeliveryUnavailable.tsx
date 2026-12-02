import { CommandStepsPanel } from "@/components/delivery/CommandStepsPanel";
import { DeliveryLayout } from "@/components/delivery/DeliveryLayout";
import { PlanFlightPanel } from "@/components/delivery/PlanFlightPanel";
import { StepsPanel } from "@/components/delivery/StepsPanel";
import { FlightPathMap } from "@/components/flight/FlightPathMap";
import { PageHeader } from "@/components/shell/PageHeader";

interface Props {
	id: string;
}

const ERROR = { status: "error" } as const;

/** The delivery page when the order's own row could not be read: every panel needs it, so each shows its error. */
export function DeliveryUnavailable(props: Props) {
	return (
		<DeliveryLayout
			header={<PageHeader title={`Delivery ${props.id}`} />}
			steps={<StepsPanel state={ERROR} />}
			plan={<PlanFlightPanel state={ERROR} />}
			route={<FlightPathMap variant="delivery" state={ERROR} startedAt={0} isInFlight={false} />}
			commands={<CommandStepsPanel state={ERROR} />}
		/>
	);
}
