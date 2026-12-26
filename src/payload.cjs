'use strict';
const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(__dirname,'..'),assetRoot=path.join(base,'assets');
const manifest=JSON.parse(fs.readFileSync(path.join(assetRoot,'manifest.json'),'utf8')),assets={};
for(const[id,asset]of Object.entries(manifest.assets)){
 if(!/^[a-z0-9-]+\.(webp|png)$/i.test(asset.file)||!['white','ink'].includes(asset.theme))throw Error('Invalid local asset manifest.');
 const bytes=fs.readFileSync(path.join(assetRoot,asset.file));if(bytes.length>10*1024*1024)throw Error('Image exceeds 10 MiB.');
 const trace=path.join(assetRoot,'strokes',id+'.json');
 let strokes=null;
 if(fs.existsSync(trace)){
   try{strokes=JSON.parse(fs.readFileSync(trace,'utf8'));}catch{ /* Classic opening remains available. */ }
 }
 assets[id]={name:asset.name,theme:asset.theme,strokes,src:'data:image/'+(asset.file.endsWith('.webp')?'webp':'png')+';base64,'+bytes.toString('base64')};
}
const openings=JSON.parse(fs.readFileSync(path.join(__dirname,'openings.json'),'utf8'));
const motion=fs.readFileSync(path.join(base,'vendor/gsap.min.js'),'utf8'),skin=fs.readFileSync(path.join(__dirname,'skin.js'),'utf8');
const draw=fs.readFileSync(path.join(__dirname,'draw-opening.js'),'utf8');
const mount=fs.readFileSync(path.join(__dirname,'companion.js'),'utf8');
const sheet=fs.readFileSync(path.join(assetRoot,'companion-hd.png')).toString('base64');
const companion='<style>'+fs.readFileSync(path.join(__dirname,'companion.css'),'utf8')+'</style>'+fs.readFileSync(path.join(__dirname,'companion.svg'),'utf8').replace('../assets/companion-hd.png','data:image/png;base64,'+sheet);
const timelines=Object.entries(openings).map(([theme,value])=>JSON.stringify(theme)+':function(gsap,select){'+value.timeline+'\nreturn tl;}').join(',');
function build(startupId,initialArt='profile'){
 const selected=assets[initialArt]?initialArt:'profile';
 const initial=Object.fromEntries(Object.entries(assets).map(([id,asset])=>[id,id===selected?asset:{name:asset.name,theme:asset.theme,src:null}]));
 return `(()=>{const gsap=(function(){var exports={},module={exports};\n${motion}\nreturn exports.gsap;})();return (${skin})(${JSON.stringify(initial)},${JSON.stringify(openings)},gsap,{${timelines}},${JSON.stringify(startupId)},${mount},${JSON.stringify(companion)},${draw},${JSON.stringify(build.revision)});})()`;
}
build.revision=require('../package.json').version;
build.assets=assets;module.exports=build;
