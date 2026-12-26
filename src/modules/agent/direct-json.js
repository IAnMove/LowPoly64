// Standalone so the isolated key frame can parse and screen a provider's
// response before forwarding plain data. Never evaluate a model's text.
export function readDirectJSON(text, { describe = false, truncated = false } = {}) {
  if (typeof text!=='string' || text.length>65536) throw SyntaxError('JSON');
  if (truncated) return {value:drawingPrefix(text)};
  // Some Flash gateways leave these three closing delimiters after
  // a complete reply. Accept just that suffix, never a tool invocation,
  // surrounding prose, another JSON document or an incomplete plan.
  const unwrapped=text.trim().replace(/<\/｜DSML｜ parameter>\s*<\/｜DSML｜ invoke>\s*<\/｜DSML｜ calls>$/,'').trimEnd();
  const wrapped=unwrapped!==text.trim();
  let source=unwrapped.replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');
  try {
    const value = JSON.parse(source);
    if (!wrapped) return {value};
    return {value,adjusted:describe ? ['dsml'] : 'dsml'};
  } catch { /* try only punctuation */ }
  // Detail mode sends only predefined repair codes across the private frame.
  const fixes = new Set(wrapped ? ['dsml'] : []);
  // Recover a single unescaped quote before the last word of the title.
  // Never rewrite a program, ID, field name or any nested string.
  const original=source;
  source=source.replace(/^(\s*\{\s*"name"\s*:\s*"[^"\\\r\n]{1,72}\s)"([\p{L}\d_-]{1,16}"\s*,\s*"program"\s*:)/u,
    (_,head,end)=>head+'\\"'+end);
  if (source !== original) fixes.add('title');
  const stack=[], starts=[];
  let misplaced=0;
  let quoted=false, previous='', next='',stray=false;
  for (let i=0;i<source.length;i++) {
    const ch=source[i];
    if (quoted) {
      if (ch==='\\') { next+=ch+(source[++i] ?? ''); continue; }
      if (ch==='\n' || ch==='\r' || ch==='\t') {
        fixes.add(ch==='\t' ? 'tab' : 'line');
        next+=ch==='\t'?'\\t':'\\n';
        if (ch==='\r' && source[i+1]==='\n') i++;
        continue;
      }
    } else if(!stray&&ch==='"'&&stack.at(-1)==='['&&previous===','&&
        /^\{\s*"[a-zA-Z][\w-]{0,47}"\s*:/.test(source.slice(i+1,i+96))){
      // One accidental quote before an object in a list. A real JSON
      // string would escape the opening quote of the first field.
      fixes.add('closing');
      stray=true;
      continue;
    } else if(ch==='[' || ch==='{') {
      stack.push(ch);
      starts.push(next.length);
    }
    else if(ch===']' || ch==='}') {
      // A geometry block written as {"box …","sphere …"} is a list of
      // complete strings with the wrong delimiters. Never reinterpret
      // object fields, nested values, unquoted tokens or truncated rows.
      if(ch==='}'&&stack.length===3&&stack.at(-1)==='{'&&previous==='"'&&
         /"builds"\s*:\s*$/.test(next.slice(Math.max(0,starts[1]-32),starts[1]))){
        const at=starts.at(-1);
        const body=next.slice(at+1);
        if(/^\s*"[a-zA-Z]+\s+[-.\d]/.test(body)){
          const lines=JSON.parse('['+body+']');
          if(!lines.length||lines.length>80||!lines.every(row=>typeof row==='string'&&
              row.length<=384&&/^[a-zA-Z]{2,24}\s+[-.\d]/.test(row)))throw SyntaxError('JSON');
          next=next.slice(0,at)+'['+body+']';
          fixes.add('closing');
          stack.pop();starts.pop();previous=']';
          continue;
        }
      }
      // Only a trailing rotation, outside a complete array item ending
      // in an options object. Never merge rows or replace an existing key.
      if(misplaced<3 && ch==='}' && previous==='}' && stack.at(-1)==='{' && stack.at(-2)==='[') {
        const angle=/^\s*,\s*"(yaw|pitch|roll)"\s*:\s*-?\d+(?:\.\d+)?\s*}\s*[,\]]/.exec(source.slice(i+1,i+96));
        if(angle) {
          const row=JSON.parse(next.slice(starts.at(-1))+'}');
          if(typeof row.kind!=='string' || Object.hasOwn(row,angle[1])) throw SyntaxError('JSON');
          fixes.add('closing');
          misplaced++;
          continue;
        }
      }
      // One reversed pair of closes at the end of a row's options.
      // Only after a complete value, with no characters skipped or added.
      if(!stray&&ch===']'&&source[i+1]==='}'&&stack.at(-1)==='{'&&stack.at(-2)==='['&&
          previous==='"'&&/^\s*(?:\]|,\s*\[)/.test(source.slice(i+2,i+34))){
        fixes.add('closing');
        stack.pop();stack.pop();starts.pop();starts.pop();
        next+='}]';previous=']';stray=true;i++;
        continue;
      }
      // A stray ] can occur after a field inside an object. Accept it
      // once, only between a quoted value and the next named property.
      if(!stray && ch===']' && stack.at(-1)==='{' && previous==='"' &&
          /^\s*,\s*"[a-zA-Z][\w-]{0,47}"\s*:/.test(source.slice(i+1,i+96))) {
        fixes.add('closing');
        stray=true;
        continue;
      }
      starts.pop();
      if(stack.pop()!==(ch===']'?'[':'{')) throw SyntaxError('JSON');
    } else if ((ch==='.' || (ch==='-' && source[i+1]==='.')) && previous &&
        '[:,'.includes(previous) && /\d/.test(source[i+(ch==='-'?2:1)] ?? '')) {
      // Only a value beginning after a JSON delimiter. Do not repair
      // digits inside strings or accept a split number such as 1 .2.
      fixes.add('decimal');
      if (ch==='-') i++;
      next+=ch==='-'?'-0.':'0.';
      previous='.';
      continue;
    } else if (ch===',' && previous && !'[{:,'.includes(previous)) {
      let j=i+1;
      while (j<source.length && /\s/.test(source[j])) j++;
      if (source[j]==='}' || source[j]===']') {
        fixes.add('comma');
        continue;
      }
    }
    if (ch==='"') quoted=!quoted;
    if (!quoted && !/\s/.test(ch)) previous=ch;
    next+=ch;
  }
  return {value:JSON.parse(next),adjusted:describe ? [...fixes] : true};
}

