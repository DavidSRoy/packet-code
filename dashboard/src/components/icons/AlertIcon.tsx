/** Triangle with an exclamation mark. Colour comes from the parent's text colour. */
export function AlertIcon() {
	return (
		<svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
			<path d="M8 1.8 15 14.2H1Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
			<path d="M8 6v4M8 11.6v.9" stroke="currentColor" strokeWidth="1.5" />
		</svg>
	);
}
