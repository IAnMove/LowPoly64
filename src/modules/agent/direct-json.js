// Standalone so the isolated key frame can parse and screen a provider's
// response before forwarding plain data. Never evaluate a model's text.
export function readDirectJSON(text) {
  if (typeof text!=='string' || text.length>65536) throw SyntaxError('JSON');
  // Some Flash gateways leave these three closing delimiters after
  // a complete reply. Accept just that suffix, never a tool invocation,
  // surrounding prose, another JSON document or an incomplete plan.
  const unwrapped=text.trim().replace(/<\/｜DSML｜ parameter>\s*<\/｜DSML｜ invoke>\s*<\/｜DSML｜ calls>$/,'').trimEnd();
  const wrapped=unwrapped!==text.trim();
  let source=unwrapped.replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');
  try { return {value:JSON.parse(source),...(wrapped?{adjusted:'dsml'}:{})}; } catch { /* try only punctuation */ }
  // Recover a single unescaped quote before the last word of the title.
  // Never rewrite a program, ID, field name or any nested string.
  source=source.replace(/^(\s*\{\s*"name"\s*:\s*"[^"\\\r\n]{1,72}\s)"([\p{L}\d_-]{1,16}"\s*,\s*"program"\s*:)/u,
    (_,head,end)=>head+'\\"'+end);
  const stack=[];
  let quoted=false, previous='', next='',stray=false;
  for (let i=0;i<source.length;i++) {
    const ch=source[i];
    if (quoted) {
      if (ch==='\\') { next+=ch+(source[++i] ?? ''); continue; }
      if (ch==='\n' || ch==='\r' || ch==='\t') {
        next+=ch==='\t'?'\\t':'\\n';
        if (ch==='\r' && source[i+1]==='\n') i++;
        continue;
      }
    } else if(ch==='[' || ch==='{') stack.push(ch);
    else if(ch===']' || ch==='}') {
      // One reversed pair of closes at the end of a row's options.
      // Only after a complete value, with no characters skipped or added.
      if(!stray&&ch===']'&&source[i+1]==='}'&&stack.at(-1)==='{'&&stack.at(-2)==='['&&
          previous==='"'&&/^\s*(?:\]|,\s*\[)/.test(source.slice(i+2,i+34))){
        stack.pop();stack.pop();
        next+='}]';previous=']';stray=true;i++;
        continue;
      }
      // A stray ] can occur after a field inside an object. Accept it
      // once, only between a quoted value and the next named property.
      if(!stray && ch===']' && stack.at(-1)==='{' && previous==='"' &&
          /^\s*,\s*"[a-zA-Z][\w-]{0,47}"\s*:/.test(source.slice(i+1,i+96))) {
        stray=true;
        continue;
      }
      if(stack.pop()!==(ch===']'?'[':'{')) throw SyntaxError('JSON');
    } else if ((ch==='.' || (ch==='-' && source[i+1]==='.')) && previous &&
        '[:,'.includes(previous) && /\d/.test(source[i+(ch==='-'?2:1)] ?? '')) {
      // Only a value beginning after a JSON delimiter. Do not repair
      // digits inside strings or accept a split number such as 1 .2.
      if (ch==='-') i++;
      next+=ch==='-'?'-0.':'0.';
      previous='.';
      continue;
    } else if (ch===',' && previous && !'[{:,'.includes(previous)) {
      let j=i+1;
      while (j<source.length && /\s/.test(source[j])) j++;
      if (source[j]==='}' || source[j]===']') continue;
    }
    if (ch==='"') quoted=!quoted;
    if (!quoted && !/\s/.test(ch)) previous=ch;
    next+=ch;
  }
  return {value:JSON.parse(next),adjusted:true};
}
