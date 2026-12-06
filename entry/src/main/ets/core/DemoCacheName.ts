// Display names are metadata; long or multibyte names must not become filesystem components.
export function demoCacheName(id:number,name:string):string {
 if(!Number.isSafeInteger(id)||id<=0||typeof name!=='string'||!name||/[\\/\u0000-\u001f\u007f]/.test(name))throw new Error('演示缓存名称无效');
 if(name.length<=120&&/^[\x20-\x7e]+$/.test(name))return name;
 const extension=/\.([A-Za-z0-9]{1,12})$/.exec(name);
 return `demo-file-${id}.${extension?extension[1].toLowerCase():'bin'}`;
}
