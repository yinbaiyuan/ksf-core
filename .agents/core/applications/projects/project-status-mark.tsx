import './project-status-mark.css';

const marks:Record<string,string>={
 active:'running',in_progress:'running',draft:'planned',planned:'planned',ready:'planned',
 completed:'done',review:'review',paused:'paused',blocked:'blocked',cancelled:'cancelled'
};

/** The adjacent text or enclosing button supplies the localized accessible name. */
export function ProjectStatusMark({status}:{status:string}){
 const mark=marks[status]??'unknown';
 return <span className="project-status-mark" data-mark={mark} aria-hidden="true">
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
   {mark==='running'?<>
    <circle cx="10" cy="10" r="7" opacity=".3" strokeWidth="1.8"/>
    <path fill="currentColor" stroke="none" d="M8 6.8v6.4l5-3.2Z"/>
    <path className="project-mark-sweep" pathLength="100" strokeWidth="1.9" d="M10 3a7 7 0 1 1-7 7"/>
   </>:mark==='done'?<path className="project-mark-draw" pathLength="1" d="m4.8 10 3.5 3.6 7-7.3"/>:
    mark==='review'?<path className="project-mark-hand" strokeWidth="2" d="M10 4.6V10l3.8 2.1"/>:
    mark==='paused'?<><path className="project-mark-bar" strokeWidth="3" d="M7 5.5v9"/><path className="project-mark-bar" strokeWidth="3" d="M13 5.5v9"/></>:
    mark==='blocked'?<path className="project-mark-bump" d="M10 4.5v6m0 4v.2"/>:
    mark==='cancelled'?<path className="project-mark-draw" pathLength="1" d="m6 6 8 8m0-8-8 8"/>:
    mark==='planned'?<circle className="project-mark-pulse" cx="10" cy="10" r="5.7" strokeWidth="2"/>:
    <path className="project-mark-bump" d="M7 7a3 3 0 1 1 4.8 2.4Q10 10.5 10 11.6m0 3v.1"/>}
  </svg>
 </span>;
}