// A model that reasons answers in pieces, so that no proxy closes a silent
// connection. The reasoning is dropped as it arrives and never forwarded.
export async function readAnswerStream(chunks, limit = 65536) {
  const decoder=new TextDecoder(), doc={choices:[{message:{content:''}}]}, [answer]=doc.choices;
  let rest='';
  const take=line=>{
    if(!line.startsWith('data:'))return;
    const data=line.slice(5).trim();
    if(!data || data==='[DONE]')return;
    const row=JSON.parse(data), choice=row?.choices?.[0];
    if(typeof row?.model==='string')doc.model=row.model;
    if(row?.usage)doc.usage=row.usage;
    if(typeof choice?.delta?.content==='string')answer.message.content+=choice.delta.content;
    if(choice?.finish_reason)answer.finish_reason=choice.finish_reason;
    if(answer.message.content.length>limit)throw Error();
  };
  for await(const bytes of chunks) {
    rest+=decoder.decode(bytes,{stream:true});
    const lines=rest.split(/\r?\n/);
    rest=lines.pop();
    if(rest.length>limit*4)throw Error();
    lines.forEach(take);
  }
  take((rest+decoder.decode()).trim());
  // A stream that stops halfway has no reason to finish.
  if(!answer.finish_reason)throw Error();
  return doc;
}

// Only on an explicit provider length stop. Keep *whole* array entries,
// never repair a partial stroke or pass back the raw stream/other fields.
// This file also runs verbatim inside the private credential frame.
function drawingPrefix(text) {
  const fail=()=>{throw SyntaxError('No complete drawing rows');};
  const source=text.trim().replace(/^\x60{3}(?:json)?\s*/i,'');
  if(source[0]!=='{'||/[<>]|https?:|\\u0000/i.test(source))fail();
  const levels=[];
  let quoted=false,escaped=false,start=-1,field,last=0;
  for(let i=0;i<source.length;i++){
    const c=source[i];
    if(quoted){
      if(escaped){escaped=false;continue;}
      if(c==='\\'){escaped=true;continue;}
      if(c!=='"')continue;
      quoted=false;
      if(field&&field!=='sketches'&&levels.length===2)last=i+1;
      continue;
    }
    if(c==='"'){quoted=true;continue;}
    if(c==='['||c==='{'){
      if(levels.length>10)fail();
      if(c==='['&&levels.length===1){
        const m=/"(draw|edits|sketches)"\s*:\s*$/.exec(source.slice(Math.max(0,i-64),i));
        if(!m||field)fail();
        field=m[1];
        start=i;
      }
      levels.push(c);
    }else if(c===']'||c==='}'){
      if(levels.pop()!==(c===']'?'[':'{'))fail();
      if(c==='}'&&field==='sketches'&&levels.length===2)last=i+1;
      if(!levels.length&&source.slice(i+1).trim())fail();
    }
  }
  if(!field||last<=start)fail();
  const rest=source.slice(last).trim();
  if(rest&&rest[0]!==']'&&rest[0]!==',')fail();
  if(rest[0]===','){
    const next=rest.slice(1).trimStart();
    if(next&&next[0]!==']'&&next[0]!== (field==='sketches'?'{':'"'))fail();
  }
  const value=JSON.parse(source.slice(0,last)+']}');
  // If the root array already ended, accept only the remaining closers.
  // Never take a legal drawing prefix out of a second document.
  if(levels.length<=1&&!/^\s*,?\s*\]?\s*}?\s*$/.test(source.slice(last)))fail();
  const rows=value?.[field];
  const validLines=a=>Array.isArray(a)&&a.length>0&&a.length<=96&&a.every(s=>
    typeof s==='string'&&s.length<=512&&/^[a-zA-Z][\w-]{0,47}\*?\s+[\w#*:,|@.+ \t-]+$/.test(s.trim()));
  const drawing=(d,sketch=false)=>d&&typeof d.name==='string'&&d.name.length<=80&&validLines(d.draw)&&
    Object.keys(d).every(k=>['name','palette','anchors','draw'].includes(k)||sketch&&['size','focus'].includes(k));
  if(!Array.isArray(rows)||!rows.length||field!=='draw'&&Object.keys(value).length!==1)fail();
  if(field==='sketches'){
    if(rows.length>3||!rows.every(r=>drawing(r,true)))fail();
  }else if(field==='draw'?!drawing(value):!validLines(rows))fail();
  return value;
}
