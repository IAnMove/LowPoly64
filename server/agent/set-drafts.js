import { draftFieldIssues } from './set-guidance.js';
import { retroSchemas, solidProblem } from '../../src/modules/retro/contract.js';
import { validProfileNumbers } from '../../src/modules/retro/solid-fields.js';
import { resolveSet } from '../../src/modules/retro/layout.js';
import { slideObstructions } from '../../src/modules/retro/slide-space.js';
import { orbitProblems } from '../../src/modules/retro/orbit-reach.js';
import { checkPathSection } from '../../src/modules/retro/path-strip.js';
import { swingPivots, targetPath } from '../../src/modules/retro/assembly.js';
import { definitionHints, placementHints, unplacedParts, rowEdits } from './set-rows.js';
import { expansionHint } from './set-budget.js';
import { randomBytes } from 'node:crypto';
import { AgentCommandError, getSerializedByteLength, makeErrorResult, validateToolArguments } from '../../src/modules/agent/tool-validation.js';

// The HTTP companion creates a new MCP transport for every request. Scope
// retries to its stable authenticated route, never to the last active tab.
// Neither the draft handle nor the correction syntax enters a scene file.
const cache=new WeakMap();
const ttl=5*60_000, maxDrafts=4, maxBytes=160_000;
const prefix='Retry compose_set with only fix={draft,changes}. Correct all listed paths together. Use original zero-based indices. ';
const rowChange={type:'object',required:['kind','x','z']};
const limbs=retroSchemas.compose_set.properties.actors.items.properties.targets.properties;
const targetEdit={type:'object',minProperties:1,maxProperties:4,
  propertyNames:{enum:Object.keys(limbs)},additionalProperties:limbs.rightHand};
const fixSchema={
  type:'object',description:'Only to correct rejected input. Reuse its draft. changes maps paths like /items/2/y to a scalar (null deletes a field). /watch accepts a complete list of names. /actors/N/targets takes the whole map of hand or foot labels and XYZ vectors. May replace camera, /slide/by, item size, end, standoff or step with a numeric vector and /items/N/profile with its point list. /items/N accepts a replacement item or a list of up to 16 new items ([] removes that row), /items/- appends. Prefer appending the missing subject to deleting its hero or watch. /items replaces the complete list (1-80 rows, entire fix <=8192 bytes). Use original indices. Move a misplaced row by setting its path to a list name, e.g. {"/items/3":"actors"}.',
  properties:{
    draft:{type:'string',pattern:'^[a-f0-9]{24}$'},
    changes:{type:'object',minProperties:1,maxProperties:24,additionalProperties:{anyOf:[
      targetEdit,rowChange,{type:'array',maxItems:80,items:rowChange},retroSchemas.compose_set.properties.watch,
      {type:['string','number','boolean','null']},retroSchemas.compose_set.properties.items.items.properties.profile,
      {type:'array',minItems:2,maxItems:6,items:{type:'number',minimum:-180,maximum:180}},
    ]}},
  },required:['draft','changes'],additionalProperties:false,
};
export function withSetRetry(tool){
  if(tool.name!=='compose_set')return tool;
  const schema=tool.inputSchema;
  return {...tool,inputSchema:{...schema,properties:{...schema.properties,fix:fixSchema}}};
}

function invalid(message){
  throw new AgentCommandError('INVALID_CORRECTION',message);
}

function edit(raw,drafts){
  const fix=raw.fix;
  if(Object.keys(raw).length!==1||!fix||typeof fix!=='object'||Array.isArray(fix)||
    Object.keys(fix).length!==2||typeof fix.draft!=='string'||!fix.changes||
    typeof fix.changes!=='object'||Array.isArray(fix.changes))invalid(prefix);
  const entry=drafts?.get(fix.draft);
  if(!entry||entry.expires<=Date.now())invalid('Draft missing or expired. Submit a complete plan.');
  if(getSerializedByteLength(fix)>8192)invalid('Limit fix to 8192 bytes. Use /items/- to append missing rows or send a complete plan.');
  const next=applySetChanges(entry.plan,fix.changes);
  drafts.delete(fix.draft);
  return next;
}

const address=value=>typeof value==='string'&&value.length>0&&value.length<=245&&!/[<>\x00-\x1f]/.test(value);
const xyz=value=>Array.isArray(value)&&value.length===3&&
  Array.from(value).every(n=>Number.isFinite(n)&&Math.abs(n)<=180);

