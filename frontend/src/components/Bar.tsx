/** A bar from 0 to 100. An SVG, because the security policy blocks style attributes in the ready-made pages. */
const Bar = ({ value, limit, className }: { value: number; limit?: number; className: string }) => (
  <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="h-2 w-full" aria-hidden="true">
    <rect y="3" width="100" height="4" className="fill-current opacity-20" />
    <rect width={value} height="10" className={className} />
    {limit !== undefined && <rect x={limit - 0.35} width="0.7" height="10" className="fill-current" />}
  </svg>
);

export default Bar;
