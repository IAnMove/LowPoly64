import { searchView } from './watch-search.js';

// The editor already has the mesh builders loaded. Only numeric geometry
// crosses the worker boundary. No second editor or catalog is loaded here.
self.onmessage=({data:{model,camera,ratio,outdoors}})=>{
  try{
    const onProgress=data=>self.postMessage(data);
    self.postMessage({result:searchView(model,camera,ratio,outdoors,{onProgress})});
  }catch{
    self.postMessage({error:'No se pudo analizar la geometría del plano.'});
  }
};