// Like the initial tool call, a correction can bind several hands and feet
// in one operation. Only accept the existing limb keys and bounded JSON.
function replaceTargets(next,path,value,fields){
  const match=path.match(/^\/actors\/(0|[1-9]\d?)\/targets$/);
  if(!match||value===null)return false;
  const actor=Array.isArray(next.actors)&&next.actors[match[1]];
  if(!actor||typeof actor!=='object'||Array.isArray(actor))invalid('Use an existing actor.');
  if(fields.some(([key])=>key.startsWith(path+'/')))invalid('Replace targets or edit individual limbs, never both.');
  if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype||
    !Object.keys(value).length||!Object.entries(value).every(([key,v])=>Object.hasOwn(limbs,key)&&(address(v)||xyz(v))))
    invalid('Use hand or foot keys with labels or [x,y,z] targets.');
  actor.targets=structuredClone(value);
  return true;
}

// The offline receipt replays the same pointer semantics. It never uses a
// live session or interprets a proposal as executable code.
export function applySetChanges(plan,changes){
  if(!changes||typeof changes!=='object'||Array.isArray(changes))invalid('Expected changes.');
  const fields=Object.entries(changes);
  if(!fields.length||fields.length>24)invalid('Send 1 to 24 small changes.');
  const next=structuredClone(plan),moves=[],tuples=new Map(),profiles=new Set();
  const edits=rowEdits(plan,fields,invalid);
  if(edits.replacement)next.items=structuredClone(edits.replacement);
  for(const [path,value] of edits.normal){
    if(replaceTargets(next,path,value,fields))continue;
    if(path==='/watch'&&Array.isArray(value)){
      if(!value.length||value.length>3||!Array.from(value).every(address))
        invalid('Use one to three watch references.');
      next.watch=[...value];
      continue;
    }
    const profile=Array.isArray(value)&&/^\/items\/(0|[1-9]\d*)\/profile$/.test(path);
    const vector=Array.isArray(value)&&(
      /^\/actors\/(0|[1-9]\d?)\/targets\/(left|right)(Hand|Foot)$/.test(path)||/^\/(camera|slide\/by)$/.test(path)||
      /^\/items\/(0|[1-9]\d*)\/(size|end|step|standoff)$/.test(path));
    if(!/^([/][A-Za-z0-9_]{1,48}){1,8}$/.test(path) ||
       (!profile && !vector && value!==null && !['string','number','boolean'].includes(typeof value)) ||
       (typeof value==='number'&&!Number.isFinite(value)))invalid('Use scalars, numeric vectors or item profiles.');
    const keys=path.slice(1).split('/');
    if(keys.some(key=>['constructor','prototype','__proto__'].includes(key)))invalid('Invalid property.');
    const field=keys.pop();
    let parent=next;
    for(const key of keys){
      if(!parent||typeof parent!=='object'||!Object.hasOwn(parent,key))invalid('Use an existing parent path.');
      parent=parent[key];
    }
    if(!parent||typeof parent!=='object')invalid('Use an existing parent path.');
    if(Array.isArray(parent)){
      if(!/^(0|[1-9]\d*)$/.test(field)||value===null)invalid('Change an existing element without deleting it.');
      if(Number(field)>=parent.length){
        // A short numeric tuple is a common model error. Finish it in one
        // correction, independent of pointer order. Lists cannot grow.
        const name=keys.join('/');
        const size=name==='camera'?6:name==='slide/by'||/^items\/\d+\/(size|end)$/.test(name)?3:0;
        if(!size||Number(field)>=size||typeof value!=='number')
          invalid('Change an existing element without resizing the array.');
        tuples.set(parent,size);
      }
    }
    if(keys.length===1&&lists.includes(keys[0])&&lists.includes(value)&&keys[0]!==value&&Array.isArray(parent)){
      if(!parent[field]||typeof parent[field]!=='object'||Array.isArray(parent[field]))
        invalid('Move only whole object rows.');
      moves.push({from:keys[0],to:value,index:Number(field),row:parent[field]});
      continue;
    }
    if(profile||vector){
      if(Array.isArray(parent)||keys[0]==='items'&&!Array.isArray(next.items))invalid('Use an existing object.');
      if(profile)profiles.add(parent);
      else{
        const lengths=field==='camera'?[3,6]:field==='step'?[2,3]:[3];
        if(!lengths.includes(value.length)||!Array.from(value).every(n=>Number.isFinite(n)&&Math.abs(n)<=180))
          invalid('Use a complete numeric vector of '+lengths.join(' or ')+' values.');
      }
      parent[field]=structuredClone(value);
      continue;
    }
    if(value===null)delete parent[field];
    else parent[field]=value;
  }
  // Validate after all edits so changing a kind and its profile is atomic.
  for(const row of profiles)if(!validProfileNumbers(row.kind,row.profile))
    invalid('Use 2-16 numeric points in local metres. Lathe and extrude take XY, pipe takes XYZ, loft takes [z,rx,ry,y], sweep takes [x,y,z,r].');
  for(const [tuple,size] of tuples){
    if(tuple.length!==size||!Array.from({length:size},(_,i)=>Number.isFinite(tuple[i])).every(Boolean))
      invalid('Complete the entire numeric tuple in one correction.');
  }
  // Paths always refer to the unshifted indices, even when the same
  // patch edits another property of a row and moves several siblings.
  for(const {from,to,index,row} of moves){
    if(next[from]?.[index]!==row||Object.hasOwn(next,to)&&!Array.isArray(next[to]))
      invalid('Cannot move a row when replacing its list.');
    next[from][index]=null;
    (next[to]??=[]).push(row);
  }
  for(const from of new Set(moves.map(m=>m.from))){
    const removed=new Set(moves.filter(m=>m.from===from).map(m=>m.index));
    next[from]=next[from].filter((_,i)=>!removed.has(i));
    if(!next[from].length)delete next[from];
  }
  edits.finish(next,moves);
  return next;
}

