// Shared geometry path for the browser, CLI and headless API. This accepts
// drawingProgram output only. No subject labels or prebuilt parts are used.
import { invalid } from './object-assembly.js';
import { failure, summary, withObject } from './object-report.js';
import { serializedTransform } from './object-review.js';
import { FINISHES } from './object-schema.js';
import { compileWorkshop } from './workshop.js';
import { editableWorkshop } from './editable-workshop.js';
import { fitDrawing } from './drawing-fit.js';
import { depthTrial, betterDepth } from './drawing-depth.js';
import { inspectDrawing } from './drawing-relief.js';
import { drawingProgram } from './free-drawing.js';
import { checkData } from './template-source.js';

export function resolveDrawing({name,program,free},profile,finish,adjust=true){
  const recipe=compileWorkshop(program);
  if(recipe.parts.length!==free.rows || recipe.modules?.length || recipe.parts.some(p=>p.use))
    invalid('/draw','La geometría no corresponde al dibujo original.',undefined,'INVALID_DRAWING');
  // Measure the mesh at the requested resolution. Curved high-detail
  // silhouettes and the low-poly preview have different contact points.
  const original={...recipe,name,format:'retrovisor-object',version:1,...(FINISHES.includes(finish)?{finish}:{})};
  const adjustParts=adjust&&profile!=='set';
  const assemble=input=>{
    const fit=adjustParts?fitDrawing(input):undefined;
    const light=inspectDrawing(fit?.design??input,adjustParts);
    return {design:light?.design??fit?.design??input,fit,light};
  };
  let result=assemble(original);
  const trial=adjustParts&&depthTrial(original,result.light?.report?.hidden);
  if(trial){
    const revised=assemble(trial.design);
    if(betterDepth(result,revised,trial.changes)){
      revised.design.origin??=withObject(original,'drawing',ctx=>ctx.baseCenter);
      revised.light.prior=result.light.prior??result.light.report;
      result={...revised,depths:trial.changes};
    }
  }
  const {design}=result;
  if(design.origin) design.origin=design.origin.map(serializedTransform);
  const check=withObject(design,'inspect',ctx=>summary(ctx,'inspect'));
  return {...result,original,check};
}

// JSON result for Node clients. The normalized design is authoritative even
// at the workshop's text limit, where applying shifts can exceed 16,000 chars.
export function draw(input, options={}) {
  try {
    checkData(options);
    if(!options||typeof options!=='object'||Array.isArray(options)||
      Object.keys(options).some(key=>!['profile','finish','adjust'].includes(key)))
      invalid('/options','Use profile, finish and adjust.');
    const {profile='object',finish='ps2plus',adjust=true}=options;
    if(!['object','actor','set'].includes(profile))invalid('/options/profile','Use object, actor or set.');
    if(!FINISHES.includes(finish))invalid('/options/finish','Unknown finish.',undefined,'UNKNOWN_FINISH');
    if(typeof adjust!=='boolean')invalid('/options/adjust','Use true or false.');
    const edits=[];
    const drawing=drawingProgram(input,edits);
    const {design,original,fit,light,depths,check}=resolveDrawing(drawing,profile,finish,adjust);
    if(!check.ok)return {...check,operation:'draw'};
    const {strokes,points,rows,mirrors,sourceRows}=drawing.free;
    const contacts=fit?.changes??[],reliefs=light?.changes??[];
    const program=editableWorkshop(drawing.program,design);
    const snapshot=compileWorkshop(program);
    const exact=['parts','origin','paintMode','finish'].every(k=>JSON.stringify(snapshot[k])===JSON.stringify(design[k]));
    return {
      ...check,operation:'draw',profile,design,...(exact?{program}:{}),
      ...(contacts.length||reliefs.length||depths?{original}:{}),
      drawing:{strokes,points,rows,mirrors,sourceRows,...(drawing.free.anchors?{anchors:drawing.free.anchors}:{}),
        edits,contacts,reliefs,...(depths?{depths}:{}),visibility:light?.report},
    };
  } catch(error) {
    if(error.code==='INVALID_DRAWING')
      return failure({...error,code:'INVALID_OBJECT_RECIPE',issueCode:'INVALID_DRAWING'},input,'draw');
    return failure(error,input,'draw');
  }
}
