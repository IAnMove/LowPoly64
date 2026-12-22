// One job in a worker of its own. A host without module workers runs it here.
export async function runSkin(job){
  if(typeof Worker!=='undefined'){
    const worker=new Worker(new URL('./skin-worker.js',import.meta.url),{type:'module'});
    try{
      return await new Promise((resolve,reject)=>{
        worker.onmessage=e=>resolve(e.data);worker.onmessageerror=reject;
        worker.onerror=e=>{e.preventDefault();reject(e);};worker.postMessage(job);
      });
    }catch{/* The same code follows below. */}finally{worker.terminate();}
  }
  return (await import('./skin-task.js')).skinTask(job);
}