const lists=['items','actors','paths'];
const pathKinds=retroSchemas.compose_set.properties.paths.items.properties.kind.enum;

function misplacedRows(plan){
  const hints={};
  for(const from of lists){
    const rows=plan[from];
    if(!Array.isArray(rows)||rows.length>80)continue;
    for(const [index,row] of rows.entries()){
      if(!row||typeof row!=='object'||Array.isArray(row))continue;
      const to=pathKinds.includes(row.kind)&&Array.isArray(row.points)?'paths':
        !row.kind&&(row.pose||row.outfit||row.targets||row.face)?'actors':
        row.kind&&row.x!=null&&row.z!=null&&!row.points?'items':undefined;
      if(to&&to!==from)hints['/'+from+'/'+index]=to;
      if(Object.keys(hints).length===8)return hints;
    }
  }
  return hints;
}

// Report independent shape errors together, even if a different row failed
// JSON-schema validation first. Never run geometry routines on unchecked
// array members, or trust an arbitrary property path supplied by a client.
function moreIssues(plan,errors){
  const rows=plan.items??[];
  if(!Array.isArray(rows)||rows.length>80||rows.some(r=>!r||typeof r!=='object'||Array.isArray(r)))return [];
  const invalid=new Set((errors??[]).map(e=>e.path?.match(/^\/items\/(\d+)/)?.[1]));
  const issues=[...placementHints(plan),...draftFieldIssues(plan,rows)];
  const pivot=plan.slide?.part??plan.swing?.pivot;
  const field=plan.slide?'/slide/part':'/swing/pivot';
  const pivots=typeof pivot==='string'&&pivot.length<=245?swingPivots(rows,!!plan.slide):null;
  if(pivots&&!pivots.includes(pivot)){
    const copies=rows.filter(o=>!o.def&&o.kind==='copy'&&o.of===pivot&&!(o.repeat>1));
    const message='Name a unique placed copy or solid, not a definition.';
    const only=copies.length===1&&copies[0];
    const label=only?.label;
    const hint=typeof label==='string'&&label.length<=40&&pivots.includes(label)?
      {[field]:label}:only&&!label&&pivot.length<=40&&!rows.some(o=>!o.def&&o.label===pivot)?
        {['/items/'+rows.indexOf(only)+'/label']:pivot}:null;
    issues.push({path:field,message,...(hint?{changes:hint}:{})});
  }
  if(Array.isArray(plan.paths)&&plan.paths.length<=10)for(const [i,line] of plan.paths.entries()){
    if(!line||!pathKinds.includes(line.kind)||
      ['height','width','cars'].some(k=>line[k]!=null&&!Number.isFinite(line[k])))continue;
    const message=checkPathSection(line);
    if(!message)continue;
    const field=message.includes('height')?'height':message.includes('width')?'width':'cars';
    issues.push({path:'/paths/'+i+'/'+field,message});
    if(issues.length===8)return issues;
  }
  for(const [i,row] of rows.entries()){
    if(invalid.has(String(i)))continue;
    const issue=solidProblem(row,i);
    if(issue)issues.push(issue);
    // Removing a forbidden bevel may reveal a second independent error
    // in the same shell. Describe both without changing the model's row.
    if(issue?.path.endsWith('/bevel')&&row.kind==='box'&&(row.wall||row.opening)){
      const underlying=solidProblem({...row,bevel:0},i);
      if(underlying)issues.push(underlying);
    }
    if(issues.length>=16)return issues.slice(0,16);
  }
  if(Array.isArray(plan.actors)&&plan.actors.length<=16)for(const [i,actor] of plan.actors.entries()){
    for(const limb of ['leftHand','rightHand','leftFoot','rightFoot']){
      const label=actor?.targets?.[limb];
      if(typeof label==='string'&&label.length<=245&&!targetPath(rows,label))
        issues.push({path:'/actors/'+i+'/targets/'+limb,message:'Use one unique label or copy/child path.'});
      if(issues.length===8)return issues;
    }
  }
  return issues;
}

