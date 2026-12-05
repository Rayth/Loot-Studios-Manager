const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('stlManager',{
 settings:()=>ipcRenderer.invoke('settings:get'),chooseFolder:()=>ipcRenderer.invoke('settings:choose'),saveSettings:(value)=>ipcRenderer.invoke('settings:save',value),
 browserState:()=>ipcRenderer.invoke('browser:state'),openBrowser:()=>ipcRenderer.invoke('browser:open'),hideBrowser:()=>ipcRenderer.invoke('browser:hide'),probe:()=>ipcRenderer.invoke('browser:probe'),disconnect:()=>ipcRenderer.invoke('browser:disconnect'),
 savedCatalogue:()=>ipcRenderer.invoke('catalogue:saved'),importCatalogue:()=>ipcRenderer.invoke('catalogue:import'),scanCatalogue:()=>ipcRenderer.invoke('catalogue:scan'),scanCurrent:()=>ipcRenderer.invoke('catalogue:current'),scanVisible:()=>ipcRenderer.invoke('catalogue:visible'),previewBundle:url=>ipcRenderer.invoke('catalogue:preview',url),previewDownloadPlan:url=>ipcRenderer.invoke('catalogue:plan',url),
 filterEvidence:()=>ipcRenderer.invoke('catalogue:filter-evidence'),applyClassification:()=>ipcRenderer.invoke('catalogue:apply-classification'),classificationRows:()=>ipcRenderer.invoke('catalogue:classification-rows'),classifyBundle:url=>ipcRenderer.invoke('catalogue:classify',url),classifyMissing:()=>ipcRenderer.invoke('catalogue:classify'),
 onBrowserState:(callback)=>{const listener=(_event,state)=>callback(state);ipcRenderer.on('browser:state',listener);return ()=>ipcRenderer.removeListener('browser:state',listener);}
});
