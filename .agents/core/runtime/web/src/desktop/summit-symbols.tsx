// At 18–22px the silhouettes and the moving parts carry the command.
// Leave the button, its label and the whole hit area to the host.
export function DesktopSheets() {
  return <svg className="summit-sheets" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <g className="sheet-back">
      <rect x="6" y="4" width="16" height="12" rx="2.6" fill="#89b9f5" stroke="#f6faff" strokeWidth="1.4"/>
      <path d="M9 6h10" stroke="#d4eeff" strokeLinecap="round"/>
    </g>
    <g className="sheet-front">
      <rect x="2" y="8" width="16" height="12" rx="2.6" fill="#c6d6e7" stroke="#123779" strokeWidth="1.5"/>
      <rect x="2" y="8" width="16" height="10.6" rx="2.3" fill="#fbfdff"/>
      <path d="M5 11h5" stroke="#2854ad" strokeWidth="1.7" strokeLinecap="round"/>
    </g>
  </svg>;
}

export function SplitScreen() {
  return <svg className="summit-split" width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2" y="3" width="20" height="18" rx="3" fill="#bdcfe4"/>
    <rect x="2" y="3" width="20" height="16.6" rx="2.8" fill="#fbfdff"/>
    <path d="M13 5h5.5Q20 5 20 6.5v10q0 1.5-1.5 1.5H13Z" fill="#a8ccf7"/>
    <path className="split-seam" d="M12 3v18" stroke="#183e89" strokeWidth="2.2" pathLength="1"/>
  </svg>;
}