// Only suggest shifting a uniquely placed panel, never the reusable
// definition, a passenger, a fixture or a hand target. Recheck the entire
// supported sweep before offering the edit. The caller must opt in.
function panelIssues(args,plan){
  if(!plan.slide)return [];
  const offsets=[];
  const hits=slideObstructions(plan,{offsets});
  if(!hits.length||!offsets.length||plan.items.some(row=>row.fixed)||plan.actors?.some(actor=>actor.targets))return hits;
  const path=targetPath(args.items,args.slide.part);
  if(path?.length!==1)return hits;
  const row=path[0],index=args.items.indexOf(row);
  if(index<0||plan.items[index]?.label!==row.label)return hits;
  for(const {key,change} of offsets.sort((a,b)=>Math.abs(a.change)-Math.abs(b.change))){
    if(!Number.isFinite(row[key])||row[key]!==plan.items[index]?.[key])continue;
    const value=+(row[key]+change).toFixed(6);
    if(Math.abs(value)>180)continue;
    const copy=structuredClone(args);
    copy.items[index][key]=value;
    if(slideObstructions(resolveSet(copy).plan).length)continue;
    hits[0].changes={['/items/'+index+'/'+key]:value};
    hits[0].message+=' Optional offset for the placed panel (tested against supported obstacles): changes='+JSON.stringify(hits[0].changes)+'.';
    break;
  }
  return hits;
}

function keepDraft(route,drafts,input,reviewed,attempts){
  if(!drafts){drafts=new Map();cache.set(route,drafts);}
  if(drafts.size>=maxDrafts)drafts.delete(drafts.keys().next().value);
  const draft=randomBytes(12).toString('hex');
  drafts.set(draft,{plan:structuredClone(input),expires:Date.now()+ttl,reviewed,attempts});
  return draft;
}

// Only an explicit watch list opts into a geometry preview. A good shot is
// inserted immediately. If a substantial improvement exists, let the model
// decide once before touching the editor, with the original still available.
function requestViewFix(current,proposal){
  return current.subjects.some((s,i)=>{
    const after=proposal.after.subjects[i];
    return s.visible<85&&after.visible-s.visible>=12 ||
      s.inFrame<85&&after.inFrame-s.inFrame>=14 ||
      s.headInFrame<86&&after.headInFrame-s.headInFrame>=14 ||
      s.head<65&&after.head-s.head>=15 ||
      s.issues.includes('tiny')&&after.height>=s.height+7 ||
      s.issues.includes('subpixel')&&after.visible>=60;
  });
}

async function viewReview(route,drafts,input,args,attempts){
  const {reviewSetView}=await import('../../src/modules/retro/watch-review.js');
  const view=reviewSetView(args,{search:'risks'});
  if(view.status!=='measured')return;
  const {current,proposal,changes}=view;
  const hidden=current.subjects.filter(s=>s.visible<35||s.inFrame<55||s.headInFrame<45);
  const request=proposal?view.urgent||requestViewFix(current,proposal):hidden.length>0;
  route.onSetReview?.({tried:view.tried,issues:current.subjects.filter(s=>s.issues.length).length,request});
  if(!request)return;
  const draft=keepDraft(route,drafts,input,true,attempts+1);
  const reason=hidden.map(s=>s.path+(s.blockedBy?' behind '+s.blockedBy:' out of frame')).join(', ');
  const action=proposal?
    'Call compose_set again with only fix='+JSON.stringify({draft,changes})+'. Or edit your own camera/props.':
    'No clear camera found. '+reason+'. Check sizes, XYZ and local def origins. Move the blocker or subject with fix={draft,changes}.';
  const message='Square first-frame visibility check. Scene not inserted yet. '+action+
    ' To keep the original use the same draft and changes={"/watch":null}.';
  const details=current.subjects.map((subject,i)=>({watch:i,...subject,proposed:proposal?.after.subjects[i]}));
  const result=makeErrorResult('compose_set',new AgentCommandError('VIEW_CHECK',message,details));
  result.error.draft=draft;
  return result;
}

