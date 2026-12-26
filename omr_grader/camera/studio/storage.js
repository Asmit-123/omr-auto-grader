// Authoritative Studio storage. Library, recovery history and imports commit together.
class StudioStore {
  constructor(name="omr.studio.recovery"){this.name=name;}
  async open(){
    if(!this.connection)this.connection=new Promise((resolve,reject)=>{
      const r=indexedDB.open(this.name,2);let abandoned=false;
      r.onupgradeneeded=()=>{
        for(const name of ["state","scans","transfers"])if(!r.result.objectStoreNames.contains(name))r.result.createObjectStore(name);
        if(!r.result.objectStoreNames.contains("versions"))r.result.createObjectStore("versions",{autoIncrement:true});
      };
      r.onblocked=()=>{abandoned=true;this.connection=null;reject(Error("Close other app tabs, then reload to finish upgrading storage."));};
      r.onerror=()=>{this.connection=null;reject(r.error);};
      r.onsuccess=()=>{if(abandoned){r.result.close();return;}r.result.onversionchange=()=>{r.result.close();this.connection=null;};resolve(r.result);};
    });
    return this.connection;
  }
  async transaction(names,mode,run){
    const connection=await this.open();
    return new Promise((resolve,reject)=>{
      const tx=connection.transaction(names,mode,{durability:"strict"});let result,failure;
      const fail=error=>{failure=error;tx.abort();};
      tx.oncomplete=()=>resolve(typeof result==="function"?result():result);
      tx.onabort=()=>reject(failure||tx.error||Error("Storage was interrupted. Previous saved data is unchanged."));
      try{result=run(Object.fromEntries(names.map(n=>[n,tx.objectStore(n)])),fail);}catch(error){fail(error);}
    });
  }
  load(){return this.transaction(["state"],"readonly",s=>{const r=s.state.get("library");return ()=>r.result;});}
  commit(json,expected,{retain=true,clearScans=[],scans=[],transfer=null,purgeRecovery=false,scanExpected={}}={}){
    return this.transaction(["state","versions","scans","transfers"],"readwrite",(s,fail)=>{
      let revision;const r=s.state.get("library");
      r.onsuccess=()=>{
        if((r.result?.revision||0)!==expected)return fail(Error("Library changed in another tab. Reload before saving."));
        const write=()=>{try{
          revision=expected+1;s.state.put({revision,json},"library");
          if(purgeRecovery)s.versions.clear();
          else if(retain){s.versions.add({time:Date.now(),json});const keys=s.versions.getAllKeys();keys.onsuccess=()=>keys.result.slice(0,-3).forEach(k=>s.versions.delete(k));}
          for(const id of clearScans){s.scans.delete(id);s.state.delete("scan:"+id);}
          for(const scan of scans){const value={...scan,revision:1};s.scans.put(value,scan.examId);s.state.put({examId:scan.examId,updated:scan.updated,revision:1},"scan:"+scan.examId);}
          if(transfer)s.transfers.put(transfer,transfer.id);
        }catch(error){fail(error);}};
        const checks=Object.entries(scanExpected);let remaining=checks.length;
        if(!remaining)write();
        for(const [id,expectedScan] of checks){const q=s.state.get("scan:"+id);q.onsuccess=()=>{if((q.result?.revision||0)!==expectedScan)return fail(Error("Unfinished scan changed in another tab. Reload before saving a result."));if(--remaining===0)write();};}
      };
      return ()=>revision;
    });
  }
  versions(action,value){
    return this.transaction(["versions"],action==="list"?"readonly":"readwrite",s=>{
      if(action==="clear")s.versions.clear();
      else if(action==="save"){s.versions.add({time:Date.now(),json:value});const r=s.versions.getAllKeys();r.onsuccess=()=>r.result.slice(0,-3).forEach(k=>s.versions.delete(k));}
      else {const r=s.versions.getAll();return ()=>r.result.reverse();}
    });
  }
  scan(id){return this.transaction(["scans"],"readonly",s=>{const r=s.scans.get(id);return ()=>r.result;});}
  scanIndex(){return this.transaction(["state"],"readonly",s=>{const r=s.state.getAll(IDBKeyRange.bound("scan:","scan:\uffff"));return ()=>r.result;});}
  saveScan(scan,expected,expectedScan=0){
    return this.transaction(["state","scans"],"readwrite",(s,fail)=>{
      const r=s.state.get("library");r.onsuccess=()=>{try{
        if(r.result?.revision!==expected)return fail(Error("Library changed. Reload before saving scan progress."));
        const q=s.state.get("scan:"+scan.examId);q.onsuccess=()=>{try{
          if((q.result?.revision||0)!==expectedScan)return fail(Error("Unfinished scan changed in another tab. Resume the newest saved scan before editing it."));
          const revision=expectedScan+1;s.scans.put({...scan,revision},scan.examId);s.state.put({examId:scan.examId,updated:scan.updated,revision},"scan:"+scan.examId);
        }catch(error){fail(error);}};
      }catch(error){fail(error);}};
    });
  }
  removeScan(id){return this.transaction(["state","scans"],"readwrite",s=>{s.scans.delete(id);s.state.delete("scan:"+id);});}
  log(value){return this.transaction(["transfers"],"readwrite",s=>s.transfers.put(value,value.id));}
  logs(){return this.transaction(["transfers"],"readonly",s=>{const r=s.transfers.getAll();return ()=>r.result;});}
}
if(typeof module!=="undefined")module.exports={StudioStore};
