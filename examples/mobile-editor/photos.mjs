// Photos the user picks stay in this browser (IndexedDB). Nothing is uploaded.
const NAME = "yearstory-photos-v1", STORE = "photos", MAX_SIDE = 1800;
const urls = new Map(), blobs = new Map();
let opening;
function open(){
  return opening ??= new Promise((resolve,reject)=>{
    const request=indexedDB.open(NAME,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
}
async function run(mode,work){
  const db=await open();
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode), result=work(tx.objectStore(STORE));tx.oncomplete=()=>resolve(result?.result);tx.onerror=tx.onabort=()=>reject(tx.error);});
}
function remember(id,blob){blobs.set(id,blob);urls.set(id,URL.createObjectURL(blob));}
export function photoURL(id){return urls.get(id);}
export function photoBlob(id){return blobs.get(id);}
export async function loadPhotos(){
  try{const [keys,values]=await Promise.all([run("readonly",s=>s.getAllKeys()),run("readonly",s=>s.getAll())]);keys.forEach((id,i)=>{if(!urls.has(id)&&values[i] instanceof Blob)remember(id,values[i]);});}catch{/* Private windows can refuse storage; the story still opens. */}
}
export async function deletePhotosExcept(keep){
  const unused=[...urls.keys()].filter(id=>!keep.has(id));if(!unused.length)return;
  try{await run("readwrite",s=>{unused.forEach(id=>s.delete(id));});unused.forEach(id=>{URL.revokeObjectURL(urls.get(id));urls.delete(id);blobs.delete(id);});}catch{}
}
export async function savePhoto(id,blob){
  try{await run("readwrite",s=>s.put(blob,id));}catch{throw new Error("This browser couldn't keep the photo. Private windows and full storage can cause that.");}
  remember(id,blob);
}
// Redrawing makes a smaller copy and leaves out location and camera details.
export async function preparePhoto(file){
  if(file.type.startsWith("video/"))throw new Error("That's a video. Pick a photo instead. A Live Photo is added as a still picture.");
  let bitmap;
  try{bitmap=await createImageBitmap(file);}
  catch{
    if(/\.(heic|heif)$/i.test(file.name)||/hei[cf]/i.test(file.type))throw new Error("This browser can't open iPhone HEIC photos. Use Safari, or send a JPEG: on a Mac, Photos > File > Export, Photo Kind: JPEG.");
    throw new Error("That file isn't a photo this browser can open. Try a JPEG or PNG.");
  }
  const scale=Math.min(1,MAX_SIDE/Math.max(bitmap.width,bitmap.height)), canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const pen=canvas.getContext("2d");pen.fillStyle="#fff";pen.fillRect(0,0,canvas.width,canvas.height);pen.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.86));
  if(!blob)throw new Error("That photo couldn't be prepared. Try a smaller one.");
  return {blob,width:canvas.width,height:canvas.height};
}
