/** Circle with an i. Colour comes from the parent's text colour. */
export function InfoIcon() {
	return (
		<svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
			<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
			<path d="M8 7v4.5M8 4.6v.9" stroke="currentColor" strokeWidth="1.5" />
		</svg>
	);
}
