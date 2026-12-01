/** Circle with a cross. Colour comes from the parent's text colour. */
export function CrossIcon() {
	return (
		<svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
			<circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
			<path d="m5.5 5.5 5 5m0-5-5 5" stroke="currentColor" strokeWidth="1.5" />
		</svg>
	);
}