export async function callSet(route,raw){
  let drafts=cache.get(route);
  if(drafts)for(const [id,draft] of drafts)if(draft.expires<=Date.now())drafts.delete(id);
  const previous=drafts?.get(raw?.fix?.draft);
  const input=raw&&Object.hasOwn(raw,'fix')?edit(raw,drafts):raw;
  const command='compose_set';
  let args;
  try{
    args=validateToolArguments(command,input);
    const missing=unplacedParts(args);
    if(missing.length)throw new AgentCommandError('VALIDATION_ERROR','Unplaced definitions.',missing);
    if((args.slide||Math.abs(args.swing?.degrees)===360&&args.actors?.length)&&args.snap!==false){
      const {plan}=resolveSet(args);
      const issues=[...orbitProblems(plan),...panelIssues(args,plan)];
      if(issues.length)throw new AgentCommandError('VALIDATION_ERROR',issues.map(o=>o.message).join(' '),issues);
    }
  }catch(error){
    if(error.code!=='VALIDATION_ERROR'||!input||typeof input!=='object'||Array.isArray(input)||
        !Object.keys(input).some(k=>['items','actors','paths'].includes(k))||getSerializedByteLength(input)>maxBytes)throw error;
    const draft=keepDraft(route,drafts,input,previous?.reviewed,(previous?.attempts??0)+1);
    const result=makeErrorResult(command,error);
    const extra=moreIssues(input,error.details);
    if(extra.length){
      const specific=new Set(extra.filter(e=>e.keyword==='enum'&&e.changes).map(e=>e.path));
      const other=(result.error.details??[]).filter(e=>!specific.has(e.path));
      result.error.details=[...other,...extra].slice(0,24);
    }
    // AJV already exposes choices as "allowed". Do not pay for them twice.
    for(const entry of result.error.details??[])if(entry.allowed)delete entry.allowedValues;
    const moves=misplacedRows(input);
    const definitions=definitionHints(input);
    const unplaced=unplacedParts(input);
    if(definitions.length){
      const other=(result.error.details??[]).filter(e=>!definitions.some(h=>e.path===h.path||e.path?.startsWith(h.path+'/')));
      result.error.details=[...definitions,...other].slice(0,24);
      result.error.message='Use fix={draft,changes}. No kind def and no self-copy. Each part member has its own kind, def and local coordinates. Place with copy + of. Replace /items/N with a complete item, a list of items, or [] to remove only a redundant row. Check the original subject still exists.';
    }else if(Object.keys(moves).length){
      // A person in the object list can produce dozens of schema errors.
      // Report the root cause once and preserve each independent issue.
      result.error.details=(result.error.details??[]).filter(e=>!Object.keys(moves)
        .some(path=>e.path===path||e.path?.startsWith(path+'/')));
      result.error.message=prefix+'Move misplaced rows with changes='+JSON.stringify(moves)+'.';
    }else if(result.error.details?.some(e=>e.keyword==='slideOverlap')){
      result.error.message='Retry with fix={draft,changes} for scalars and vectors. Only send a full plan for structural changes. '+result.error.message;
    }else result.error.message=prefix+result.error.message;
    if(unplaced.length&&!definitions.length){
      const other=(result.error.details??[]).filter(e=>e.keyword!=='unplaced');
      result.error.details=[...unplaced,...other].slice(0,24);
      const full=input.items.length>=80;
      result.error.message='Use fix={draft,changes}. '+
        (full?'Free enough of the 80 rows with [] and reuse a row for each missing copy.':
          'Append missing copies with /items/- and put them at the intended positions.')+
        ' A copy has kind copy, of, x, z, optional y, and no def. Check all remaining errors.';
    }
    const budget=expansionHint(input);
    if(budget){
      result.error.message+=' '+budget.message;
      result.error.details=[budget,...(result.error.details??[])].slice(0,24);
    }
    result.error.draft=draft;
    return result;
  }
  // Reserve the last submission for insertion after any schema repairs.
  if(args.watch&&!previous?.reviewed&&(previous?.attempts??0)<3&&getSerializedByteLength(input)<=maxBytes){
    const preview=await viewReview(route,drafts,input,args,previous?.attempts??0);
    if(preview)return preview;
  }
  return route(command,args);
}
