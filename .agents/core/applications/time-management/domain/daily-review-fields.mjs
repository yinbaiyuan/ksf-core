export const emptyReview=()=>({remember:'',adjust:'',tomorrowTaskId:''});
export const REVIEW_GROUPS=[['unfinished','未完成'],['onTime','按时完成'],['previous','往期任务今天完成'],['noDue','无截止日期'],['other','其他完成'],['unknown','完成时间待核对'],['upcoming','尚未到截止日期']];
/** A draft alone does not authorize completing a missed day's review. */
export function dailyReviewAccess(day,today,hasCompleted=false){
 const current=day===today,past=day<today;
 return {canView:current||past,canCreate:current,canWrite:current||past&&hasCompleted,canSchedule:current};
}
export const boundedReviewDate=(day,today)=>typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&day<=today?day:today;
