const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('stlManager',{
 settings:()=>ipcRenderer.invoke('settings:get'),chooseFolder:()=>ipcRenderer.invoke('settings:choose'),saveSettings:value=>ipcRenderer.invoke('settings:save',value),
 browserState:()=>ipcRenderer.invoke('browser:state'),openBrowser:()=>ipcRenderer.invoke('browser:open'),hideBrowser:()=>ipcRenderer.invoke('browser:hide'),probe:()=>ipcRenderer.invoke('browser:probe'),disconnect:()=>ipcRenderer.invoke('browser:disconnect'),
 savedCatalogue:()=>ipcRenderer.invoke('catalogue:saved'),syncCatalogue:()=>ipcRenderer.invoke('catalogue:sync'),classificationRows:()=>ipcRenderer.invoke('catalogue:classification-rows'),previewBundle:url=>ipcRenderer.invoke('catalogue:preview',url),previewDownloadPlan:url=>ipcRenderer.invoke('catalogue:plan',url),downloadTrial:url=>ipcRenderer.invoke('catalogue:download-trial',url),inspectTrial:url=>ipcRenderer.invoke('catalogue:inspect-trial',url),extractTrial:url=>ipcRenderer.invoke('catalogue:extract-trial',url),classifyTrial:url=>ipcRenderer.invoke('catalogue:classify-trial',url),cancelTrial:()=>ipcRenderer.invoke('catalogue:cancel-trial'),
 onBrowserState:callback=>{const listener=(_event,state)=>callback(state);ipcRenderer.on('browser:state',listener);return ()=>ipcRenderer.removeListener('browser:state',listener);}
});
