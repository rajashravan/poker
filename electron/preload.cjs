const { contextBridge } = require('electron')

// Lets the page know it runs in the desktop app (the phone layout is only for the browser build).
contextBridge.exposeInMainWorld('desktop', { isDesktop: true })
