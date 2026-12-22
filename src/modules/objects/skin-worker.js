import { skinTask } from './skin-task.js';

self.onmessage=({data})=>{
  try{
    const result=skinTask(data);
    self.postMessage(result,result.bytes?[result.bytes.buffer]:[]);
  }catch(error){self.postMessage({ok:false,issues:[{suggestion:error.message}]});}
};
