
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const { fork } = require('child_process');
const path = require('path');

let mainWindow;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1300,
        height: 800,
        title: "CNIC Pro Software", 
        autoHideMenuBar: true,
        webPreferences: { 
            nodeIntegration: true,
            contextIsolation: false,
            webviewTag: true 
        }
    });
    
    mainWindow.loadFile('dashboard.html'); 

    // Yahan humne aapki original file ko direct chalane k bajaye Background (Child) Process me chalaya hai
    // Is se 100% har chota bara log catch ho jayega
    const serverProcess = fork(path.join(__dirname, 'index.js'), [], { silent: true });

    serverProcess.stdout.on('data', (data) => {
        if (mainWindow && mainWindow.webContents) {
            mainWindow.webContents.send('server-log', data.toString().trim());
        }
    });

    serverProcess.stderr.on('data', (data) => {
        if (mainWindow && mainWindow.webContents) {
            mainWindow.webContents.send('server-log', 'ERROR: ' + data.toString().trim());
        }
    });
}

app.on('ready', createWindow);
app.on('window-all-closed', function () {
    if (process.platform !== 'darwin') app.quit();
});

ipcMain.on('save-api-key', (event, key) => {
    try {
        fs.writeFileSync('config.json', JSON.stringify({ captcha_key: key }, null, 2));
        console.log("SUCCESS: Nayi Captcha Key update ho gayi hai!");
    } catch(err) {
        console.log("ERROR: Key save karne me masla - " + err.message);
    }
});
