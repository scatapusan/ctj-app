/** The app's icon, the way it looks on a home screen: the same in both looks. For inside another drawing. */
export function OurIcon({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 40})`}>
      <rect width={40} height={40} rx={10} fill="#1F2B4D" />
      <circle cx={20} cy={20} r={16.5} fill="#FFC53D" />
      <text x={20} y={24.5} fontSize={12.5} fontWeight={900} fontFamily="var(--font-youth)" fill="#1F2B4D" textAnchor="middle">
        CTJ
      </text>
    </g>
  )
}
