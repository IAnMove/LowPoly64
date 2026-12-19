// Read in memory, without echo, command-line arguments, logs or a config file.
export async function readKey(input = process.stdin) {
  if (!input.isTTY) {
    const chunks=[];
    for await (const chunk of input) {
      chunks.push(chunk);
      if (chunks.reduce((n,b)=>n+b.length,0)>2050) throw Error('Clave no válida.');
    }
    return valid(Buffer.concat(chunks).toString().trim());
  }
  input.setRawMode(true);
  try {
    process.stderr.write('Clave del modelo (entrada oculta) >\n');
    return await new Promise((resolve,reject)=>{
      let value='';
      const stop=()=>{ input.off('data',read); input.off('end',cancel); input.pause(); };
      const cancel=()=>{stop(); reject(Error('Entrada cancelada.'));};
      const read=data=>{
        for(const c of data.toString('utf8')) {
          if(c==='\x03'||c==='\x04'||c==='\x1b') return cancel();
          if(c==='\r'||c==='\n') {
            stop();
            try {resolve(valid(value.trim()));} catch(error){reject(error);}
            return;
          }
          if(c==='\x7f'||c==='\b') value=value.slice(0,-1);
          else value+=c;
          if(value.length>2048) return cancel();
        }
      };
      input.on('data',read);
      input.on('end',cancel);
    });
  } finally { input.setRawMode(false); }
}

function valid(value) {
  if (!/^[\x21-\x7E]{1,2048}$/.test(value)) throw Error('Clave vacía o con caracteres no válidos.');
  return value;
}
