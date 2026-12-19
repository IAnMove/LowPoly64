// Human judgements and compiler outcomes stay separate. A failed build cannot
// earn a visual mark, and an unanswered question is never an implicit "no".
export function drawingReview(rows, rate) {
  const profiles=[];
  for(const profile of ['object','actor','set']) {
    const group=rows.filter(row=>row.item.profile===profile);
    if(!group.length)continue;
    const built=group.filter(row=>row.ok);
    const marks=built.flatMap(({item})=>item.criteria.map((_,i)=>rate(item,i)));
    const yes=marks.filter(v=>v==='yes').length;
    const no=marks.filter(v=>v==='no').length;
    profiles.push({profile,attempts:group.length,built:built.length,
      unedited:built.filter(r=>!r.edits.length).length,yes,no,unrated:marks.length-yes-no});
  }
  const changes=[];
  for(const row of rows) {
    if(!row.item.pair)continue;
    const first=rows.find(r=>r.item.id===row.item.pair);
    if(!first)continue;
    // Count only the changed relationship on BOTH renders.
    const marks=first.item.criteria.flatMap((criterion,i)=>
      criterion===row.item.criteria[i]?[]:[rate(first.item,i),rate(row.item,i)]);
    const status=!first.ok||!row.ok?'unbuilt':marks.includes('no')?'failed':
      marks.length&&marks.every(v=>v==='yes')?'passed':'unrated';
    changes.push({first:first.item.id,second:row.item.id,skill:row.item.skill,status});
  }
  return {profiles,changes};
}
